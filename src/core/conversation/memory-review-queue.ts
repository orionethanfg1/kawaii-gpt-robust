/**
 * M2 — Pending review queue for memory candidates (pure).
 * Host decides accept → auto field merge / reject → drop. No LLM writes.
 */

import type { MemoryCandidate, MemoryCandidateField } from './memory-provenance'
import { assessManyCandidates, partitionCandidates } from './memory-provenance'

export type MemoryReviewItem = {
  id: string
  text: string
  field: MemoryCandidateField
  domain: string
  provenance: string
  confidence: number
  reasons: string[]
  side: 'assistant' | 'user'
  createdAt: number
  /** conversation / turn hint (optional) */
  source?: string
}

export type MemoryReviewQueue = MemoryReviewItem[]

export function emptyReviewQueue(): MemoryReviewQueue {
  return []
}

function itemId(c: MemoryCandidate, side: string, at: number): string {
  const key = `${side}:${c.field}:${c.text.toLowerCase().slice(0, 48)}`
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0
  return `mr-${h.toString(16)}-${at.toString(36).slice(-4)}`
}

export function candidateToReviewItem(
  c: MemoryCandidate,
  opts?: { side?: 'assistant' | 'user'; at?: number; source?: string }
): MemoryReviewItem {
  const at = opts?.at ?? Date.now()
  const side = opts?.side || 'assistant'
  return {
    id: itemId(c, side, at),
    text: c.text,
    field: c.field,
    domain: c.domain,
    provenance: c.provenance,
    confidence: c.confidence,
    reasons: c.reasons || [],
    side,
    createdAt: at,
    source: opts?.source
  }
}

/** Merge new review items; dedupe by normalized text+field+side. Cap length. */
export function enqueueReviewItems(
  queue: MemoryReviewQueue | null | undefined,
  items: MemoryReviewItem[],
  max = 40
): MemoryReviewQueue {
  const out = [...(queue || [])]
  const seen = new Set(
    out.map((x) => `${x.side}|${x.field}|${x.text.toLowerCase().trim()}`)
  )
  for (const it of items) {
    const k = `${it.side}|${it.field}|${it.text.toLowerCase().trim()}`
    if (seen.has(k)) continue
    seen.add(k)
    out.unshift(it)
  }
  return out.slice(0, max)
}

export function removeReviewItem(
  queue: MemoryReviewQueue | null | undefined,
  id: string
): MemoryReviewQueue {
  return (queue || []).filter((x) => x.id !== id)
}

export type ReviewResolution = 'accept' | 'reject'

export type ApplyReviewResult = {
  queue: MemoryReviewQueue
  /** Field patches only when accept */
  accepted?: { field: MemoryCandidateField; text: string; side: 'assistant' | 'user' }
}

export function resolveReviewItem(
  queue: MemoryReviewQueue | null | undefined,
  id: string,
  resolution: ReviewResolution
): ApplyReviewResult {
  const list = queue || []
  const item = list.find((x) => x.id === id)
  const next = list.filter((x) => x.id !== id)
  if (!item) return { queue: next }
  if (resolution === 'reject') return { queue: next }
  return {
    queue: next,
    accepted: { field: item.field, text: item.text, side: item.side }
  }
}

/**
 * From raw extracted strings → assess → split auto vs review.
 * Used by collector without expanding auto surface.
 */
export function splitExtractedForProvenance(
  texts: string[],
  opts: {
    field: MemoryCandidateField
    userText?: string | null
    replyText?: string | null
    side?: 'assistant' | 'user'
  }
): { autoTexts: string[]; reviewItems: MemoryReviewItem[] } {
  const cands = assessManyCandidates(texts, {
    field: opts.field,
    userText: opts.userText,
    replyText: opts.replyText,
    side: opts.side || 'assistant'
  })
  const part = partitionCandidates(cands)
  return {
    autoTexts: part.autoPersist.map((c) => c.text),
    reviewItems: part.review.map((c) =>
      candidateToReviewItem(c, { side: opts.side || 'assistant' })
    )
  }
}
