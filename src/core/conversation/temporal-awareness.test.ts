import { describe, it, expect } from 'vitest'
import {
  buildTemporalAwarenessBlock,
  pickFreshWeatherLine,
  resolveThreadTimeAnchors
} from './local-time-context'

describe('T temporal awareness', () => {
  it('compact block always includes clock line', () => {
    const b = buildTemporalAwarenessBlock({
      now: new Date('2026-12-09T15:30:00'),
      mode: 'compact',
      timeZone: 'America/Mexico_City'
    })
    expect(b).toMatch(/CONTEXTO_TEMPORAL/)
    expect(b).toMatch(/Ahora:/)
  })

  it('uses the requested timezone for the day part as well as the clock', () => {
    const b = buildTemporalAwarenessBlock({
      now: new Date('2026-12-09T02:30:00Z'),
      mode: 'compact',
      timeZone: 'Asia/Tokyo'
    })
    expect(b).toMatch(/· mañana\./i)
  })

  it('includes silence from assistant-done pivot', () => {
    const now = new Date('2026-12-09T18:00:00').getTime()
    const anchors = resolveThreadTimeAnchors({
      now,
      lastAssistantDoneAt: now - 3 * 60 * 60 * 1000,
      lastUserAt: now - 3 * 60 * 60 * 1000
    })
    const b = buildTemporalAwarenessBlock({
      now: new Date(now),
      thread: anchors,
      mode: 'compact'
    })
    expect(b).toMatch(/Silencio desde que terminaste|hace/i)
  })

  it('pickFreshWeatherLine rejects stale', () => {
    const now = Date.now()
    expect(pickFreshWeatherLine('26°C soleado', now - 1000, now)).toMatch(/26/)
    expect(pickFreshWeatherLine('26°C', now - 5 * 60 * 60 * 1000, now)).toBeNull()
  })

  it('full mode admits missing weather honestly', () => {
    const b = buildTemporalAwarenessBlock({ mode: 'full', weatherLine: null })
    expect(b).toMatch(/no hay dato fresco|no inventes/i)
  })
})
