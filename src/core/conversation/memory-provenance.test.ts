import { describe, it, expect } from 'vitest'
import {
  assessMemoryCandidate,
  filterTextsByProvenance,
  partitionCandidates,
  assessManyCandidates
} from './memory-provenance'

describe('M2 memory provenance', () => {
  it('rejects image/generation requests as stable likes', () => {
    const c = assessMemoryCandidate({
      text: 'pose sensual en la ventana',
      field: 'likes',
      userText: 'genera una imagen de ti en pose sensual',
      side: 'user'
    })
    expect(c.decision).toBe('reject')
    expect(c.provenance).toBe('image_request')
  })

  it('auto-persists explicit assistant self preference', () => {
    const c = assessMemoryCandidate({
      text: 'me gusta el café de olla',
      field: 'likes',
      replyText: 'La verdad me gusta el café de olla por las mañanas.',
      side: 'assistant'
    })
    expect(c.decision).toBe('auto_persist')
    expect(c.domain).toBe('stable')
    expect(c.confidence).toBeGreaterThanOrEqual(0.78)
  })

  it('rejects negation / correction', () => {
    const c = assessMemoryCandidate({
      text: 'el jazz',
      field: 'likes',
      userText: 'ya no te gusta el jazz, olvida eso',
      side: 'user'
    })
    expect(c.decision).toBe('reject')
    expect(c.provenance).toBe('negation')
  })

  it('marks scene narrative as episode/review or reject, not auto stable', () => {
    const c = assessMemoryCandidate({
      text: 'se acercó y susurró al oído',
      field: 'likes',
      replyText: '—Se acercó y susurró al oído con ternura—',
      side: 'assistant'
    })
    expect(c.decision).not.toBe('auto_persist')
    expect(['episode', 'reject']).toContain(c.domain)
  })

  it('filterTextsByProvenance drop-reject keeps explicit likes', () => {
    const { kept, rejected } = filterTextsByProvenance(
      ['me gusta el té verde', 'pose en la cama para la foto'],
      {
        field: 'likes',
        userText: 'genera una foto',
        side: 'assistant',
        mode: 'drop-reject'
      }
    )
    expect(kept.some((k) => /té verde/i.test(k))).toBe(true)
  })

  it('partition separates auto / review / reject', () => {
    const list = assessManyCandidates(
      ['me gusta leer', 'hoy estoy cansada'],
      { field: 'likes', side: 'assistant', replyText: 'me gusta leer por las noches' }
    )
    const p = partitionCandidates(list)
    expect(p.autoPersist.length + p.review.length + p.reject.length).toBe(list.length)
  })
})
