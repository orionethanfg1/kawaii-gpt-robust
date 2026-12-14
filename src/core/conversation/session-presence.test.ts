import { describe, it, expect } from 'vitest'
import {
  emptySessionPresence,
  recordAppBackground,
  recordAppForeground,
  recordSessionOpen,
  backgroundGapMs,
  summarizeSessionAway
} from './session-presence'
import { buildTemporalAwarenessBlock, resolveThreadTimeAnchors } from './local-time-context'

describe('T3 session presence', () => {
  it('records background then foreground gap', () => {
    const t0 = 1_700_000_000_000 // realistic epoch ms
    let s = emptySessionPresence(t0)
    s = recordAppBackground(s, t0 + 60_000)
    s = recordAppForeground(s, t0 + 60_000 + 2 * 60 * 60 * 1000)
    expect(backgroundGapMs(s, t0 + 60_000 + 2 * 60 * 60 * 1000)).toBeGreaterThanOrEqual(
      2 * 60 * 60 * 1000 - 1000
    )
  })

  it('summarizeSessionAway flags long absence', () => {
    // Use realistic epoch so fg = now - 3h stays positive
    const now = 1_700_000_000_000
    const s = {
      lastAppForegroundAt: now - 3 * 60 * 60 * 1000,
      lastAppBackgroundAt: now - 3 * 60 * 60 * 1000 - 1000,
      lastSessionOpenAt: now
    }
    const sum = summarizeSessionAway(s, { now, minAwayMs: 15 * 60_000 })
    expect(sum.sinceForegroundMs).toBeGreaterThanOrEqual(3 * 60 * 60 * 1000 - 1)
    expect(sum.meaningfulAway).toBe(true)
  })

  it('temporal block mentions app gap when session reopen after long silence', () => {
    const now = new Date('2026-12-14T12:00:00').getTime()
    const sessionOpen = now
    const lastDone = now - 5 * 60 * 60 * 1000
    const thread = resolveThreadTimeAnchors({
      now,
      lastAssistantDoneAt: lastDone,
      lastUserAt: lastDone
    })
    const b = buildTemporalAwarenessBlock({
      now: new Date(now),
      thread,
      session: { lastSessionOpenAt: sessionOpen, lastAppForegroundAt: sessionOpen },
      mode: 'compact'
    })
    expect(b).toMatch(/en pausa|app o esta conversaci[oó]n|Silencio desde que terminaste/i)
  })

  it('recordSessionOpen refreshes open + foreground', () => {
    const a = recordSessionOpen({ lastSessionOpenAt: 1, lastAppForegroundAt: 1 }, 99)
    expect(a.lastSessionOpenAt).toBe(99)
    expect(a.lastAppForegroundAt).toBe(99)
  })
})
