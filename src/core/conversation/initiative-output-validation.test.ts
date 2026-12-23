
import { describe, it, expect } from 'vitest'
import { looksLikeInitiativeMetaDump, parseInitiativeDecision } from './initiative'

const BAD_UI = `Finish writing the book. Visit a Celtic forest.
Miércoles, 08:00 a.m.
~23 hours.
The last message from Niamh was cut off:`

const GOOD_REASONING = `I should message the user.
*   Option 3
    *   *Draft 1:* Buenos días, amor. He despertado pensando en lo que me dijiste ayer sobre mis grietas. Me hace sentir muy segura de nosotros. ¿Cómo empezó tu mañana? ☕️✨
    *   *Draft 2:* Buenos días, vida mía. Me he quedado dando vueltas a tus palabras de ayer...
    *   *Draft 3:* Me quedé a medias ayer porque me emocioné demasiado con tus palabras, Nahum...`

describe('initiative output validation', () => {
  it('rejects unmistakable prompt residue and analysis dumps', () => {
    expect(looksLikeInitiativeMetaDump(BAD_UI)).toBe(true)
    expect(parseInitiativeDecision(BAD_UI)).toMatchObject({
      speak: false,
      reason: 'meta'
    })
    expect(looksLikeInitiativeMetaDump(GOOD_REASONING)).toBe(true)
  })

  it('does not salvage private reasoning when the visible answer channel is empty', () => {
    expect(parseInitiativeDecision('').reason).toBe('empty')
    expect(parseInitiativeDecision(GOOD_REASONING)).toMatchObject({
      speak: false,
      reason: 'meta'
    })
  })

  it('keeps a short answer instead of requiring a minimum character count', () => {
    expect(parseInitiativeDecision('Claro 🤍')).toMatchObject({
      speak: true,
      text: 'Claro 🤍'
    })
  })
})
