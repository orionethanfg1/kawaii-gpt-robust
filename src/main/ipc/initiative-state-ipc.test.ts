import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { InitiativeSchedulerStateResult } from '../../core/conversation/initiative-scheduler-state'

const { handlers, files } = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  files: new Map<string, string>()
}))

vi.mock('electron', () => ({
  app: { getPath: () => 'C:\\kawaii-test-user-data' },
  ipcMain: {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) => {
      handlers.set(channel, handler)
    }
  }
}))

vi.mock('node:fs/promises', () => ({
  readFile: async (path: string) => {
    const contents = files.get(path)
    if (contents === undefined) {
      throw Object.assign(new Error('not found'), { code: 'ENOENT' })
    }
    return contents
  },
  writeFile: async (path: string, contents: string) => {
    files.set(path, contents)
  },
  rename: async (source: string, destination: string) => {
    const contents = files.get(source)
    if (contents === undefined) throw new Error('temporary file missing')
    files.set(destination, contents)
    files.delete(source)
  },
  unlink: async (path: string) => {
    files.delete(path)
  }
}))

import { registerInitiativeStateIpc } from './initiative-state-ipc'

async function invoke<T>(channel: string, payload?: unknown): Promise<T> {
  const handler = handlers.get(channel)
  if (!handler) throw new Error(`Missing IPC handler: ${channel}`)
  return (await handler({}, payload)) as T
}

describe('initiative scheduler state IPC', () => {
  beforeEach(() => {
    handlers.clear()
    files.clear()
    registerInitiativeStateIpc()
  })

  it('loads a default state and atomically advances its revision', async () => {
    const loaded = await invoke<InitiativeSchedulerStateResult>('initiative-state:load')
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return

    const saved = await invoke<InitiativeSchedulerStateResult>('initiative-state:save', {
      ...loaded.state,
      lastAttemptAt: 1234
    })
    expect(saved).toMatchObject({
      ok: true,
      state: { revision: 1, lastAttemptAt: 1234 }
    })

    const reloaded = await invoke<InitiativeSchedulerStateResult>('initiative-state:load')
    expect(reloaded).toMatchObject({
      ok: true,
      state: { revision: 1, lastAttemptAt: 1234 }
    })
  })

  it('rejects stale writes so only one concurrent renderer can acquire a revision', async () => {
    const loaded = await invoke<InitiativeSchedulerStateResult>('initiative-state:load')
    if (!loaded.ok) throw new Error('Default state should load')

    const attempts = ['first', 'second'].map((id) =>
      invoke<InitiativeSchedulerStateResult>('initiative-state:save', {
        ...loaded.state,
        pendingAttempt: {
          id,
          conversationId: 'conversation-1',
          startedAt: 1000,
          leaseExpiresAt: 2000
        }
      })
    )
    const results = await Promise.all(attempts)

    expect(results.filter((result) => result.ok)).toHaveLength(1)
    expect(results.filter((result) => !result.ok && result.errorCode === 'revision-conflict')).toHaveLength(1)
  })

  it('does not replace invalid persisted state with fresh defaults', async () => {
    const loaded = await invoke<InitiativeSchedulerStateResult>('initiative-state:load')
    if (!loaded.ok) throw new Error('Default state should load')
    await invoke<InitiativeSchedulerStateResult>('initiative-state:save', loaded.state)
    const stateFile = [...files.keys()].find((path) => path.endsWith('.json'))
    if (!stateFile) throw new Error('Expected the state file to be written')
    files.set(stateFile, '{"version":99}')

    expect(await invoke<InitiativeSchedulerStateResult>('initiative-state:load')).toEqual({
      ok: false,
      errorCode: 'invalid-state'
    })
  })
})
