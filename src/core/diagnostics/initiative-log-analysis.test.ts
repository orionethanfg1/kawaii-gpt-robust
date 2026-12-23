import { describe, expect, it } from 'vitest'
import {
  analyzeInitiativeLog,
  type LocalRuntimeDiagnosticEvent
} from './initiative-log-analysis'

const now = Date.parse('2026-12-23T18:00:00.000Z')

function initiativeEvent(
  event: string,
  at = new Date(now - 1000).toISOString(),
  extra: Partial<LocalRuntimeDiagnosticEvent> = {}
): LocalRuntimeDiagnosticEvent {
  return { at, source: 'initiative', event, ...extra }
}

describe('initiative log analysis', () => {
  it('explains that an explicit silence is a valid outcome', () => {
    const report = analyzeInitiativeLog([initiativeEvent('llm-chose-silence')], { now })

    expect(report.severity).toBe('ok')
    expect(report.title).toMatch(/eligió guardar silencio/i)
    expect(report.nextStep).toMatch(/intervalo configurado/i)
  })

  it('prioritizes durable-state failures over routine provider events', () => {
    const report = analyzeInitiativeLog(
      [
        initiativeEvent('scheduler-state-persist-failed'),
        {
          at: new Date(now).toISOString(),
          source: 'provider',
          event: 'request-completed',
          provider: 'ollama',
          endpoint: '/api/chat',
          status: 200
        }
      ],
      { now }
    )

    expect(report.severity).toBe('error')
    expect(report.title).toMatch(/persistencia/i)
    expect(report.evidence[0].event).toBe('scheduler-state-persist-failed')
  })

  it('reports an overdue scheduled timer when no later firing is recorded', () => {
    const scheduledAt = new Date(now - 60_000).toISOString()
    const report = analyzeInitiativeLog(
      [
        initiativeEvent('timer-scheduled', scheduledAt, { delayMs: 20_000 }),
        {
          at: new Date(now).toISOString(),
          source: 'provider',
          event: 'request-completed',
          provider: 'lmstudio',
          endpoint: '/v1/chat/completions',
          status: 200
        }
      ],
      { now }
    )

    expect(report.severity).toBe('warning')
    expect(report.title).toMatch(/timer venció/i)
    expect(report.eventCount).toBe(2)
  })

  it('labels provider errors as contextual, not definitively initiative-owned', () => {
    const firedAt = new Date(now - 15_000).toISOString()
    const report = analyzeInitiativeLog(
      [
        initiativeEvent('timer-fired', firedAt),
        {
          at: new Date(now - 5_000).toISOString(),
          source: 'provider',
          event: 'request-failed',
          provider: 'ollama',
          endpoint: '/api/chat',
          status: 0,
          errorCode: 'AbortError'
        }
      ],
      { now }
    )

    expect(report.severity).toBe('warning')
    expect(report.summary).toMatch(/no incluye un ID de correlación/i)
    expect(report.evidence).toHaveLength(2)
  })

  it('does not present a missing conversation as a provider failure', () => {
    const report = analyzeInitiativeLog(
      [initiativeEvent('blocked', undefined, { reason: 'no-active-conversation' })],
      { now }
    )

    expect(report.severity).toBe('info')
    expect(report.summary).toMatch(/no hay una conversación activa/i)
    expect(report.nextStep).toMatch(/abre una conversación/i)
  })

  it('does not claim initiative diagnostics from provider-only history', () => {
    const report = analyzeInitiativeLog(
      [
        {
          at: new Date(now).toISOString(),
          source: 'provider',
          event: 'request-failed',
          provider: 'ollama',
          endpoint: '/api/chat'
        }
      ],
      { now }
    )

    expect(report.severity).toBe('unknown')
    expect(report.eventCount).toBe(1)
    expect(report.summary).toMatch(/no se puede atribuir/i)
  })
})
