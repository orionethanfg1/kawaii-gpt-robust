import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LocalRuntimeLogReadResult } from '../core/diagnostics/initiative-log-analysis'

const { handlers, log } = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  log: { content: '', exists: true }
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
  appendFile: async () => undefined,
  mkdir: async () => undefined,
  readFile: async () => log.content,
  stat: async () => ({ size: Buffer.byteLength(log.content) }),
  writeFile: async () => undefined,
  open: async () => {
    if (!log.exists) throw Object.assign(new Error('not found'), { code: 'ENOENT' })
    const bytes = Buffer.from(log.content)
    return {
      stat: async () => ({ size: bytes.length }),
      read: async (target: Buffer, offset: number, length: number, position: number) => {
        const slice = bytes.subarray(position, position + length)
        slice.copy(target, offset)
        return { bytesRead: slice.length, buffer: target }
      },
      close: async () => undefined
    }
  }
}))

import { registerLocalNetIpc } from './local-net'

async function readLog(): Promise<LocalRuntimeLogReadResult> {
  const handler = handlers.get('diagnostics:readLocalRuntimeLog')
  if (!handler) throw new Error('Local runtime log IPC handler was not registered')
  return (await handler({})) as LocalRuntimeLogReadResult
}

describe('local runtime diagnostics IPC', () => {
  beforeEach(() => {
    handlers.clear()
    log.content = ''
    log.exists = true
    registerLocalNetIpc()
  })

  it('returns only sanitized diagnostic fields and counts malformed entries', async () => {
    log.content = [
      JSON.stringify({
        at: '2026-12-23T18:00:00.000Z',
        source: 'initiative',
        event: 'initiative-sent',
        model: 'local-model',
        prompt: 'private conversation',
        response: 'private response',
        endpoint: 'C:\\private\\path'
      }),
      '{"source":"untrusted","event":"test"}',
      '{broken'
    ].join('\n')

    const result = await readLog()

    expect(result).toMatchObject({ ok: true, invalidLines: 2, truncated: false })
    if (!result.ok) throw new Error('Expected the diagnostic log to load')
    expect(result.entries).toEqual([
      {
        at: '2026-12-23T18:00:00.000Z',
        source: 'initiative',
        event: 'initiative-sent',
        model: 'local-model'
      }
    ])
    expect(JSON.stringify(result)).not.toMatch(/private conversation|private response|private\\path/)
  })

  it('reads a bounded tail and marks the result as truncated', async () => {
    const event = JSON.stringify({
      at: '2026-12-23T18:00:00.000Z',
      source: 'initiative',
      event: 'llm-chose-silence'
    })
    log.content = `${'x'.repeat(512 * 1024)}\n${event}\n`

    const result = await readLog()

    expect(result).toMatchObject({ ok: true, truncated: true })
    if (!result.ok) throw new Error('Expected the diagnostic log to load')
    expect(result.entries).toHaveLength(1)
    expect(result.entries[0].event).toBe('llm-chose-silence')
  })
})
