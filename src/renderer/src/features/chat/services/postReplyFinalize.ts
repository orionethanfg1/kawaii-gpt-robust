/**
 * Post-reply finalize — single owner of:
 *   1) display cleanup (thinking + loop collapse)
 *   2) assistant memory collection (from milder memorySource — B1)
 *   3) relationship sync
 *
 * Extracted from useChat onDone so memory/collapse can evolve without the hook monolith.
 */

import { useChatStore } from '@shared/lib/stores/chatStore'
import { useSettingsStore } from '@shared/lib/stores/settingsStore'
import { bumpTurns } from '@core/conversation/relationship-confidence'
import {
  userReopenedIntimacy,
  clearStaleIntimacyBoundary
} from '@core/conversation/intimacy-stage'
import { maybeNotifyModelRefusal } from './modelRefusalTip'
import { finalizeAssistantReply } from '@core/chat/assistant-reply-pipeline'
import { inferAssistantGender } from '@core/character/pronouns'
import { runAssistantMemoryCollector } from './assistantMemoryCollector'
import {
  findUserMemoryReviewContext,
  scheduleUserMemoryLlmReview
} from './userMemoryLlmReviewer'
import { syncRelationshipFromTurn } from './relationshipSync'
import {
  extractUserMood,
  extractAssistantMood,
  mergeMoodEntry
} from '@core/conversation/mood-memory'
import {
  peekPendingCharacterPhotoOffer,
  wardrobeOfferToMeta,
  clearPendingCharacterPhotoOffer
} from '@core/image/character-photo-offer'
import { detectThirdPartyPhotoIntent } from '@core/image/wardrobe-classify'
import { isReplyCompleteForMemory } from '@core/chat/stitch-continuation'
import { createAssistantMemoryTurnReceipt } from '@core/conversation/assistant-memory-idempotency'

export type PostReplyFinalizeArgs = {
  convId: string
  assistantId: string
  /** User message for this turn */
  userText: string
  /** Full text from orchestrator (pre-UI), if any */
  orchestratorContent?: string
  /** True when this finalization completes an existing assistant bubble. */
  continuation?: boolean
  finishReason?: string | null
  limited?: boolean
}

export type PostReplyFinalizeResult = {
  finalText: string
  rawText: string
  memoryChanged: boolean
  limited?: boolean
}

/**
 * Apply display finalize + memory collector for a completed assistant bubble.
 * Safe to call once from onDone. Never throws.
 */
export function finalizeCompletedAssistantReply(
  args: PostReplyFinalizeArgs
): PostReplyFinalizeResult {
  const { convId, assistantId, userText } = args
  const orchestratorReply = String(args.orchestratorContent || '')
  const conversation = useChatStore
    .getState()
    .conversations.find((item) => item.id === convId)
  const conversationMessages = conversation?.messages || []
  const storedAssistantMessage = conversationMessages.find((message) => message.id === assistantId)
  const storedReply = String(storedAssistantMessage?.content || '')
  const inputReply = storedReply.length > orchestratorReply.length ? storedReply : orchestratorReply
  const inputReplyComplete = isReplyCompleteForMemory(inputReply, {
    finishReason: args.finishReason,
    limited: args.limited
  })

  // Persist after every completed turn (companion history must not vanish)
  try {
    void import('./chatDiskSpill').then(async (m) => {
      try {
        const st = useChatStore.getState()
        const cons = st.conversations || []
        m.noteFullConversationsForSpill(cons)
        const active = cons.find((c) => c.id === convId) || cons.find((c) => c.id === st.activeId)
        if (active && (active.messages?.length || 0) > 0) {
          await m.spillConversationToDisk(active)
        }
      } catch (e) {
        console.warn('[postReplyFinalize] chat spill', e)
      }
    })
  } catch {
    /* */
  }

  if (!args.continuation) {
    // R4: clear intimacy soft-no if user reopens or fact is stale
    try {
      const s0 = useSettingsStore.getState().settings
      const mem0 = s0.userMemory || { facts: [] }
      let facts = clearStaleIntimacyBoundary(mem0.facts || [], {
        lastBoundaryAt: s0.relationshipState?.lastIntimacyProposalAt
      })
      if (userReopenedIntimacy(userText || '')) {
        facts = clearStaleIntimacyBoundary(facts, { force: true })
        const rel = { ...(s0.relationshipState || {}), intimacyOpen: true, updatedAt: Date.now() }
        useSettingsStore.getState().update({
          userMemory: { ...mem0, facts, updatedAt: Date.now() },
          relationshipState: rel
        })
      } else if (facts.length !== (mem0.facts || []).length) {
        useSettingsStore.getState().update({
          userMemory: { ...mem0, facts, updatedAt: Date.now() }
        })
      }
    } catch {
      /* R4 optional */
    }
  }

  // I1–I3: intimacy extraction runs once after a complete canonical reply.
  if (inputReplyComplete) {
    void import('@core/conversation/intimacy-memory')
      .then(({ applyIntimacyExtraction }) => {
        const sI = useSettingsStore.getState().settings
        let msgs: Array<{ role?: string; content?: string }> = []
        try {
          const { useChatStore } =
            require('@shared/lib/stores/chatStore') as typeof import('@shared/lib/stores/chatStore')
          const active = useChatStore.getState().getActive?.()
          msgs = (active?.messages || [])
            .filter(
              (m: { content?: string; meta?: { hideFromUi?: boolean } }) =>
                m.meta?.hideFromUi !== true && !/^\[APP\]/i.test(String(m.content || ''))
            )
            .map((m: { role?: string; content?: string }) => ({
              role: m.role,
              content: String(m.content || '')
            }))
        } catch {
          msgs = []
        }
        if (msgs.length < 4) return

        const done = Boolean(
          (sI.relationshipState as { firstIntimateSceneDone?: boolean } | undefined)
            ?.firstIntimateSceneDone
        )
        const applied = applyIntimacyExtraction({
          facts: sI.userMemory?.facts || [],
          relationship: sI.relationshipState,
          messages: msgs,
          userName: (() => {
            const p = (sI.userMemory as { preferredName?: string } | undefined)?.preferredName
            if (p && !/^(tuyo|tuya|amor|cari[nñ]o)$/i.test(String(p).trim())) return p
            return undefined
          })(),
          characterName: sI.character?.name,
          forceFirst: !done && msgs.length >= 8
        })
        const prevPhase = (sI.relationshipState as { scenePhase?: string } | undefined)?.scenePhase
        let livePhase = applied.phase
        let exitReason: string | undefined
        try {
          const im =
            require('@core/conversation/intimacy-memory') as typeof import('@core/conversation/intimacy-memory')
          const recentTexts = msgs.map((m) => String(m.content || ''))
          const lastUser = [...msgs].reverse().find((m) => m.role === 'user')
          const exit = im.detectIntimateSceneExit({
            userText: lastUser?.content,
            messages: msgs,
            recentTexts
          })
          livePhase = im.resolveLiveIntimatePhase({
            relationship: applied.relationship,
            facts: applied.facts,
            recentTexts,
            userText: String(lastUser?.content || '')
          })
          if (
            exit.exit &&
            (prevPhase === 'scene_active' || livePhase === 'scene_active' || prevPhase === 'open')
          ) {
            livePhase = 'aftercare'
            exitReason = exit.reason
          }
        } catch {
          /* */
        }

        const nowTs = Date.now()
        const relOut = {
          ...applied.relationship,
          scenePhase: livePhase,
          updatedAt: nowTs,
          ...(livePhase === 'scene_active' || livePhase === 'aftercare'
            ? { lastIntimateSceneAt: nowTs }
            : {}),
          ...(exitReason
            ? { lastSceneExitAt: nowTs, lastSceneExitReason: exitReason }
            : {})
        }
        const stickyRefresh = livePhase === 'scene_active' || livePhase === 'aftercare'
        if (
          applied.wroteFirst ||
          applied.wroteNote ||
          applied.phase !== prevPhase ||
          livePhase !== prevPhase ||
          Boolean(exitReason) ||
          stickyRefresh
        ) {
          useSettingsStore.getState().update({
            userMemory: {
              ...(sI.userMemory || { facts: [] }),
              facts: applied.facts,
              updatedAt: nowTs
            },
            relationshipState: relOut
          })
        }
        if (applied.wroteFirst || applied.wroteNote) {
          try {
            const { useChatStore } =
              require('@shared/lib/stores/chatStore') as typeof import('@shared/lib/stores/chatStore')
            const id = useChatStore.getState().activeId
            if (id) useChatStore.getState().setPrivate?.(id, true)
          } catch {
            /* */
          }
        }
        if (applied.wroteFirst) {
          try {
            const { applyGrowthMilestone } =
              require('@core/conversation/memory-growth') as typeof import('@core/conversation/memory-growth')
            const { appendEpisode } =
              require('@core/conversation/memory-episodes') as typeof import('@core/conversation/memory-episodes')
            const prevAm = useSettingsStore.getState().settings.assistantMemory
            const nextAm = applyGrowthMilestone(prevAm, { type: 'first_intimacy' })
            const conv = useChatStore.getState().conversations.find((c) => c.id === convId)
            const epStore = appendEpisode(
              (
                useSettingsStore.getState().settings as {
                  memoryEpisodes?: import('@core/conversation/memory-episodes').EpisodeStore
                }
              ).memoryEpisodes,
              {
                summary:
                  'Primera cercanía íntima compartida' +
                  (sI.character?.name ? ` con ${sI.character.name}` : '') +
                  '.',
                tags: ['intimacy', 'first', 'hito'],
                conversationId: convId,
                conversationTitle: conv?.title,
                sourceRef: {
                  kind: 'conversation',
                  conversationId: convId,
                  messageId: assistantId
                }
              }
            )
            useSettingsStore.getState().update({
              assistantMemory: nextAm,
              memoryEpisodes: epStore
            } as never)
          } catch {
            /* E2/E3 optional */
          }
          void (async () => {
            try {
              const firstLine = applied.facts.find((f) => String(f).startsWith('INTIMACY_FIRST:'))
              const draft = firstLine
                ? String(firstLine).replace(/^INTIMACY_FIRST:\s*/i, '')
                : ''
              if (draft.length < 40) return
              const {
                refineIntimacyFirstInApp,
                commitIntimacyFirstNarrative
              } = await import('./refineIntimacyFirst')
              const refined = await refineIntimacyFirstInApp({
                draft,
                messages: msgs,
                userName: (sI.userMemory as { userName?: string } | undefined)?.userName,
                characterName: sI.character?.name
              })
              if (refined.source === 'llm' && refined.text) {
                commitIntimacyFirstNarrative(refined.text)
              }
            } catch {
              /* non-blocking */
            }
          })()
        }
      })
      .catch(() => null)
  }

  console.warn('[kawaii-memory] finalize enter', {
    conv: convId.slice(0, 8),
    orchLen: String(args.orchestratorContent || '').length,
    userLen: String(userText || '').length,
    finishReason: args.finishReason || null,
    limited: Boolean(args.limited)
  })
  let rawText = String(args.orchestratorContent || '').trim()
  let finalText = ''
  let memorySource = ''
  let memoryChanged = false
  let limited = Boolean(args.limited)

  try {
    const st = useChatStore.getState()
    const msg = st.conversations
      .find((c) => c.id === convId)
      ?.messages.find((m) => m.id === assistantId)
    if (!rawText) rawText = msg?.content || ''
    const displaySrc =
      rawText.length >= (msg?.content || '').length ? rawText : msg?.content || rawText

    if (displaySrc) {
      let previousAssistant = ''
      const recentAssistants: string[] = []
      try {
        const conv = st.conversations.find((c) => c.id === convId)
        const msgs = conv?.messages || []
        for (let i = msgs.length - 1; i >= 0; i--) {
          const m = msgs[i]
          if (m.id === assistantId) continue
          if (m.role === 'assistant' && m.content && !m.isStreaming) {
            // skip pure harness bubbles for opener stats
            const model = String(m.meta?.model || '')
            if (model === 'harness-host' || /harness/i.test(model)) continue
            recentAssistants.push(String(m.content))
            if (!previousAssistant) previousAssistant = String(m.content)
            if (recentAssistants.length >= 4) break
          }
        }
      } catch {
        /* */
      }
      const stSettings = useSettingsStore.getState().settings
      const userName =
        (stSettings.userMemory as { preferredName?: string; name?: string } | undefined)
          ?.preferredName ||
        (stSettings.userMemory as { name?: string } | undefined)?.name ||
        undefined
      const assistantGender = inferAssistantGender({
        explicit: (stSettings.character as { gender?: string } | undefined)?.gender,
        relationshipRole: stSettings.character?.relationshipRole,
        name: stSettings.character?.name,
        personality: stSettings.character?.personality
      })
      const fin = finalizeAssistantReply(displaySrc, {
        characterName: stSettings.character?.name,
        userName,
        finishReason: args.finishReason,
        previousAssistant,
        recentAssistants,
        assistantGender
      })
      finalText = fin.display
      memorySource = fin.memorySource || fin.raw
      limited = limited || Boolean(fin.limited)
      if (finalText) {
        const prevMeta = (msg?.meta || {}) as Record<string, unknown>
        const existing = String(msg?.content || '').trim()
        // Modular guard — no ad-hoc length checks in this file
        try {
          const { protectContinuedContent } =
            require('@core/chat/stitch-continuation') as typeof import('@core/chat/stitch-continuation')
          finalText = protectContinuedContent(
            existing,
            finalText,
            Boolean(prevMeta.continuing)
          )
        } catch {
          /* keep finalText */
        }
        let offerMeta: Record<string, unknown> = {}
        try {
          let offer = peekPendingCharacterPhotoOffer(convId)
          // Recover from last user image if pending was lost (regenerate / remount)
          if (!offer?.dataUrl && !offer?.filePath) {
            try {
              const msgs = st.conversations.find((c) => c.id === convId)?.messages || []
              for (let i = msgs.length - 1; i >= 0; i--) {
                const m = msgs[i]
                if (m.role !== 'user') continue
                const atts = (m.attachments || []) as Array<{
                  dataUrl?: string
                  filePath?: string
                  mimeType?: string
                  name?: string
                }>
                const img = atts.find(
                  (a) =>
                    a.mimeType?.startsWith('image/') &&
                    (a.dataUrl?.startsWith('data:image/') || a.filePath)
                )
                if (img) {
                  offer = {
                    convId,
                    dataUrl: img.dataUrl?.startsWith('data:image/') ? img.dataUrl : undefined,
                    filePath: img.filePath,
                    title: img.name || 'Foto compartida',
                    createdAt: Date.now()
                  }
                  break
                }
                break
              }
            } catch {
              /* */
            }
          }
          if ((offer?.dataUrl || offer?.filePath) && !prevMeta.wardrobeResolved) {
            const charName =
              useSettingsStore.getState().settings.character?.name || ''
            const third = detectThirdPartyPhotoIntent(userText || '', charName)
            const reply = String(finalText || rawText || '')
            const llmSkip = /\[\s*WARDROBE\s*:\s*skip\s*\]/i.test(reply)
            const llmOffer = /\[\s*WARDROBE\s*:\s*offer\s*\]/i.test(reply)
            if (third || llmSkip) {
              clearPendingCharacterPhotoOffer(convId)
              offerMeta = {}
            } else if (llmOffer || Boolean(offer)) {
              // Host may have queued; LLM offer confirms. Third-party already excluded.
              offerMeta = wardrobeOfferToMeta(offer)
            }
          }
          // Strip internal wardrobe decision tags from displayed reply
          try {
            finalText = String(finalText || '')
              .replace(/\[\s*WARDROBE\s*:\s*(?:offer|skip)\s*\]/gi, '')
              .replace(/[ \t]+\n/g, '\n')
              .trim()
          } catch {
            /* */
          }
        } catch {
          /* optional */
        }
        st.updateMessage(convId, assistantId, {
          content: finalText,
          isStreaming: false,
          meta: {
            ...prevMeta,
            ...offerMeta,
            ...(args.finishReason ? { finishReason: args.finishReason } : {}),
            ...(limited ? { limited: true } : {})
          }
        })
      }
    }
  } catch (e) {
    console.warn('[postReplyFinalize] display', e)
  }

  const replyCompleteForMemory = isReplyCompleteForMemory(
    memorySource || rawText || finalText,
    { finishReason: args.finishReason, limited }
  )

  if (replyCompleteForMemory) {
    try {
      syncRelationshipFromTurn(userText, finalText || rawText, { conversationId: convId })
    } catch {
      /* ignore */
    }
  }

  // Companion: evolve relationship stage with real conversation turns
  try {
    const s = useSettingsStore.getState().settings
    try {
      const modelHint = String(
        (useChatStore.getState().conversations
          .find((c) => c.id === convId)
          ?.messages.find((m) => m.id === assistantId)?.meta as { model?: string } | undefined)
          ?.model || ''
      )
      maybeNotifyModelRefusal(finalText || rawText, { modelId: modelHint })
    } catch {
      /* tip */
    }
    if (replyCompleteForMemory) {
      const nextRel = bumpTurns(s.relationshipState, 1)
      if (
        nextRel.turnsTogether !== s.relationshipState?.turnsTogether ||
        nextRel.stage !== s.relationshipState?.stage
      ) {
        useSettingsStore.getState().update({ relationshipState: nextRel })
      }
    }
  } catch {
    /* ignore */
  }

  // One stable source and one collection attempt per completed assistant bubble.
  try {
    const storeTxt =
      useChatStore
        .getState()
        .conversations.find((c) => c.id === convId)
        ?.messages.find((m) => m.id === assistantId)?.content || ''

    const source = memorySource || rawText || storeTxt || finalText
    if (source.length >= 8 && replyCompleteForMemory) {
      const turnReceipt = createAssistantMemoryTurnReceipt(convId, assistantId)
      const result = runAssistantMemoryCollector(source, {
        userText,
        conversationId: convId,
        assistantMessageId: assistantId,
        turnReceipt: turnReceipt || undefined
      })
      memoryChanged = Boolean(result?.changed && result.persisted)
      console.warn('[postReplyFinalize] memory collection', {
        changed: Boolean(result?.changed),
        persisted: Boolean(result?.persisted),
        reason: result?.reason
      })
    }
  } catch (e) {
    console.warn('[postReplyFinalize] memory', e)
  }

  if (replyCompleteForMemory) {
    const reviewContext = findUserMemoryReviewContext(
      conversationMessages,
      assistantId,
      userText
    )
    void scheduleUserMemoryLlmReview({
      convId,
      assistantId,
      userText,
      ...reviewContext
    })
  }

  // B2b — mood with timestamps (user + assistant)
  try {
    const now = Date.now()
    const s = useSettingsStore.getState()
    const uMood = args.continuation ? null : extractUserMood(userText, now)
    const aMood = replyCompleteForMemory
      ? extractAssistantMood(memorySource || finalText || rawText, now)
      : null
    const patch: Record<string, unknown> = {}
    if (uMood) {
      patch.userMood = mergeMoodEntry(
        (s.settings as { userMood?: import('@core/conversation/mood-memory').MoodEntry[] }).userMood,
        uMood
      )
    }
    if (aMood) {
      patch.assistantMood = mergeMoodEntry(
        (s.settings as { assistantMood?: import('@core/conversation/mood-memory').MoodEntry[] }).assistantMood,
        aMood,
        6
      )
    }
    if (Object.keys(patch).length) {
      s.update(patch as never)
      console.warn('[kawaii-memory] mood', {
        user: Boolean(uMood),
        assistant: Boolean(aMood)
      })
    }
  } catch (e) {
    console.warn('[kawaii-memory] mood collect failed', e)
  }

  
  // E3 — live episode when user names book characters or asks to remember
  try {
    const ut = String(userText || '').trim()
    if (!args.continuation && ut.length >= 12) {
      const bookPerson = ut.match(
        /\b([A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ]{2,24})\b[^.\n]{0,80}\b(?:libro|personaje|novela|escribo)\b/i
      ) || ut.match(
        /\b(?:libro|personaje|novela)[^.\n]{0,40}\b([A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ]{2,24})\b/i
      )
      const name = bookPerson?.[1]
      if (name && !/^(Niamh|Nahum|Ella|El)$/i.test(name)) {
        const { appendEpisode, dayFromMs, approxTimeFromMs } = require('@core/conversation/memory-episodes') as typeof import('@core/conversation/memory-episodes')
        const now = Date.now()
        const prev = (useSettingsStore.getState().settings as { memoryEpisodes?: import('@core/conversation/memory-episodes').EpisodeStore }).memoryEpisodes
        const next = appendEpisode(prev, {
          summary: `Hablamos de ${name} en el contexto del libro / escritura del usuario.`,
          tags: ['libro', 'persona', 'live'],
          people: [name],
          at: now,
          day: dayFromMs(now),
          approxTime: approxTimeFromMs(now),
          conversationId: convId,
          sourceRef: {
            kind: 'conversation',
            conversationId: convId,
            messageId: assistantId
          },
          source: 'live'
        })
        if (next !== prev) {
          useSettingsStore.getState().update({ memoryEpisodes: next } as never)
        }
      }
    }
  } catch {
    /* episodes optional */
  }

return { finalText, rawText, memoryChanged, limited }
}
