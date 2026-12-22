import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useChatStore } from '@shared/lib/stores/chatStore'
import { persistMissingChatAttachments } from '@features/chat/services/persistChatAttachments'
import { collectAttachmentLibrary, filterLibraryItems } from './collectAttachmentLibrary'
import type { DiskLibraryRow, LibraryFilter, LibraryItem } from './libraryTypes'

export function useLibraryData(open: boolean) {
  const conversations = useChatStore((s) => s.conversations)
  const [disk, setDisk] = useState<DiskLibraryRow[]>([])
  const [filter, setFilter] = useState<LibraryFilter>('all')
  const [query, setQuery] = useState('')
  const [loadingDisk, setLoadingDisk] = useState(false)
  const [diskError, setDiskError] = useState('')
  const [folderPath, setFolderPath] = useState<string | undefined>()
  const [nextOffset, setNextOffset] = useState<number | undefined>()
  const diskRequest = useRef(0)

  const chatItems: LibraryItem[] = useMemo(
    () => collectAttachmentLibrary(conversations, 150),
    [conversations]
  )

  const refreshDisk = useCallback(async (offset = 0, append = false) => {
    const requestId = ++diskRequest.current
    setLoadingDisk(true)
    try {
      const res = await window.kawaii?.filesListLibrary?.({
        path: folderPath,
        offset,
        limit: 40
      })
      if (requestId !== diskRequest.current) return
      if (!res?.ok) throw new Error(res?.error || 'No se pudo listar la carpeta')
      const rows = (res?.items || []) as Array<Record<string, unknown>>
      const page = rows.map((r) => ({
          name: String(r.name || r.fileName || 'archivo'),
          path: String(r.path || r.filePath || ''),
          kind: String(r.kind || r.type || 'file'),
          size: Number(r.size || 0),
          isDirectory: Boolean(r.isDirectory),
          isImage: Boolean(
            r.isImage ||
              String(r.kind || '').includes('image') ||
              /\.(png|jpe?g|webp|gif)$/i.test(String(r.name || r.path || ''))
          )
        })).filter((d) => d.path)
      setDisk((current) => append ? [...current, ...page] : page)
      setNextOffset(res?.nextOffset)
      setDiskError('')
    } catch (error) {
      if (requestId !== diskRequest.current) return
      if (!append) setDisk([])
      setNextOffset(undefined)
      setDiskError(error instanceof Error ? error.message : String(error))
    } finally {
      if (requestId === diskRequest.current) setLoadingDisk(false)
    }
  }, [folderPath])

  useEffect(() => {
    if (!open) return
    void persistMissingChatAttachments().catch(() => null)
    void refreshDisk()
  }, [open, refreshDisk])

  const filteredChat = useMemo(
    () => filterLibraryItems(chatItems, filter, query),
    [chatItems, filter, query]
  )

  const filteredDisk = useMemo(() => {
    if (filter === 'images' || filter === 'docs' || filter === 'generated') {
      if (filter === 'generated') return []
      if (filter === 'images') {
        return disk.filter(
          (d) =>
            d.isDirectory ||
            (d.isImage &&
              (!query.trim() ||
                d.name.toLowerCase().includes(query.trim().toLowerCase()) ||
                d.path.toLowerCase().includes(query.trim().toLowerCase())))
        )
      }
      return disk.filter(
        (d) =>
          d.isDirectory ||
          (!d.isImage &&
            (!query.trim() ||
              d.name.toLowerCase().includes(query.trim().toLowerCase()) ||
              d.path.toLowerCase().includes(query.trim().toLowerCase())))
      )
    }
    if (filter === 'disk' || filter === 'all') {
      const q = query.trim().toLowerCase()
      return disk.filter(
        (d) => !q || d.name.toLowerCase().includes(q) || d.path.toLowerCase().includes(q)
      )
    }
    return []
  }, [disk, filter, query])

  return {
    chatItems,
    filteredChat,
    disk,
    filteredDisk,
    filter,
    setFilter,
    folderPath,
    openFolder: (path: string) => {
      diskRequest.current += 1
      setFolderPath(path)
      setDisk([])
      setNextOffset(undefined)
      setQuery('')
    },
    goToLibraryRoots: () => {
      diskRequest.current += 1
      setFolderPath(undefined)
      setDisk([])
      setNextOffset(undefined)
    },
    goToParentFolder: () => {
      if (!folderPath) return
      diskRequest.current += 1
      const parts = folderPath.split(/[\\/]/)
      const rootIds = new Set([
        'user-uploads',
        'chat-attachments',
        'app-context',
        'images',
        'generated-images',
        'wardrobe',
        'backups'
      ])
      const rootIndex = parts.reduce(
        (lastIndex, part, index) => (rootIds.has(part.toLowerCase()) ? index : lastIndex),
        -1
      )
      if (rootIndex < 0 || parts.length <= rootIndex + 1) {
        setFolderPath(undefined)
        setDisk([])
        setNextOffset(undefined)
        return
      }
      const separator = folderPath.includes('\\') ? '\\' : '/'
      setFolderPath(parts.slice(0, -1).join(separator))
      setDisk([])
      setNextOffset(undefined)
    },
    query,
    setQuery,
    loadingDisk,
    diskError,
    nextOffset,
    refreshDisk,
    counts: {
      all: chatItems.length + disk.length,
      images: chatItems.filter((i) => i.kind === 'img' || i.kind === 'gen').length,
      docs: chatItems.filter((i) => i.kind === 'doc').length,
      generated: chatItems.filter((i) => i.source === 'generated' || i.kind === 'gen').length,
      disk: disk.length
    }
  }
}
