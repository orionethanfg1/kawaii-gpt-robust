import { opendir, lstat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import {
  assertPathAllowed,
  isPathInsideRoot,
  isSymlinkOrJunction,
  normalizeForCompare
} from './path-boundary'

export const MANAGED_LIBRARY_ROOTS = [
  { id: 'user-uploads', label: 'Archivos del usuario', kind: 'user' },
  { id: 'chat-attachments', label: 'Adjuntos del chat', kind: 'user' },
  { id: 'app-context', label: 'Contexto de la app', kind: 'context' },
  { id: 'images', label: 'Imágenes', kind: 'images' },
  { id: 'generated-images', label: 'Imágenes generadas', kind: 'images' },
  { id: 'wardrobe', label: 'Guardarropa', kind: 'wardrobe' },
  { id: 'backups', label: 'Respaldos', kind: 'backups' }
] as const

export type ManagedLibraryKind = (typeof MANAGED_LIBRARY_ROOTS)[number]['kind']

export type ManagedLibraryItem = {
  name: string
  path: string
  kind: ManagedLibraryKind
  isDirectory: boolean
  isImage: boolean
  size: number
  mtimeMs: number
  exists: boolean
}

export type ManagedLibraryPage = {
  ok: true
  path?: string
  items: ManagedLibraryItem[]
  offset: number
  limit: number
  nextOffset?: number
  warnings?: string[]
}

export type ManagedLibraryPath =
  | { ok: true; path: string; rootPath: string; rootId: string; kind: ManagedLibraryKind }
  | { ok: false; error: string }

export function resolveManagedLibraryPath(filePath: string, userDataRoot: string): ManagedLibraryPath {
  const userData = assertPathAllowed(userDataRoot, userDataRoot)
  if (!userData.ok) return { ok: false, error: userData.error }

  for (const root of MANAGED_LIBRARY_ROOTS) {
    const rootPath = resolve(userData.path, root.id)
    if (isSymlinkOrJunction(rootPath)) continue
    const rootBoundary = assertPathAllowed(rootPath, userData.path)
    if (!rootBoundary.ok) continue
    const target = assertPathAllowed(filePath, rootBoundary.path)
    if (target.ok) {
      return {
        ok: true,
        path: target.path,
        rootPath: rootBoundary.path,
        rootId: root.id,
        kind: root.kind
      }
    }
  }
  return { ok: false, error: 'Ruta fuera de las carpetas administradas por Kawaii' }
}

function isImageName(name: string): boolean {
  return /\.(png|jpe?g|webp|gif)$/i.test(name)
}

export async function listManagedLibrary(
  userDataRoot: string,
  options?: { path?: string; offset?: number; limit?: number }
): Promise<ManagedLibraryPage | { ok: false; error: string }> {
  const offset = options?.offset ?? 0
  const limit = options?.limit ?? 40
  if (!Number.isInteger(offset) || offset < 0 || offset > 50_000) {
    return { ok: false, error: 'offset debe ser entero entre 0 y 50000' }
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return { ok: false, error: 'limit debe ser entero entre 1 y 100' }
  }

  if (!options?.path) {
    const items: ManagedLibraryItem[] = []
    const warnings: string[] = []
    for (const root of MANAGED_LIBRARY_ROOTS) {
      const requestedRoot = join(userDataRoot, root.id)
      if (isSymlinkOrJunction(requestedRoot)) {
        warnings.push(`${root.id}: enlace simbólico omitido`)
        continue
      }
      const managed = resolveManagedLibraryPath(requestedRoot, userDataRoot)
      if (!managed.ok) {
        warnings.push(`${root.id}: ${managed.error}`)
        continue
      }
      try {
        const info = await lstat(managed.path)
        if (info.isSymbolicLink()) continue
        items.push({
          name: root.label,
          path: managed.path,
          kind: root.kind,
          isDirectory: info.isDirectory(),
          isImage: false,
          size: info.isFile() ? info.size : 0,
          mtimeMs: info.mtimeMs,
          exists: true
        })
      } catch (error) {
        if (!isMissingPathError(error)) {
          return {
            ok: false,
            error: error instanceof Error ? error.message : String(error)
          }
        }
        items.push({
          name: root.label,
          path: managed.path,
          kind: root.kind,
          isDirectory: true,
          isImage: false,
          size: 0,
          mtimeMs: 0,
          exists: false
        })
      }
    }
    const page = items.slice(offset, offset + limit)
    return {
      ok: true,
      items: page,
      offset,
      limit,
      ...(offset + page.length < items.length ? { nextOffset: offset + page.length } : {}),
      ...(warnings.length ? { warnings } : {})
    }
  }

  if (isSymlinkOrJunction(options.path)) {
    return { ok: false, error: 'No se permite navegar por enlaces simbólicos' }
  }
  const managed = resolveManagedLibraryPath(options.path, userDataRoot)
  if (!managed.ok) return managed
  if (!isPathInsideRoot(managed.path, managed.rootPath)) {
    return { ok: false, error: 'Ruta fuera de la carpeta administrada' }
  }

  let directoryInfo
  try {
    directoryInfo = await lstat(managed.path)
  } catch (error) {
    if (normalizeForCompare(managed.path) === normalizeForCompare(managed.rootPath)) {
      return { ok: true, path: managed.path, items: [], offset, limit }
    }
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    }
  }
  if (directoryInfo.isSymbolicLink() || !directoryInfo.isDirectory()) {
    return { ok: false, error: 'La ruta debe ser una carpeta administrada, no un enlace o archivo' }
  }

  const items: ManagedLibraryItem[] = []
  let visibleIndex = 0
  let hasMore = false
  const directory = await opendir(managed.path)
  try {
    for await (const entry of directory) {
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue
      if (!entry.isDirectory() && !entry.isFile()) continue
      const entryPath = join(managed.path, entry.name)
      let info
      try {
        info = await lstat(entryPath)
      } catch (error) {
        if (isMissingPathError(error)) continue
        return {
          ok: false,
          error: error instanceof Error ? error.message : String(error)
        }
      }
      if (info.isSymbolicLink() || (!info.isDirectory() && !info.isFile())) continue
      if (visibleIndex++ < offset) continue
      if (items.length === limit) {
        hasMore = true
        break
      }
      items.push({
        name: entry.name,
        path: entryPath,
        kind: managed.kind,
        isDirectory: info.isDirectory(),
        isImage: info.isFile() && isImageName(entry.name),
        size: info.isFile() ? info.size : 0,
        mtimeMs: info.mtimeMs,
        exists: true
      })
    }
  } finally {
    await directory.close().catch(() => undefined)
  }
  items.sort((a, b) => a.name.localeCompare(b.name))
  return {
    ok: true,
    path: managed.path,
    items,
    offset,
    limit,
    ...(hasMore ? { nextOffset: offset + items.length } : {})
  }
}

function isMissingPathError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'ENOENT'
  )
}
