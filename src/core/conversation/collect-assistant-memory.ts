/**
 * Post-reply memory collector (assistant individuality).
 * B3: reconcile (add/update/remove) instead of blind merge.
 */

import {
  type AssistantMemory,
  extractAssistantSelfFacts,
  hasAssistantMemorySignal,
  emptyAssistantMemory
} from './assistant-memory'
import { reconcileAssistantMemory } from './assistant-memory-reconcile'
import { compactAssistantMemory } from './assistant-memory-compact'
import { processAssistantReplyForMemory } from '../chat/assistant-reply-pipeline'
import { filterTextsByProvenance, assessManyCandidates, partitionCandidates } from './memory-provenance'
import type { MemoryReviewItem } from './memory-review-queue'
import { candidateToReviewItem } from './memory-review-queue'

export type CollectAssistantMemoryResult = {
  ok: boolean
  changed: boolean
  extracted: ReturnType<typeof extractAssistantSelfFacts>
  memory: AssistantMemory
  reason?: string
  persisted?: boolean
  ops?: Array<{ kind: string; field: string; value?: string }>
  /** M2: candidates that need human/host review (not auto-persisted). */
  reviewCandidates?: MemoryReviewItem[]
}

/**
 * Collect self-facts from a finished assistant bubble and reconcile into prev memory.
 * Optional userText enables forget/correct ops («ya no te gusta X»).
 */
export function collectAssistantMemoryFromReply(
  prev: AssistantMemory | null | undefined,
  replyText: string,
  opts?: { userText?: string }
): CollectAssistantMemoryResult {
  const text =
    processAssistantReplyForMemory(String(replyText || '')) || String(replyText || '').trim()
  const extracted = extractAssistantSelfFacts(text, opts?.userText)
  // M2: drop scene/image/negation candidates before reconcile (no store expansion)
  const side = 'assistant' as const
  const filterOpts = { userText: opts?.userText, replyText: text, side, mode: 'drop-reject' as const }
  const reviewCandidates: MemoryReviewItem[] = []
  const collectReview = (texts: string[] | undefined, field: 'likes' | 'dislikes' | 'habits') => {
    if (!texts?.length) return
    const part = partitionCandidates(
      assessManyCandidates(texts, {
        field,
        userText: opts?.userText,
        replyText: text,
        side
      })
    )
    for (const c of part.review) {
      reviewCandidates.push(candidateToReviewItem(c, { side: 'assistant' }))
    }
  }
  collectReview(extracted.likes, 'likes')
  collectReview(extracted.dislikes, 'dislikes')
  collectReview((extracted as { habits?: string[] }).habits, 'habits')
  if (Array.isArray(extracted.likes)) {
    extracted.likes = filterTextsByProvenance(extracted.likes, { ...filterOpts, field: 'likes' }).kept
  }
  if (Array.isArray(extracted.dislikes)) {
    extracted.dislikes = filterTextsByProvenance(extracted.dislikes, {
      ...filterOpts,
      field: 'dislikes'
    }).kept
  }
  if (Array.isArray((extracted as { habits?: string[] }).habits)) {
    ;(extracted as { habits?: string[] }).habits = filterTextsByProvenance(
      (extracted as { habits: string[] }).habits,
      { ...filterOpts, field: 'habits' }
    ).kept
  }
  const base = prev || emptyAssistantMemory()

  const hasExtract = hasAssistantMemorySignal(extracted)
  const hasForget = Boolean(opts?.userText && opts.userText.length >= 6)

  if (!hasExtract && !hasForget) {
    return {
      ok: true,
      changed: false,
      extracted,
      memory: base,
      reason: 'no-signal'
    }
  }

  const result = reconcileAssistantMemory(base, extracted, { userText: opts?.userText })
  const compacted = compactAssistantMemory(result.memory)
  const opsSummary = result.ops
    .filter((o) => o.kind !== 'noop')
    .map((o) => ({ kind: o.kind, field: String(o.field), value: o.value }))

  const changed =
    result.changed ||
    (compacted.likes || []).join('|') !== (result.memory.likes || []).join('|') ||
    (compacted.relational || []).join('|') !== (result.memory.relational || []).join('|')

  return {
    ok: true,
    changed,
    extracted,
    memory: compacted,
    reason: changed ? (result.changed ? 'reconciled' : 'compacted') : 'duplicate',
    ops: opsSummary,
    reviewCandidates
  }
}
