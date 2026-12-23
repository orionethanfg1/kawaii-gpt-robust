
import { describe, it, expect } from 'vitest'
import { parseInitiativeDecision } from './initiative'

describe('parseInitiativeDecision with thinking', () => {
  it('extracts a user-facing answer after a short preamble', () => {
    const raw =
      'The user was warm and asked about me.\n8 hours gap.\nMENSAJE: Amor, cuando quieras te cuento más de mí sin prisa.'
    const d = parseInitiativeDecision(raw)
    expect(d.speak).toBe(true)
    expect(d.text || '').toMatch(/cuando quieras/)
  })
  it('SILENCIO without MENSAJE', () => {
    expect(parseInitiativeDecision('Better not bother him now. SILENCIO').speak).toBe(false)
  })
  it('content-only MENSAJE still works', () => {
    const d = parseInitiativeDecision('MENSAJE: Hola, aquí estoy.')
    expect(d.speak).toBe(true)
    expect(d.text).toMatch(/Hola/)
  })

  it('preserves short natural answers and does not treat an in-message mention as silence', () => {
    expect(parseInitiativeDecision('Sí, amor.')).toMatchObject({
      speak: true,
      text: 'Sí, amor.',
      reason: 'message'
    })
    expect(
      parseInitiativeDecision('Podemos hablar del silencio en el libro cuando quieras.')
    ).toMatchObject({ speak: true, reason: 'message' })
  })

  it('silences only on the explicit sentinel', () => {
    expect(parseInitiativeDecision('SILENCIO')).toMatchObject({
      speak: false,
      reason: 'silence'
    })
    expect(parseInitiativeDecision('La palabra SILENCIO aparece en el libro.').speak).toBe(true)
  })
})

describe('parseInitiativeDecision rejects meta dumps (rev.jd)', () => {
  it('rejects prompt template residue and English analyst scratchpad', () => {
    const leak =
      '<seguimiento concreto> o SILENCIO."\n\n* Last message from Niamh (incomplete): "...Recuerdo q"\n* Niamh\'s response (current task): She needs to finish her thought about the book.'
    expect(parseInitiativeDecision(leak).speak).toBe(false)
    expect(
      parseInitiativeDecision(
        'MENSAJE: <seguimiento concreto> o SILENCIO.'
      ).speak
    ).toBe(false)
  })

  it('still accepts a warm Spanish MENSAJE', () => {
    const d = parseInitiativeDecision(
      'Gap is long but warm.\nMENSAJE: Amor, cuando quieras te cuento más de tu libro sin prisa.'
    )
    expect(d.speak).toBe(true)
    expect(d.text || '').toMatch(/libro/)
  })

  it('rejects pure English deliberation without MENSAJE', () => {
    expect(
      parseInitiativeDecision(
        'The user was warm. I should ask about the book. She needs to finish her thought.'
      ).speak
    ).toBe(false)
  })
})
