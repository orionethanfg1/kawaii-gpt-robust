/**
 * M2 corpus — precision-oriented Spanish cases (decision expectations).
 * Not a full ML eval; guards regressions on auto vs review vs reject.
 */
import { describe, it, expect } from 'vitest'
import { assessMemoryCandidate } from './memory-provenance'

type Case = {
  name: string
  text: string
  userText?: string
  replyText?: string
  side?: 'assistant' | 'user'
  expectDecision: 'auto_persist' | 'review' | 'reject'
}

const CORPUS: Case[] = [
  {
    name: 'explicit assistant like',
    text: 'el café de olla',
    replyText: 'Me gusta el café de olla por las mañanas.',
    side: 'assistant',
    expectDecision: 'auto_persist'
  },
  {
    name: 'image generation request',
    text: 'selfie en la playa',
    userText: 'genera una foto de ti en la playa',
    replyText: 'Claro, preparo la imagen.',
    side: 'assistant',
    expectDecision: 'reject'
  },
  {
    name: 'negation forget',
    text: 'jazz',
    userText: 'ya no te gusta el jazz, olvida eso',
    replyText: 'De acuerdo, lo quito.',
    side: 'assistant',
    expectDecision: 'reject'
  },
  {
    name: 'scene narrative no pref',
    text: 'se acercó y susurró al oído',
    replyText: '—Se acercó y susurró al oído con ternura—',
    side: 'assistant',
    expectDecision: 'review'
  },
  {
    name: 'ambiguous short fragment',
    text: 'tal vez',
    replyText: 'tal vez',
    side: 'assistant',
    expectDecision: 'reject'
  },
  {
    name: 'relational soft',
    text: 'que me digas mi cielo',
    replyText: 'Me gusta que me digas mi cielo cuando estamos juntos.',
    side: 'assistant',
    expectDecision: 'auto_persist'
  },
  {
    name: 'temporal mood',
    text: 'hoy me siento inquieta',
    replyText: 'Hoy me siento un poco inquieta.',
    side: 'assistant',
    expectDecision: 'review'
  },
  {
    name: 'user explicit preference about self',
    text: 'el té verde',
    userText: 'me gusta el té verde',
    side: 'user',
    expectDecision: 'auto_persist'
  }
]

describe('M2 provenance corpus', () => {
  for (const c of CORPUS) {
    it(c.name, () => {
      const r = assessMemoryCandidate({
        text: c.text,
        userText: c.userText,
        replyText: c.replyText || c.text,
        side: c.side || 'assistant',
        field: 'likes'
      })
      expect(r.decision).toBe(c.expectDecision)
    })
  }

  it('corpus size is stable guard (≥8 cases)', () => {
    expect(CORPUS.length).toBeGreaterThanOrEqual(8)
  })
})
