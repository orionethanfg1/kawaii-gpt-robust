/**
 * Auto-update character relationship role from chat dynamics.
 */

import {
  detectRelationshipShift,
  extractReactionFromAssistant,
  MAX_RELATIONSHIP_HISTORY
} from '@core/character/relationship-detect'
import type { AssistantMemory } from '@core/conversation/assistant-memory'
import { useSettingsStore } from '@shared/lib/stores/settingsStore'

export type RelationshipSyncResult = {
  updated: boolean
  fromRole?: string
  toRole?: string
  reaction?: string
}

/**
 * Call with the user message (and optionally assistant reply after generation).
 * Updates settings.character in place when a clear shift is detected.
 */
export function syncRelationshipFromTurn(
  userText: string,
  assistantText?: string,
  context?: { conversationId?: string }
): RelationshipSyncResult {
  try {
    const settings = useSettingsStore.getState().settings
    const ch = settings.character || { name: 'Asistente', tagline: '', personality: '', style: '', visualEmoji: '', traits: [] }
    const current = (ch.relationshipRole || '').trim()
    const shift = detectRelationshipShift(userText, current)
    if (!shift) {
      // Still allow refining reaction if already in a role and assistant spoke about feelings
      if (assistantText && current) {
        const rx = extractReactionFromAssistant(assistantText)
        if (rx && rx !== ch.relationshipReaction) {
          useSettingsStore.getState().update({
            character: {
              ...ch,
              relationshipReaction: rx
            }
          })
          return { updated: true, fromRole: current, toRole: current, reaction: rx }
        }
      }
      return { updated: false }
    }

    const reaction =
      (assistantText && extractReactionFromAssistant(assistantText)) ||
      shift.suggestedReaction

    const entry = {
      at: Date.now(),
      fromRole: current || '(sin rol)',
      toRole: shift.toRole,
      trigger: shift.trigger,
      reaction
    }
    const history = [...(ch.relationshipHistory || []), entry].slice(-MAX_RELATIONSHIP_HISTORY)

    let assistantMemory: AssistantMemory =
      useSettingsStore.getState().settings.assistantMemory
    let memoryEpisodes = (useSettingsStore.getState().settings as { memoryEpisodes?: unknown })
      .memoryEpisodes
    try {
      const { applyGrowthMilestone } = require('@core/conversation/memory-growth') as typeof import('@core/conversation/memory-growth')
      const { appendEpisode } = require('@core/conversation/memory-episodes') as typeof import('@core/conversation/memory-episodes')
      assistantMemory = applyGrowthMilestone(assistantMemory, {
        type: 'relationship_stage',
        from: current || undefined,
        to: shift.toRole
      })
      memoryEpisodes = appendEpisode(memoryEpisodes as never, {
        summary: `El vínculo pasó de «${current || 'sin rol'}» a «${shift.toRole}».`,
        tags: ['relationship', 'rol', String(shift.toRole).toLowerCase().slice(0, 24)],
        conversationId: context?.conversationId,
        sourceRef: context?.conversationId
          ? { kind: 'conversation', conversationId: context.conversationId }
          : undefined
      })
    } catch {
      /* E2 optional */
    }
    useSettingsStore.getState().update({
      character: {
        ...ch,
        relationshipRole: shift.toRole,
        relationshipReaction: reaction,
        relationshipHistory: history
      },
      assistantMemory,
      memoryEpisodes
    } as never)

    return {
      updated: true,
      fromRole: entry.fromRole,
      toRole: entry.toRole,
      reaction
    }
  } catch (e) {
    console.warn('[relationshipSync]', e)
    return { updated: false }
  }
}
