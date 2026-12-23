
import { describe, it, expect } from 'vitest'
import { parseInitiativeDecision } from './initiative'

describe('initiative response preservation', () => {
  it('retains a valid response even when it relates to recent context', () => {
    const nudge = 'Cuando quieras te preparo algo fresco para recuperar energía 🤍'
    expect(parseInitiativeDecision(nudge)).toMatchObject({
      speak: true,
      text: nudge,
      reason: 'message'
    })
  })
})
