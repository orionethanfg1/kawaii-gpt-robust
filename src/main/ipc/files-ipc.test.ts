import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const electronMock = vi.hoisted(() => {
  const handlers = new Map<string, (...args: unknown[]) => unknown>()
  return {
    handlers,
    userData: '',
    shell: {
      trashItem: vi.fn(async () => undefined),
      openPath: vi.fn(async () => ''),
      showItemInFolder: vi.fn(),
      openExternal: vi.fn(async () => undefined)
    }
  }
})

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) => {
      electronMock.handlers.set(channel, handler)
    }
  },
  app: {
    getPath: () => electronMock.userData,
    getAppPath: () => electronMock.userData
  },
  shell: electronMock.shell,
  dialog: {
    showOpenDialog: vi.fn(async () => ({ canceled: true, filePaths: [] })),
    showSaveDialog: vi.fn(async () => ({ canceled: true, filePath: undefined }))
  }
}))

import './files-ipc'

describe('managed file IPC', () => {
  let userData = ''
  let uploads = ''

  const invoke = async (channel: string, payload?: unknown): Promise<unknown> => {
    const handler = electronMock.handlers.get(channel)
    if (!handler) throw new Error(`IPC handler not registered: ${channel}`)
    return await handler({}, payload)
  }

  beforeEach(async () => {
    userData = await mkdtemp(join(tmpdir(), 'kawaii-files-ipc-'))
    uploads = join(userData, 'user-uploads')
    electronMock.userData = userData
    await mkdir(uploads, { recursive: true })
  })

  afterEach(async () => {
    if (userData) await rm(userData, { recursive: true, force: true })
    userData = ''
    uploads = ''
  })

  it('lists only managed folders and reads bounded text without accepting outside paths', async () => {
    const source = join(uploads, 'notes.txt')
    await writeFile(source, 'x'.repeat(1_500), 'utf8')

    const roots = (await invoke('files:listLibrary')) as {
      ok: boolean
      items: Array<{ path: string; isDirectory: boolean }>
    }
    expect(roots.ok).toBe(true)
    expect(roots.items).toContainEqual(
      expect.objectContaining({ path: uploads, isDirectory: true })
    )

    const page = (await invoke('files:listLibrary', { path: uploads })) as {
      ok: boolean
      items: Array<{ path: string; name: string }>
    }
    expect(page.ok).toBe(true)
    expect(page.items).toContainEqual(expect.objectContaining({ path: source, name: 'notes.txt' }))

    const read = (await invoke('files:readTextFileAllowed', {
      path: source,
      maxChars: 1_000
    })) as { ok: boolean; text: string; truncated: boolean; sourceHash: string }
    expect(read).toMatchObject({ ok: true, text: 'x'.repeat(1_000), truncated: true })
    expect(read.sourceHash).toMatch(/^[a-f0-9]{64}$/)

    const outside = await invoke('files:readTextFileAllowed', {
      path: join(userData, 'settings.json')
    })
    expect(outside).toMatchObject({ ok: false })
  })

  it('rejects a changed move destination, then consumes the exact ticket once', async () => {
    const source = join(uploads, 'move-me.txt')
    const destination = join(uploads, 'moved.txt')
    const alteredDestination = join(uploads, 'other.txt')
    await writeFile(source, 'payload', 'utf8')

    const issued = (await invoke('files:issueMutationTicket', {
      op: 'move',
      path: source,
      dest: destination
    })) as { ok: boolean; ticket: string }
    expect(issued.ok).toBe(true)

    const altered = await invoke('files:mutatePath', {
      op: 'move',
      path: source,
      dest: alteredDestination,
      ticket: issued.ticket
    })
    expect(altered).toMatchObject({ ok: false })
    expect(await readFile(source, 'utf8')).toBe('payload')

    const moved = await invoke('files:mutatePath', {
      op: 'move',
      path: source,
      dest: destination,
      ticket: issued.ticket
    })
    expect(moved).toMatchObject({ ok: true })
    expect(await readFile(destination, 'utf8')).toBe('payload')
    await expect(readFile(source, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })

    const replay = await invoke('files:mutatePath', {
      op: 'move',
      path: source,
      dest: destination,
      ticket: issued.ticket
    })
    expect(replay).toMatchObject({ ok: false })
  })

  it('requires an exact edit ticket and rejects if the reviewed source changes', async () => {
    const source = join(uploads, 'edit-me.txt')
    await writeFile(source, 'original', 'utf8')
    const original = (await invoke('files:readTextFileAllowed', { path: source })) as {
      sourceHash: string
    }
    const stale = (await invoke('files:issueMutationTicket', {
      op: 'write',
      path: source,
      content: 'approved edit',
      sourceHash: original.sourceHash
    })) as { ok: boolean; ticket: string }
    expect(stale.ok).toBe(true)

    await writeFile(source, 'changed during approval', 'utf8')
    const rejected = await invoke('files:writeTextFileAllowed', {
      path: source,
      content: 'approved edit',
      ticket: stale.ticket
    })
    expect(rejected).toMatchObject({ ok: false })
    expect(await readFile(source, 'utf8')).toBe('changed during approval')

    const current = (await invoke('files:readTextFileAllowed', { path: source })) as {
      sourceHash: string
    }
    const approved = (await invoke('files:issueMutationTicket', {
      op: 'write',
      path: source,
      content: 'approved edit',
      sourceHash: current.sourceHash
    })) as { ok: boolean; ticket: string }
    const written = await invoke('files:writeTextFileAllowed', {
      path: source,
      content: 'approved edit',
      ticket: approved.ticket
    })
    expect(written).toMatchObject({ ok: true })
    expect(await readFile(source, 'utf8')).toBe('approved edit')

    const confirmOnly = await invoke('files:writeTextFileAllowed', {
      path: source,
      content: 'not approved',
      confirm: true
    })
    expect(confirmOnly).toMatchObject({ ok: false })
    expect(await readFile(source, 'utf8')).toBe('approved edit')
  })
})
