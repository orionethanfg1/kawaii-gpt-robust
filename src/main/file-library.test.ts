import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { listManagedLibrary } from './file-library'

describe('managed file library', () => {
  let root = ''

  afterEach(async () => {
    if (root) await rm(root, { recursive: true, force: true })
    root = ''
  })

  it('lists known folders, browses only one requested directory, and returns a next page', async () => {
    root = await mkdtemp(join(tmpdir(), 'kawaii-library-'))
    const uploads = join(root, 'user-uploads')
    const nested = join(uploads, 'reports')
    await mkdir(nested, { recursive: true })
    await writeFile(join(uploads, 'root.txt'), 'root')
    await writeFile(join(nested, 'a.txt'), 'a')
    await writeFile(join(nested, 'b.txt'), 'b')

    const roots = await listManagedLibrary(root, { limit: 1 })
    expect(roots.ok).toBe(true)
    if (!roots.ok) return
    expect(roots.items).toHaveLength(1)
    expect(roots.items[0]).toMatchObject({ path: uploads, isDirectory: true })
    expect(roots.nextOffset).toBe(1)
    const remainingRoots = await listManagedLibrary(root, { offset: roots.nextOffset, limit: 10 })
    expect(remainingRoots.ok).toBe(true)
    if (!remainingRoots.ok) return
    expect(remainingRoots.items.some((item) => item.path === uploads)).toBe(false)

    const firstPage = await listManagedLibrary(root, { path: nested, offset: 0, limit: 1 })
    expect(firstPage.ok).toBe(true)
    if (!firstPage.ok) return
    expect(firstPage.items.map((item) => item.name)).toEqual(['a.txt'])
    expect(firstPage.nextOffset).toBe(1)

    const secondPage = await listManagedLibrary(root, {
      path: nested,
      offset: firstPage.nextOffset,
      limit: 1
    })
    expect(secondPage.ok).toBe(true)
    if (!secondPage.ok) return
    expect(secondPage.items.map((item) => item.name)).toEqual(['b.txt'])
    expect(secondPage.nextOffset).toBeUndefined()
  })

  it('rejects paths outside managed folders and skips symlink entries', async () => {
    root = await mkdtemp(join(tmpdir(), 'kawaii-library-'))
    const uploads = join(root, 'user-uploads')
    const outside = await mkdtemp(join(tmpdir(), 'kawaii-outside-'))
    await mkdir(uploads, { recursive: true })
    await symlink(outside, join(root, 'images'), 'junction')
    await writeFile(join(outside, 'secret.txt'), 'not listed')
    await symlink(outside, join(uploads, 'linked-outside'), 'junction')

    const outsideResult = await listManagedLibrary(root, { path: outside })
    expect(outsideResult).toMatchObject({
      ok: false,
      error: 'Ruta fuera de las carpetas administradas por Kawaii'
    })
    const safeResult = await listManagedLibrary(root, { path: uploads })
    expect(safeResult.ok).toBe(true)
    if (!safeResult.ok) return
    expect(safeResult.items).toHaveLength(0)
    const rootLinkResult = await listManagedLibrary(root, { path: join(root, 'images') })
    expect(rootLinkResult.ok).toBe(false)
    await rm(outside, { recursive: true, force: true })
  })

  it('rejects invalid pagination values instead of silently resetting them', async () => {
    root = await mkdtemp(join(tmpdir(), 'kawaii-library-'))
    await expect(listManagedLibrary(root, { offset: 1.5 })).resolves.toMatchObject({
      ok: false,
      error: 'offset debe ser entero entre 0 y 50000'
    })
    await expect(listManagedLibrary(root, { limit: 101 })).resolves.toMatchObject({
      ok: false,
      error: 'limit debe ser entero entre 1 y 100'
    })
  })
})
