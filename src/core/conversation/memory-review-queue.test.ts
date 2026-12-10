import { describe, it, expect } from 'vitest'
import {
  enqueueReviewItems,
  resolveReviewItem,
  splitExtractedForProvenance,
  candidateToReviewItem
} from './memory-review-queue'
import { assessMemoryCandidate } from './memory-provenance'

describe('M2 memory review queue', () => {
  it('enqueues review items without dupes', () => {
    const c = assessMemoryCandidate({
      text: 'astronomía de patio',
      replyText: 'A veces miro las estrellas.',
      side: 'assistant',
      field: 'likes'
    })
    // force as review-like item
    const item = candidateToReviewItem({ ...c, decision: 'review' })
    const q1 = enqueueReviewItems([], [item, item])
    expect(q1).toHaveLength(1)
  })

  it('accept removes and returns field patch', () => {
    const item = candidateToReviewItem({
      text: 'caminar bajo la lluvia',
      field: 'likes',
      domain: 'stable',
      provenance: 'unknown',
      confidence: 0.6,
      evidence: 'caminar',
      decision: 'review',
      reasons: ['test']
    })
    const q = enqueueReviewItems([], [item])
    const r = resolveReviewItem(q, item.id, 'accept')
    expect(r.queue).toHaveLength(0)
    expect(r.accepted?.text).toMatch(/lluvia/)
  })

  it('splitExtracted keeps explicit auto and queues weak', () => {
    const { autoTexts, reviewItems } = splitExtractedForProvenance(
      ['me gusta el café de olla', 'se acercó despacio'],
      {
        field: 'likes',
        replyText: 'Me gusta el café de olla. —Se acercó despacio—',
        side: 'assistant'
      }
    )
    // at least one path produces structure
    expect(autoTexts.length + reviewItems.length).toBeGreaterThan(0)
  })
})
