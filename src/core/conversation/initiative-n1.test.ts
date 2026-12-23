import { describe, it, expect } from 'vitest'
import {
  parseInitiativeDecision,
  buildInitiativeDecisionMessages
} from './initiative'

describe('N1 initiative decision', () => {
  it('parses SILENCIO', () => {
    expect(parseInitiativeDecision('SILENCIO').speak).toBe(false)
    expect(parseInitiativeDecision('silencio\n').speak).toBe(false)
  })

  it('accepts a legacy label but does not publish an empty marker', () => {
    expect(parseInitiativeDecision('MENSAJE').speak).toBe(false)
    expect(parseInitiativeDecision('MENSAJE\nextra').speak).toBe(false)
    expect(parseInitiativeDecision('MENSAJE: Retomamos los bocetos pendientes?').speak).toBe(true)
  })

  it('does not reject natural prose just because it begins with an opinion', () => {
    expect(
      parseInitiativeDecision('Creo que hoy te vendría bien descansar; aquí estoy.')
    ).toMatchObject({ speak: true, reason: 'message' })
  })

  it('decision messages include personality and unanswered streak', () => {
    const msgs = buildInitiativeDecisionMessages({
      characterName: 'Niamh',
      personality: 'cálida',
      tone: 'warm',
      unansweredInitiatives: 2,
      recentLines: ['Usuario: hola']
    })
    expect(msgs[0].role).toBe('system')
    expect(msgs[0].content).toMatch(/sin respuesta/i)
    expect(msgs[0].content).toMatch(/personalidad.*determinan/i)
    expect(msgs[0].content).toMatch(/SILENCIO/)
  })
})
