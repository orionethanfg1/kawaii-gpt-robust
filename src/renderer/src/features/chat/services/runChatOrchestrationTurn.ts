/**
 * P1 residual — chat LLM turn (history, stream, onDone, errors).
 * Extracted from useChat.sendMessage so the hook only sequences phases.
 */
import type { MutableRefObject } from 'react'
import { useChatStore } from '@shared/lib/stores/chatStore'
import { useSettingsStore } from '@shared/lib/stores/settingsStore'
import { sendChatMessage, type RouteInfo } from './chatOrchestrator'
import { AppError, friendlyProviderMessage } from '@core/errors'
import { isDocReadingComplete } from '@core/chat/document-reading-state'
import {
  stripThinkingLeak,
  looksLikeStructuredReasoningDump
} from '@core/chat/strip-thinking'
import {
  detectStreamDegeneration,
  isUnusableAssistantVisible
} from '@core/chat/stream-degeneration'
import {
  getDocReadingStatesForConv,
  upsertDocReadingStates,
  cancelPendingDocAutoContinue,
  scheduleDocAutoContinue
} from './documentReadingStore'
import { markDocReadingActive, setChatBusy } from './chatBusy'
import {
  learnFromError,
  markRemedyWorked,
  softTipFromLearning
} from '@core/diagnostics/mini-brain'
import { useRecoveryStore } from '@shared/lib/stores/recoveryStore'
import { useDownloadStore } from '@features/models/downloadStore'
import { runSelfDiagnosis } from '@core/diagnostics/self-heal'
import { runNetworkProbe, networkHintForError } from '@core/diagnostics/network-probe'
import type { ChatMessage } from '@core/providers'
import type { LivePhase, LiveStatus } from '../components/RouteLiveIndicator'
import { labelForPhase } from '../components/RouteLiveIndicator'
import { buildAppAgentSystemBlock } from './appAgent'
import { scheduleTurnAgentAfterReply } from './turn-agent-tools'
import { finalizeCompletedAssistantReply } from './postReplyFinalize'
import { stripHarnessMarkup } from '@core/agent'
import { mergeStreamToken, stripWhileStreaming } from './chatPostProcess'
import {
  decideContinueWriting,
  
  extractContinueFragment,
  buildContinuedContent
} from '@core/chat/stitch-continuation'
import {
  detectAppContinueKind,
  buildAppContinueTurnTexts,
  splitVisibleAndThinking,
  sanitizeMessagesForWriteContinue
} from './turn-stream-helpers'
import { globalCircuitBreaker } from '@core/resilience'
import { ensureVisualDescriptionFromAvatar } from '@features/settings/ensureVisualDescription'
import { setBackgroundSummaryBusy } from './backgroundSummary'
import { setIdleReviewStreamBusy } from './idleReviewRuntime'
import { useActivityStore } from '@shared/lib/stores/activityStore'
import { looksLikeIdentityReject } from '@core/generative/image-revision'
import { notifyChatReply } from './chatNotify'
import { annotateEmojisForModel, buildTimeAwarenessBlock } from '@core/conversation/initiative'

export type ChatOrchestrationTurnCtx = {
  convId: string
  assistantId: string
  /** When set (e.g. Continuar escribiendo), stream tokens are painted as prefix + new text */
  streamPrefix?: string
  /** Visible user turn paired with the assistant bubble, excluding internal APP instructions. */
  memoryUserText?: string
  trimmed: string
  hasAtt: boolean
  attachments?: import('@core/conversation').Attachment[]
  hasMediaJob: boolean
  imageContextForText?: string | null
  settings: ReturnType<typeof useSettingsStore.getState>['settings']
  abortRef: MutableRefObject<AbortController | null>
  triedRef: MutableRefObject<string[]>
  armLoading: (watchdogMs?: number) => void
  clearLoading: () => void
  setError: (v: string | null | ((prev: string | null) => string | null)) => void
  setLiveStatus: (v: LiveStatus | null | ((prev: LiveStatus | null) => LiveStatus | null)) => void
  setLastRoute: (info: RouteInfo | null) => void
  setPhase: (phase: LivePhase, route?: RouteInfo | null) => void
  getActive: () => ReturnType<typeof useChatStore.getState>['conversations'][number] | undefined
  updateMessage: (convId: string, msgId: string, patch: Record<string, unknown>) => void
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  addMessage: (convId: string, msg: any) => string
  deleteMessage: (convId: string, msgId: string) => void
  setRollingSummary: (
    convId: string,
    summary: string,
    coveredCount: number,
    source: 'model' | 'heuristic'
  ) => void
  /**
   * R2 — already used one auto-retry after stream degeneration.
   * Prevents infinite regenerate loops.
   */
  degenerateRetry?: boolean
}

/** Per-turn stream paint batching (module scope — this is not a React hook). */
const streamAccRef: { current: Record<string, string> } = { current: {} }
const streamCheckAtRef: { current: Record<string, number> } = { current: {} }
const streamCheckLenRef: { current: Record<string, number> } = { current: {} }
const streamPaintTimerRef: {
  current: Record<string, ReturnType<typeof setTimeout> | undefined>
} = { current: {} }

export async function runChatOrchestrationTurn(ctx: ChatOrchestrationTurnCtx): Promise<void> {
  const {
    convId,
    assistantId,
    streamPrefix = '',
    memoryUserText,
    trimmed,
    hasAtt,
    attachments,
    hasMediaJob,
    imageContextForText,
    settings,
    degenerateRetry = false,
    abortRef,
    triedRef,
    armLoading,
    clearLoading,
    setError,
    setLiveStatus,
    setLastRoute,
    setPhase,
    getActive,
    updateMessage,
    addMessage,
    deleteMessage,
    setRollingSummary
  } = ctx
  /** R1/R2 — must be function-scoped so catch can see abort-from-degeneration */
  let hitDegenerate = false
  let degenerateReason = ''
  // Reset paint state for this assistant bubble
  {
    const k = `${convId}:${assistantId}`
    streamAccRef.current[k] = ''
    streamCheckAtRef.current[k] = 0
    streamCheckLenRef.current[k] = 0
    if (streamPaintTimerRef.current[k]) {
      clearTimeout(streamPaintTimerRef.current[k])
      streamPaintTimerRef.current[k] = undefined
    }
  }

  try {
    globalCircuitBreaker.recordSuccess('local-openai')
    globalCircuitBreaker.recordSuccess('ollama')
  } catch {
    /* */
  }
    // Docs + local 14B/27B need long wall time; idle re-armed on each token
    let docHeavy = false
    try {
      docHeavy = Boolean(
        attachments?.some((a) => a.textContent && String(a.textContent).trim().length > 800)
      )
      if (!docHeavy) {
        const { getDocReadingStatesForConv } = await import('./documentReadingStore')
        docHeavy = getDocReadingStatesForConv(convId).length > 0
      }
      if (!docHeavy && /\b(lee|lectura|libro|cap[ií]tulo|documento|pdf|sigue)\b/i.test(trimmed)) {
        docHeavy = true
      }
    } catch {
      /* */
    }
    // Disarm + cancel pending auto-doc timer on pure chat / write-continue.
    // Stale setTimeout was injecting «continuar lectura» mid-conversation.
    try {
      const isExplicitDoc =
        /\[APP\].*lectura|continuar la lectura|sigue\s+leyendo|contin[uú]a\s+leyendo|Continuaci[oó]n autom[aá]tica de lectura/i.test(
          String(trimmed || '')
        ) ||
        Boolean(
          attachments?.some(
            (a) => a.textContent || /\.(pdf|docx?|txt|md)$/i.test(a.name || '')
          )
        )
      const isWriteContinue =
        Boolean(streamPrefix && String(streamPrefix).trim()) ||
        /Continúa pegado al último carácter|continuar la respuesta porque se cortó|Final ya escrito/i.test(
          String(trimmed || '')
        )
      if (!isExplicitDoc || isWriteContinue) {
        cancelPendingDocAutoContinue(isWriteContinue ? 'write-continue' : 'pure-chat')
      }
    } catch {
      /* */
    }

    armLoading(docHeavy ? 1_200_000 : 1_200_000) // Gemma 26B RP: never unlock@5min mid-stream
    setBackgroundSummaryBusy(true)
    try {
      setIdleReviewStreamBusy(true)
    } catch {
      /* */
    }
    setError(null)
    triedRef.current = []
    setPhase('generating', null) // avoid long 'Preparando' before route resolves
    useRecoveryStore.getState().touch({
      dirty: true,
      activeConversationId: convId,
      pendingAssistantId: assistantId,
      pendingUserPreview: trimmed.slice(0, 120),
      draftText: undefined
    })

    // D0/D1 — DecisionPacket (pure signals; orchestrator stays thin)
    let decisionPacket: import('@core/agent/decision-packet').DecisionPacket | null = null
    try {
      const { buildDecisionPacket, formatDecisionLog } = await import('@core/agent/decision-packet')
      let hasOpenDocReading = false
      let hasDocReadingState = false
      let forceDocContinue = false
      try {
        const { getDocReadingStatesForConv } = await import('./documentReadingStore')
        const { isDocReadingComplete } = await import('@core/chat/document-reading-state')
        const states = getDocReadingStatesForConv(convId)
        // Only "open for advance" if not UI-suspended (user moved to pure chat)
        hasOpenDocReading = states.some(
          (s) => !isDocReadingComplete(s) && !(s as { uiSuspended?: boolean }).uiSuspended
        )
        hasDocReadingState = states.length > 0
      } catch {
        hasOpenDocReading = docHeavy
        hasDocReadingState = false
      }
      const _act = getActive()
      const lastUserMeta = (_act?.messages || [])
        .filter((m) => m.role === 'user')
        .slice(-1)[0] as { meta?: { kind?: string } } | undefined
      const mk = lastUserMeta?.meta?.kind
      // Bare «sigue/continúa» only advances the book when reading UI is active — not mid-scene chat
      const bareContinue = /^(sigue|contin[uú]a)(\s+por\s+fa(vor)?)?\.?$/i.test(trimmed.trim())
      forceDocContinue =
        mk === 'app-doc-continue' ||
        /\[APP\].*lectura del documento/i.test(trimmed) ||
        (hasOpenDocReading && bareContinue)
      const hasImageAttachment = Boolean(
        hasAtt && attachments?.some((a) => a.mimeType?.startsWith('image/'))
      )
      const hasFileAttachment = Boolean(
        hasAtt &&
          attachments?.some(
            (a) => a.textContent || a.filePath || (a.mimeType && !a.mimeType.startsWith('image/'))
          )
      )
      decisionPacket = buildDecisionPacket({
        userText: trimmed,
        forceDocContinue,
        hasOpenDocReading,
        hasDocReadingState,
        hasImageAttachment,
        hasFileAttachment,
        adultOptIn: Boolean((settings as { adultContentOptIn?: boolean }).adultContentOptIn),
        relationshipStage: String(
          (settings as { relationshipStage?: string }).relationshipStage || ''
        ),
        relationshipRole: String(
          (settings as { character?: { relationshipRole?: string } }).character?.relationshipRole ||
            (settings as { relationshipRole?: string }).relationshipRole ||
            ''
        ),
        isAppInstruction:
          mk === 'app-doc-continue' ||
          mk === 'app-continue' ||
          mk === 'app-agent' ||
          /^\[APP\]/i.test(trimmed.trim())
      })
      try {
        console.info(formatDecisionLog(decisionPacket))
      } catch {
        /* */
      }
    } catch (e) {
      try {
        console.warn('[decision] packet skipped', e)
      } catch {
        /* */
      }
    }

    // Pure chat / write-continue: suspend «Continuar lectura» so bare «sigue» and model habit
    // do not advance the book while the user is talking about the relationship.
    try {
      const lastKind = String(
        ((getActive()?.messages || []).filter((m) => m.role === 'user').slice(-1)[0] as
          | { meta?: { kind?: string } }
          | undefined)?.meta?.kind || ''
      )
      const isDocish =
        lastKind === 'app-doc-continue' ||
        /\[APP\].*lectura/i.test(trimmed) ||
        /\b(cap[ií]tulo|leer|lectura|siguiente tramo|continuar la lectura)\b/i.test(trimmed)
      const isWriteCont =
        Boolean(streamPrefix && String(streamPrefix).trim()) || lastKind === 'app-continue'
      if (!isDocish || isWriteCont) {
        const { suspendDocReadingUi } = await import('./documentReadingStore')
        suspendDocReadingUi(convId)
      }
    } catch {
      /* */
    }

    const controller = new AbortController()
    abortRef.current = controller
    // hitDegenerate / degenerateReason declared at function scope (R1/R2)

    const conv = getActive()
    // Exclude the bubble being streamed (may be empty OR a continue-in-place prior).
    // .slice(0, -1) drops the current user turn — it is sent as userContent instead.
    const history: ChatMessage[] = (conv?.messages ?? [])
      .filter((m) => m.id !== assistantId && m.content)
      .slice(0, -1)
      .map((m) => {
        const meta = (m.meta || {}) as { kind?: string }
        const raw = String(m.content || '')
        const isApp =
          m.role === 'user' &&
          (meta.kind === 'app-doc-continue' ||
            meta.kind === 'app-continue' ||
            meta.kind === 'app-agent' ||
            /^\[APP\]/i.test(raw.trim()))
        if (isApp) {
          const cleaned = raw.replace(/^\[APP\]\s*/i, '').trim()
          return {
            role: 'system' as const,
            content:
              '[INSTRUCCIÓN DE LA APP — no es un mensaje del usuario; no lo cites como si él lo hubiera escrito]\n' +
              cleaned
          }
        }
        return {
          role: m.role as 'user' | 'assistant' | 'system',
          content: raw
        }
      })
    // Continuar escribiendo: re-inject the frozen prior reply so the model sees it
    // (assistantId was filtered out because that same bubble is the stream target).
    if (streamPrefix && String(streamPrefix).trim()) {
      history.push({
        role: 'assistant',
        content: String(streamPrefix).trim()
      })
    }

    // Write-continue must not re-enter progressive document reading via stacked APP systems
    try {
      const lastU = (conv?.messages || [])
        .filter((m) => m.role === 'user')
        .slice(-1)[0] as { meta?: { kind?: string }; content?: string } | undefined
      const contKind = detectAppContinueKind(
        lastU?.meta?.kind,
        String(lastU?.content || trimmed || '')
      )
      const isWriteContinue =
        Boolean(streamPrefix && String(streamPrefix).trim()) || contKind === 'app-continue'
      if (isWriteContinue && contKind !== 'app-doc-continue') {
        const cleaned = sanitizeMessagesForWriteContinue(history)
        history.length = 0
        history.push(...cleaned)
      }
    } catch {
      /* sanitize optional */
    }

    let apiKey = ''
    let providerKeys: Record<string, string> = {}
    try {
      providerKeys = (await window.kawaii?.getAllProviderKeys?.()) ?? {}
      apiKey =
        providerKeys.openrouter ||
        providerKeys.main ||
        (await window.kawaii?.getCloudApiKey?.()) ||
        ''
    } catch {
      try {
        apiKey = (await window.kawaii?.getCloudApiKey?.()) ?? ''
      } catch {
        // ignore
      }
    }

    const routeSnapshot = { current: null as RouteInfo | null }

    try {
      const convState = getActive()
      let extraSystem = ''
      try {
        const { buildTurnSystemLayers } = await import('./turn-system-layers')
        extraSystem = await buildTurnSystemLayers({
          trimmed,
          hasMediaJob,
          imageContextForText,
          decisionPacket,
          conversationId: convState?.id ?? null,
          buildAppAgentSystemBlock
        })
      } catch {
        /* layers optional */
      }
      // Never block the reply on vision re-scan (was adding 30–90s). Background only.
      try {
        void ensureVisualDescriptionFromAvatar({ force: false })
      } catch {
        /* ignore */
      }


        // Unsupported media (audio/video/unknown) — honest system note, no crash
    try {
      if (hasAtt && attachments?.length) {
        const { partitionAttachments, buildUnsupportedMediaSystemHint } = await import(
          '@core/chat/attachment-guard'
        )
        const parts = partitionAttachments(attachments)
        const hint = buildUnsupportedMediaSystemHint({
          audio: parts.audio.length,
          video: parts.video.length,
          unknown: parts.unknown.length,
          imagesWithoutPixels: attachments.filter(
            (a) =>
              (String(a.mimeType || '').startsWith('image/') ||
                /\.(png|jpe?g|webp|gif)$/i.test(String(a.name || ''))) &&
              !a.dataUrl
          ).length
        })
        if (hint) {
          extraSystem = (extraSystem ? extraSystem + '\n\n' : '') + hint
        }
      }
    } catch {
      /* */
    }

    // Vision: analyze user-uploaded images (optional text + avatar identity compare)
    if (hasAtt && attachments?.some((a) => a.mimeType?.startsWith('image/') && a.dataUrl)) {
      try {
        const { buildVisionSystemHint } = await import('@core/chat/vision-attach')
        const imgs = attachments.filter((a) => a.dataUrl && a.mimeType?.startsWith('image/'))
        const char = useSettingsStore.getState().settings.character
        const gal = (char?.visualGallery || []) as Array<{
          label?: string
          scene?: string
          dataUrl?: string
        }>
        const primaryUrl = (char as { visualImageUrl?: string })?.visualImageUrl
        const galleryRefs = [
          ...(primaryUrl
            ? [{ label: 'Principal (chat)', scene: 'avatar principal', primary: true as const }]
            : []),
          ...gal.map((g) => ({
            label: g.label,
            scene: g.scene,
            primary: false as const
          }))
        ]
        const hint = buildVisionSystemHint({
          trimmed,
          imageCount: imgs.length,
          characterName: char?.name,
          visualDescription: char?.visualDescription,
          hasAvatar: Boolean(primaryUrl || gal.length),
          galleryRefs
        })
        extraSystem = (extraSystem ? extraSystem + '\n\n' : '') + hint
      } catch {
        extraSystem =
          (extraSystem ? extraSystem + '\n\n' : '') +
          '[VISION] Imagen adjuntada; descríbela con lo que puedas o pide más detalle si no tienes visión activa.'
      }
      // C0–C5: classify + gift / character photo / any relevant attach → see + offer
      try {
        const {
          classifyWardrobeHeuristic,
          detectWardrobeGiftIntent,
          detectCharacterPhotoIntent,
          shouldOfferWardrobeForAttachment,
          buildWardrobeClassifyAndOfferNudge,
          validateWardrobeUpload,
          WARDROBE_UPLOAD
        } = await import('@core/image/wardrobe-classify')
        const imgs = attachments!.filter(
          (a) =>
            a.mimeType?.startsWith('image/') &&
            (Boolean(a.dataUrl?.startsWith('data:image/')) || Boolean((a as { filePath?: string }).filePath))
        )
        const limited = imgs.slice(0, WARDROBE_UPLOAD.maxImagesPerMessage)
        const gift = detectWardrobeGiftIntent(trimmed)
        const charPhoto = detectCharacterPhotoIntent(trimmed)
        type OfferedImg = {
          dataUrl?: string
          filePath?: string
          name?: string
          classification: {
            kind?: string
            tags?: string[]
            confidence?: number
            safeForPrimary?: boolean
            safeForWardrobe?: boolean
            role?: string
          }
        }
        const offeredAll: OfferedImg[] = []
        for (const a of limited) {
          const v = validateWardrobeUpload({
            mimeType: a.mimeType,
            byteLength: a.dataUrl ? Math.floor((a.dataUrl.length * 3) / 4) : undefined,
            fileName: a.name
          })
          if (!v.ok) {
            extraSystem =
              (extraSystem ? extraSystem + '\n\n' : '') +
              `[GUARDARROPA] Adjunto «${a.name || 'imagen'}»: ${v.reason}`
            continue
          }
          const cls = classifyWardrobeHeuristic({
            userText: trimmed,
            fileName: a.name
          })
          try {
            ;(a as { wardrobeClass?: unknown }).wardrobeClass = cls
          } catch {
            /* */
          }
          const offer = shouldOfferWardrobeForAttachment({
            classification: cls,
            characterPhotoScore: charPhoto.score,
            giftScore: gift.score,
            userText: trimmed,
            hasImage: true,
            characterName: useSettingsStore.getState().settings.character?.name
          })
          if (offer && (a.dataUrl?.startsWith('data:image/') || (a as { filePath?: string }).filePath)) {
            let dataUrl = a.dataUrl?.startsWith('data:image/') ? a.dataUrl : undefined
            const fp = String((a as { filePath?: string }).filePath || '').trim() || undefined
            if (!dataUrl && fp) {
              try {
                const res = await window.kawaii?.filesToDataUrl?.(fp)
                if (res?.ok && res.dataUrl?.startsWith('data:image/')) {
                  dataUrl = res.dataUrl
                }
              } catch {
                /* */
              }
            }
            offeredAll.push({
              dataUrl,
              filePath: fp,
              name: a.name,
              classification: {
                kind: cls.kind,
                tags: cls.tags,
                confidence: cls.confidence,
                safeForPrimary: cls.safeForPrimary,
                safeForWardrobe: cls.safeForWardrobe,
                role:
                  cls.kind === 'portrait_identity'
                    ? 'face'
                    : cls.kind === 'full_look'
                      ? 'outfit'
                      : cls.kind === 'scene'
                        ? 'scene'
                        : cls.kind === 'accessory'
                          ? 'accessory'
                          : 'outfit'
              }
            })
            const char = useSettingsStore.getState().settings.character
            const mode = charPhoto.isCharacterPhoto
              ? 'character_photo'
              : gift.isGift
                ? 'gift'
                : 'general'
            if (offeredAll.length === 1) {
              extraSystem =
                (extraSystem ? extraSystem + '\n\n' : '') +
                buildWardrobeClassifyAndOfferNudge({
                  classification: cls,
                  characterName: char?.name,
                  userHint: trimmed,
                  mode
                })
            }
          } else if (cls.kind !== 'unknown') {
            extraSystem =
              (extraSystem ? extraSystem + '\n\n' : '') +
              `[GUARDARROPA] Imagen clasificada como «${cls.kind}» (conf. ${cls.confidence.toFixed(2)}; tags: ${(cls.tags || []).slice(0, 6).join(', ') || '—'}). ` +
              (cls.safeForPrimary
                ? 'Puede ser look/foto de chat si el usuario lo pide.'
                : 'No usar como foto principal sin confirmación.')
          }
        }
        if (offeredAll.length > 1) {
          extraSystem =
            (extraSystem ? extraSystem + '\n\n' : '') +
            `[GUARDARROPA] ${offeredAll.length} fotos en este mensaje: se guardan todas en el guardarropa (sin cambiar la principal salvo que el usuario lo pida).`
        }
        try {
          const facts =
            (useSettingsStore.getState().settings.userMemory as { facts?: string[] } | undefined)
              ?.facts || []
          const wishLine = [...facts].reverse().find((f) =>
            String(f).startsWith('WARDROBE_WISH:')
          )
          if (wishLine && offeredAll.length) {
            const wish = String(wishLine).replace(/^WARDROBE_WISH:\s*/i, '').slice(0, 160)
            extraSystem =
              (extraSystem ? extraSystem + '\n\n' : '') +
              '[DESEO CUMPLIDO — guardarropa] Antes pediste algo así: «' +
              wish +
              '». El usuario acaba de enviarte ' +
              (offeredAll.length > 1 ? offeredAll.length + ' fotos' : 'una foto') +
              '. Si encaja con ese deseo, ' +
              'reconocelo con cariño (agradeció que te escuchó / te complació). ' +
              'Si no encaja del todo, dilo con suavidad y sigue ofreciendo guardarla si te gusta.'
          }
        } catch {
          /* */
        }

        // Never auto-save into wardrobe. Only queue a pending offer for UI chips
        // when host heuristics say it could be the character (or gift). LLM may
        // confirm with [WARDROBE:offer] / reject with [WARDROBE:skip].
        if (offeredAll.length) {
          const primaryOffer =
            offeredAll.find(
              (o) =>
                o.classification.safeForPrimary !== false && o.classification.role === 'face'
            ) ||
            offeredAll.find((o) => o.classification.safeForPrimary !== false) ||
            offeredAll[0]
          try {
            const { setPendingCharacterPhotoOffer } = await import(
              '@core/image/character-photo-offer'
            )
            setPendingCharacterPhotoOffer({
              convId,
              dataUrl: primaryOffer.dataUrl || undefined,
              filePath: primaryOffer.filePath || undefined,
              title: primaryOffer.classification.kind
                ? `Look · ${primaryOffer.classification.kind}`
                : offeredAll.length > 1
                  ? `${offeredAll.length} fotos`
                  : 'Foto compartida',
              classification: primaryOffer.classification || undefined
            })
          } catch {
            /* */
          }
        }
      } catch {
        /* classify optional */
      }
    }

        // Chat history gap → soft tip for companion (self-repair suggestion)
    try {
      const { detectChatHistoryGap } = await import('./chatRecovery')
      const gap = await detectChatHistoryGap()
      if (gap.gap) {
        extraSystem =
          (extraSystem ? extraSystem + '\n\n' : '') +
          '[SISTEMA — integridad de historial] ' +
          gap.summary +
          '. Si el usuario dice que faltan mensajes recientes, sugiere con naturalidad usar el botón «Recuperar chats» de la barra lateral (o Ajustes → autodiagnóstico). No inventes el contenido perdido.'
      }
    } catch {
      /* */
    }

    try {
      const { applyDocumentTurnPath } = await import('./turn-document-path')
      extraSystem = await applyDocumentTurnPath({
        convId,
        trimmed,
        forceDocContinue: Boolean(decisionPacket?.inject.docs),
        attachments,
        settings,
        getMessages: () => getActive()?.messages || [],
        extraSystem
      })
    } catch {
      /* doc path optional */
    }

    // Standing instructions + lectura progresiva (preguntas de capítulo)
    try {
      const live = useSettingsStore.getState().settings
      const stands = live.userMemory?.standingInstructions || []
      if (stands.length) {
        extraSystem =
          (extraSystem ? extraSystem + '\n\n' : '') +
          '[INSTRUCCIONES_FIJAS_DEL_USUARIO] Cumple estas reglas en cada respuesta (no las listes a menos que pregunten):\n- ' +
          stands.slice(0, 8).join('\n- ')
      }
      const { wantsDocumentOrStoryQuery } = await import('@core/chat/document-query-intent')
      const {
        buildRollingReadingBlock,
        essentialsFromDocState,
        findLatestDocText
      } = await import('@core/chat/document-reading-state')
      const { resolveDocEntityGrounding } = await import('@core/chat/document-entity-index')
      const askDocGrounding = wantsDocumentOrStoryQuery(trimmed)
      if (askDocGrounding) {
        const states = getDocReadingStatesForConv(convId)
        const convMsgs = (getActive()?.messages || []) as Array<{
          attachments?: Array<{ name?: string; textContent?: string; mimeType?: string }> | null
        }>
        const latestDoc = findLatestDocText(
          Array.isArray(convMsgs) ? convMsgs : []
        )
        // Also try current-turn attachments
        let fullText = latestDoc?.text || ''
        let fullName = latestDoc?.name || ''
        try {
          const attText = (attachments || [])
            .map((a) => String(a.textContent || '').trim())
            .filter((t) => t.length > 40)
            .sort((a, b) => b.length - a.length)[0]
          if (attText && attText.length > fullText.length) {
            fullText = attText
            fullName = String(
              (attachments || []).find((a) => String(a.textContent || '').trim() === attText)?.name ||
                fullName ||
                'documento'
            )
          }
        } catch {
          /* */
        }

        if (states.length) {
          const updated: typeof states = []
          const blocks: string[] = []
          for (const st of states) {
            const matchText =
              fullText &&
              (!fullName ||
                !st.fileName ||
                String(fullName).toLowerCase().includes(String(st.fileName).toLowerCase().slice(0, 24)) ||
                String(st.fileName).toLowerCase().includes(String(fullName).toLowerCase().slice(0, 24)))
                ? fullText
                : fullText
            const grounded = resolveDocEntityGrounding({
              userText: trimmed,
              index: st.entityIndex,
              fullText: matchText || null,
              fileName: st.fileName
            })
            let nextSt = st
            if (grounded.rebuilt && grounded.index.characters.length) {
              nextSt = {
                ...st,
                entityIndex: grounded.index,
                updatedAt: Date.now()
              }
              updated.push(nextSt)
            }
            const entityFirst = grounded.promptBlock.trim()
            const roll = buildRollingReadingBlock(nextSt).trim()
            const ess = essentialsFromDocState(nextSt, 900).trim()
            // Priority: elenco > rolling > essentials (D2)
            const ordered = [entityFirst, roll, ess].filter(Boolean)
            // Avoid duplicating ELENCO if roll already embeds it
            const deduped: string[] = []
            let sawElenco = false
            for (const part of ordered) {
              if (/ELENCO_DOCUMENTO/.test(part)) {
                if (sawElenco) continue
                sawElenco = true
              }
              deduped.push(part)
            }
            blocks.push(
              deduped.join('\n') ||
                `«${st.fileName}»: tramo ${st.chapterIndex + 1}/${st.chapterCount}`
            )
          }
          if (updated.length) {
            try {
              upsertDocReadingStates(updated)
            } catch {
              /* persist best-effort */
            }
          }
          extraSystem =
            (extraSystem ? extraSystem + '\n\n' : '') +
            '[PROGRESO_LECTURA_GUARDADO] Usa estos datos exactos al responder ' +
            '(prioridad: elenco de personajes; luego resumen de tramos; no inventes):\n' +
            blocks.filter(Boolean).join('\n\n')
        } else if (fullText.trim().length > 40) {
          // No reading state yet, but document text is available — build ephemeral roster
          const grounded = resolveDocEntityGrounding({
            userText: trimmed,
            index: null,
            fullText,
            fileName: fullName || 'documento'
          })
          if (grounded.promptBlock) {
            extraSystem =
              (extraSystem ? extraSystem + '\n\n' : '') +
              '[PROGRESO_LECTURA_GUARDADO]\n' +
              grounded.promptBlock
          }
        }
      }
    } catch {
      /* ignore */
    }

    // User appearance memory for the model
    try {
      const appNotes = useSettingsStore.getState().settings.userMemory?.appearanceNotes
      if (appNotes) {
        extraSystem =
          (extraSystem ? extraSystem + '\n\n' : '') +
          `[APARIENCIA_USUARIO] ${appNotes.slice(0, 400)}`
      }
      const scenes = useSettingsStore.getState().settings.userMemory?.avatarScenes
      if (scenes?.length) {
        extraSystem =
          (extraSystem ? extraSystem + '\n\n' : '') +
          `[ESCENAS_AVATAR] Escenas/vestuario ya usados: ${scenes.slice(-6).join(' · ')}`
      }
    } catch { /* ignore */ }


      // Wall-clock gap (persisted createdAt → works after app restart)
      try {
        const msgs = conv?.messages ?? []
        const last = msgs.length ? msgs[msgs.length - 1] : null
        const lastAt =
          last && typeof (last as { createdAt?: number }).createdAt === 'number'
            ? (last as { createdAt: number }).createdAt
            : typeof (conv as { updatedAt?: number } | undefined)?.updatedAt === 'number'
              ? (conv as { updatedAt: number }).updatedAt
              : 0
        const live = useSettingsStore.getState().settings
        const block = buildTimeAwarenessBlock({
          lastMessageAt: lastAt,
          personality: live.character?.personality,
          style: live.character?.style,
          relationshipRole: live.character?.relationshipRole,
          traits: live.character?.traits,
          tagline: live.character?.tagline,
          characterName: live.character?.name
        })
        if (block) {
          extraSystem = (extraSystem ? extraSystem + '\n\n' : '') + block
        }
      } catch {
        /* ignore */
      }

      try {
        const act = useActivityStore.getState()
        const cName = settings.character?.name
        const block = act.extraSystemBlock(cName)
        if (block) {
          extraSystem = (extraSystem ? extraSystem + '\n\n' : '') + block
          if (act.mode === 'adventure') act.noteAdventureMove(trimmed)
        } else if (/\b(aburr|jugamos|juego|ajedrez|aventura|dungeon|dnd)\b/i.test(trimmed)) {
          extraSystem =
            (extraSystem ? extraSystem + '\n\n' : '') +
            '# Actividades disponibles\n' +
            'Si encaja con tu personalidad, sugiere jugar y usa enlaces markdown:\n' +
            '- [Ajedrez visual](kawaii-activity://chess)\n' +
            '- [Aventura](kawaii-activity://adventure)\n' +
            'Tú acompañas al usuario (comentarios, voz si pide). Reglas flexibles.'
        }
      } catch {
        /* ignore */
      }

      // X4 — route + model (single-resident on doc turns)
      let liveSettings = useSettingsStore.getState().settings
      let routeMeta: {
        task?: string
        reason?: string
        switched?: boolean
        lifecycle?: string
        from?: string
        to?: string
      } = {}
      try {
        const { resolveRouteAndModel } = await import('./turn-route-and-model')
        const resolved = await resolveRouteAndModel({
          convId,
          trimmed,
          attachments,
          preferSticky: Boolean(decisionPacket?.inject.docs),
          setPhase: (phase, info) => {
            if (info) setPhase(phase, info as never)
            else setPhase(phase)
          }
        })
        liveSettings = resolved.liveSettings
        routeMeta = resolved.routeMeta
      } catch {
        /* non-fatal — keep current settings */
      }

      // Current turn: never send [APP]… as if the human typed it (X3 helpers)
      let turnUserText = trimmed
      let turnExtraSystem = ''
      try {
        const lastUser = (getActive()?.messages || []).filter((m) => m.role === 'user').slice(-1)[0]
        const mk = String((lastUser?.meta as { kind?: string } | undefined)?.kind || '')
        const kind = detectAppContinueKind(mk, trimmed)
        if (kind) {
          const texts = buildAppContinueTurnTexts(kind, trimmed)
          turnUserText = texts.turnUserText
          turnExtraSystem = texts.turnExtraSystem
          extraSystem = (extraSystem ? extraSystem + '\n\n' : '') + turnExtraSystem
        }
      } catch {
        /* */
      }

      await sendChatMessage({
        settings: liveSettings,
        skipIntimatePhaseSystem: true,
        apiKey: apiKey || undefined,
        providerKeys,
        userContent: annotateEmojisForModel(turnUserText),
        attachments,
        history,
        previousSummary: convState?.rollingSummary,
        previousSummarySource: convState?.summarySource,
        summaryCoveredCount: convState?.summaryCoveredCount ?? 0,
        signal: controller.signal,
        extraSystem,
        callbacks: {
          onToken: (token) => {
            if (hitDegenerate) return
            try {
              setError(null)
              // Keep watchdog alive while tokens arrive (local models stream slowly)
              armLoading(docHeavy ? 1_200_000 : 1_200_000) // Gemma 26B RP: never unlock@5min mid-stream
            } catch {
              /* ignore */
            }
            // Batch UI paints: LMS often finishes generation while the IPC buffer
            // still drains; updating React on every token makes the bubble lag
            // behind as if the model were still writing.
            const accKey = `${convId}:${assistantId}`
            const prevAcc = (streamAccRef.current[accKey] as string) || ''
            // With streamPrefix (Continuar), accumulator is ONLY the new fragment —
            // never seed from current.content (that is the prior reply).
            const base =
              prevAcc ||
              (streamPrefix
                ? ''
                : useChatStore
                    .getState()
                    .conversations.find((c) => c.id === convId)
                    ?.messages.find((m) => m.id === assistantId)?.content || '')
            const next = mergeStreamToken(base, String(token || ''))
            if (!next || next === base) return
            streamAccRef.current[accKey] = next

            // R1 — abort mid-stream on hard loops. Continuar: only char/ngram on the NEW
            // fragment (plan_leak on a short continue fragment was wiping good continuations).
            try {
              const prefMid = String(streamPrefix || '').trim()
              const now = Date.now()
              const lastCheckAt = streamCheckAtRef.current[accKey] || 0
              const lastCheckLength = streamCheckLenRef.current[accKey] || 0
              const checkDue =
                !lastCheckAt ||
                now - lastCheckAt >= 120 ||
                next.length - lastCheckLength >= 256
              const verdict = checkDue ? detectStreamDegeneration(next) : { ok: true as const }
              if (checkDue) {
                streamCheckAtRef.current[accKey] = now
                streamCheckLenRef.current[accKey] = next.length
              }
              const hardLoop =
                !verdict.ok &&
                (verdict.reason === 'char_loop' || verdict.reason === 'ngram_loop')
              const softLeak = !verdict.ok && verdict.reason === 'plan_leak'
              // Continuar: ignore plan_leak until fragment is substantial
              const shouldAbort = prefMid
                ? hardLoop || (softLeak && next.length > 600)
                : !verdict.ok
              if (shouldAbort) {
                const current = useChatStore
                  .getState()
                  .conversations.find((c) => c.id === convId)
                  ?.messages.find((m) => m.id === assistantId)
                hitDegenerate = true
                degenerateReason = verdict.ok ? 'unknown' : verdict.reason
                try {
                  console.warn('[stream-degeneration] abort', verdict)
                } catch {
                  /* */
                }
                try {
                  controller.abort()
                } catch {
                  /* */
                }
                const pref = prefMid
                updateMessage(convId!, assistantId, {
                  content: pref || '',
                  isStreaming: true,
                  meta: {
                    ...((current?.meta || {}) as object),
                    degenerate: true,
                    degenerateReason: verdict.ok ? 'unknown' : verdict.reason
                  }
                })
                return
              }
            } catch {
              /* detector must not break stream */
            }

            // Cap stream-driven React work near 30 paints/sec; text remains responsive.
            const flush = () => {
              streamPaintTimerRef.current[accKey] = undefined
              const text = streamAccRef.current[accKey]
              if (text == null) return
              {
                const body = stripWhileStreaming(text, { skipDegenerationCheck: true })
                const pref = String(streamPrefix || '')
                let painted = body
                if (pref) {
                  const b = String(body || '').trim()
                  painted = b ? buildContinuedContent(pref, b) : pref
                }
                updateMessage(convId!, assistantId, {
                  content: painted,
                  isStreaming: true
                })
              }
            }
            if (!streamPaintTimerRef.current[accKey]) {
              streamPaintTimerRef.current[accKey] = setTimeout(flush, 32)
            }
          },
          onThinking: (chunk) => {
            const accThink = `${convId}:${assistantId}:think`
            const prev = (streamAccRef.current[accThink] as string) || ''
            streamAccRef.current[accThink] = prev + String(chunk || '')
            if (streamPaintTimerRef.current[accThink]) return
            streamPaintTimerRef.current[accThink] = setTimeout(() => {
              streamPaintTimerRef.current[accThink] = undefined
              const thinkText = streamAccRef.current[accThink] || ''
              const current = useChatStore
                .getState()
                .conversations.find((c) => c.id === convId)
                ?.messages.find((m) => m.id === assistantId)
              const prevMeta = (current?.meta || {}) as Record<string, unknown>
              updateMessage(convId!, assistantId, {
                isStreaming: true,
                meta: {
                  ...prevMeta,
                  thinking: thinkText,
                  hasThinking: true
                }
              })
            }, 48)
          },
          onRoute: (info) => {
            const prevRoute = routeSnapshot.current
            const modelSwitched = Boolean(
              prevRoute &&
                (prevRoute.model !== info.model || prevRoute.target !== info.target)
            )
            routeSnapshot.current = info
            setLastRoute(info)
            const modelKey = `${info.model}`
            if (modelKey && !triedRef.current.includes(modelKey)) {
              triedRef.current = [...triedRef.current, modelKey]
            }
            const phase: LivePhase = info.failover ? 'failover' : 'generating'
            setPhase(phase, info)
            // Wipe buffer on failover OR provider/model switch (prevents double text)
            updateMessage(convId!, assistantId, {
              ...((info.failover || modelSwitched) ? { content: '', isStreaming: true } : {}),
              meta: {
                model: info.model,
                route: info.target,
                reason:
                  (routeMeta.task
                    ? `Auto [${routeMeta.task}]` +
                      (routeMeta.from || routeMeta.to
                        ? ` ${routeMeta.from || '?'}→${routeMeta.to || '?'}`
                        : '') +
                      (routeMeta.reason ? `: ${routeMeta.reason}` : '')
                    : routeMeta.reason || '') +
                  (routeMeta.lifecycle ? ` · ${routeMeta.lifecycle}` : '') +
                  (info.reason
                    ? (routeMeta.reason || routeMeta.lifecycle ? ' · ' : '') + info.reason
                    : ''),
                switchedAt: info.at,
                failover: info.failover,
                contextPacked: info.contextPacked,
                summarySource: info.summarySource,
                autoRouteTask: routeMeta.task,
                autoRouteSwitched: routeMeta.switched,
                autoRouteFrom: routeMeta.from,
                autoRouteTo: routeMeta.to,
                lifecycle: routeMeta.lifecycle
              }
            })
          },
          onPhase: (phase) => {
            if (phase === 'searching') setPhase('searching', routeSnapshot.current)
            if (phase === 'summarizing') setPhase('summarizing', routeSnapshot.current)
            if (phase === 'failover') setPhase('failover', routeSnapshot.current)
          },
          onSummary: ({ summary, coveredCount, source }) => {
            setRollingSummary(convId!, summary, coveredCount, source)
          },
          onDone: (meta) => {
            // X7 — initiative timer anchors on stream complete
            try {
              const { markAssistantStreamDone } = require('./turn-initiative-hooks') as typeof import('./turn-initiative-hooks')
              markAssistantStreamDone(convId!)
              try {
                setIdleReviewStreamBusy(false)
              } catch {
                /* */
              }
            } catch {
              /* */
            }
            // B0: always visible — proves onDone ran (DevTools + terminal)
            console.warn('[kawaii-memory] onDone', {
              contentLen: String(meta?.content || '').length,
              model: meta?.model,
              provider: meta?.provider
            })
            // A4: detect echo of previous assistant (broken thinking / stuck model)
            try {
              const msgs =
                useChatStore.getState().conversations.find((c) => c.id === convId)?.messages ||
                []
              const idx = msgs.findIndex((m) => m.id === assistantId)
              let prevAsst = ''
              for (let i = idx - 1; i >= 0; i--) {
                if (msgs[i].role === 'assistant' && String(msgs[i].content || '').trim()) {
                  prevAsst = String(msgs[i].content)
                  break
                }
              }
              const body = String(meta?.content || msgs[idx]?.content || '')
              void import('@core/chat/echo-detect').then(({ isNearEchoOfPrevious }) => {
                if (!isNearEchoOfPrevious(prevAsst, body)) return
                console.warn('[auto-route] echo detected — mark + preferThinkingOff next')
                try {
                  ;(globalThis as { __kawaiiForceThinkingOffUntil?: number }).__kawaiiForceThinkingOffUntil =
                    Date.now() + 5 * 60 * 1000
                } catch {
                  /* */
                }
                const current = useChatStore
                  .getState()
                  .conversations.find((c) => c.id === convId)
                  ?.messages.find((m) => m.id === assistantId)
                const prevMeta = (current?.meta || {}) as Record<string, unknown>
                updateMessage(convId!, assistantId, {
                  meta: {
                    ...prevMeta,
                    echoDetected: true,
                    reason:
                      String(prevMeta.reason || '') +
                      (String(prevMeta.reason || '').includes('eco')
                        ? ''
                        : ' · posible eco del turno anterior — reintenta o cambia modelo')
                  }
                })
              })
            } catch {
              /* */
            }
            // Display finalize + assistant memory (modular)
            try {
              // Flush pending RAF/timer so the last tokens are not lost
              const paintKey = `${convId}:${assistantId}`
              const pending = streamPaintTimerRef.current[paintKey]
              if (pending != null) {
                try {
                  if (typeof cancelAnimationFrame === 'function') {
                    cancelAnimationFrame(pending as unknown as number)
                  }
                } catch {
                  /* */
                }
                try {
                  clearTimeout(pending as ReturnType<typeof setTimeout>)
                } catch {
                  /* */
                }
                streamPaintTimerRef.current[paintKey] = undefined
              }
              const acc = streamAccRef.current[paintKey] || ''
              const metaContent = String(meta?.content || '')
              let uiContent = ''
              try {
                uiContent =
                  useChatStore
                    .getState()
                    .conversations.find((c) => c.id === convId)
                    ?.messages.find((m) => m.id === assistantId)?.content || ''
              } catch {
                uiContent = ''
              }
              // Prefer the longest complete source (never drop LMS tokens already buffered).
              // Continuar: stream acc is ONLY the new fragment — use modular extract.
              const prefEarly = String(streamPrefix || '').trim()
              let best = [metaContent, acc, uiContent].reduce(
                (a, b) => (String(b || '').length > String(a || '').length ? String(b || '') : a),
                ''
              )
              if (prefEarly) {
                const fragOnly = extractContinueFragment(prefEarly, {
                  acc: String(acc || ''),
                  metaContent,
                  visible: uiContent
                })
                if (fragOnly) best = fragOnly
              }
              if (best.length > 0) {
                let visible = ''
                let thinkingExtra = ''
                try {
                  const split = splitVisibleAndThinking(best)
                  visible = split.visible
                  thinkingExtra = split.thinkingExtra
                } catch {
                  try {
                    visible = stripWhileStreaming(best)
                    visible = stripThinkingLeak(visible) || visible
                  } catch {
                    visible = best
                  }
                }
                // Flush thinking RAF so last CoT chunks are in the accumulator
                const thinkKey = `${paintKey}:think`
                const thinkPending = streamPaintTimerRef.current[thinkKey]
                if (thinkPending != null) {
                  try {
                    if (typeof cancelAnimationFrame === 'function') {
                      cancelAnimationFrame(thinkPending as unknown as number)
                    }
                  } catch {
                    /* */
                  }
                  try {
                    clearTimeout(thinkPending as ReturnType<typeof setTimeout>)
                  } catch {
                    /* */
                  }
                  streamPaintTimerRef.current[thinkKey] = undefined
                }
                const streamThink = String(streamAccRef.current[thinkKey] || '').trim()
                const prevMeta = (useChatStore
                  .getState()
                  .conversations.find((c) => c.id === convId)
                  ?.messages.find((m) => m.id === assistantId)?.meta || {}) as Record<string, unknown>
                const prevThink = String(prevMeta.thinking || meta?.thinking || streamThink || '')
                const mergedThink = [prevThink, streamThink, thinkingExtra]
                  .map((x) => String(x || '').trim())
                  .filter(Boolean)
                  .filter((x, i, arr) => arr.indexOf(x) === i)
                  .join('\n\n')
                  .trim()
                  .slice(0, 12000)
                if (!visible.trim() && mergedThink) {
                  visible =
                    /documento|lectura|capítulo|tramo/i.test(mergedThink + String(trimmed || ''))
                      ? 'Sigo con el documento… dame un momento y te cuento el siguiente tramo con calma.'
                      : 'Estoy ordenando la idea… un segundo y te respondo en personaje.'
                }
                // R1 — final-pass degeneration. Continuar: never trash the whole bubble
                // when the fragment alone looks "unusable" — stitch whatever is usable.
                const prefDone = String(streamPrefix || '').trim()
                try {
                  const unusable = isUnusableAssistantVisible(best, visible)
                  if (!unusable.ok) {
                    if (prefDone) {
                      try {
                        console.warn('[stream-degeneration] onDone continue soft', unusable)
                      } catch {
                        /* */
                      }
                      if (best.trim().length > 40) {
                        thinkingExtra = [thinkingExtra, best]
                          .filter(Boolean)
                          .join('\n\n')
                          .slice(0, 12000)
                      }
                      if (!String(visible || '').trim()) {
                        visible = ''
                      }
                    } else {
                      hitDegenerate = true
                      degenerateReason = unusable.reason
                      try {
                        console.warn('[stream-degeneration] onDone unusable', unusable)
                      } catch {
                        /* */
                      }
                      if (best.trim().length > 40) {
                        thinkingExtra = [thinkingExtra, best]
                          .filter(Boolean)
                          .join('\n\n')
                          .slice(0, 12000)
                      }
                      visible = ''
                    }
                  }
                } catch {
                  /* */
                }
                if (hitDegenerate && !prefDone) {
                  updateMessage(convId!, assistantId, {
                    content: '',
                    isStreaming: false,
                    meta: {
                      ...prevMeta,
                      degenerate: true,
                      degenerateReason: degenerateReason || 'unknown',
                      hasThinking: Boolean(mergedThink || thinkingExtra),
                      thinking: (mergedThink || thinkingExtra || '').slice(0, 12000)
                    }
                  })
                  return
                }
                {
                  const pref = prefDone
                  let finalContent = String(visible || '').trim()
                  if (pref) {
                    const frag = extractContinueFragment(pref, {
                      acc: String(acc || ''),
                      metaContent,
                      visible: finalContent
                    })
                    finalContent = buildContinuedContent(pref, frag)
                    if (!finalContent.trim()) finalContent = pref
                  }
                updateMessage(convId!, assistantId, {
                  content: finalContent,
                  isStreaming: false,
                  meta: {
                    ...prevMeta,
                    continuing: false,
                    continuedAt: Date.now(),
                    continueFragChars: pref
                      ? Math.max(0, finalContent.length - pref.length)
                      : undefined,
                    ...(mergedThink
                      ? {
                          thinking: mergedThink,
                          hasThinking: true
                        }
                      : {
                          hasThinking: false
                        })
                  }
                })
                }
              }
              delete streamAccRef.current[paintKey]
              delete streamCheckAtRef.current[paintKey]
              delete streamCheckLenRef.current[paintKey]
              delete streamAccRef.current[`${paintKey}:think`]
              delete streamPaintTimerRef.current[`${paintKey}:think`]
              // Hide all open «Continuando…» chips in this conversation once reply is done
              try {
                const st = useChatStore.getState()
                const conv = st.conversations.find((c) => c.id === convId)
                const msgs = conv?.messages || []
                for (const m of msgs) {
                  if (m.role !== 'user') continue
                  const meta = (m.meta || {}) as { kind?: string; continueResolved?: boolean }
                  if (meta.continueResolved) continue
                  const k = String(meta.kind || '')
                  if (
                    k === 'app-continue' ||
                    k === 'app-doc-continue' ||
                    k === 'app-agent' ||
                    /^\[APP\]/i.test(String(m.content || '').trim())
                  ) {
                    st.updateMessage(convId!, m.id, {
                      meta: {
                        ...meta,
                        kind: k || 'app-doc-continue',
                        continueResolved: true
                      }
                    })
                  }
                }
              } catch {
                /* */
              }


              if (meta?.thinking) {
                const current = useChatStore
                  .getState()
                  .conversations.find((c) => c.id === convId)
                  ?.messages.find((m) => m.id === assistantId)
                const prevMeta = (current?.meta || {}) as Record<string, unknown>
                updateMessage(convId!, assistantId, {
                  meta: {
                    ...prevMeta,
                    thinking: String(meta.thinking),
                    hasThinking: true
                  }
                })
              }
              finalizeCompletedAssistantReply({
                convId: convId!,
                assistantId,
                userText: memoryUserText ?? trimmed,
                continuation: Boolean(streamPrefix.trim()),
                orchestratorContent: best || metaContent || acc,
                finishReason: meta?.finishReason,
                limited: meta?.limited
              })
            } catch (e) {
              console.warn('[kawaii-memory] finalize failed', e)
            }
            // Success: clear sticky local-error banners from prior throws
            try {
              setError(null)
              setLiveStatus(null)
            } catch {
              /* ignore */
            }
            try {
              useRecoveryStore.getState().markClean()
            } catch {
              /* ignore */
            }
            if (routeSnapshot.current?.failover) {
              markRemedyWorked('PROVIDER_MODEL_NOT_FOUND', routeSnapshot.current.target)
            }

            // Auto-continue lectura: solo si ESTE turno fue lectura explícita (no write-continue)
            try {
              const DOC_AUTO_MAX = 3
              const flag = (
                globalThis as unknown as {
                  __kawaiiDocAuto?: {
                    convId: string
                    incomplete: boolean
                    fileName?: string
                    armed?: boolean
                  }
                }
              ).__kawaiiDocAuto
              const chainKey = 'kawaii-doc-auto-chain:' + convId
              const pauseKey = 'kawaii-doc-auto-paused:' + convId
              const thisTurnIsDoc =
                /\[APP\].*lectura|continuar la lectura|Continuaci[oó]n autom[aá]tica de lectura/i.test(
                  String(trimmed || '')
                )
              const thisTurnIsWriteContinue =
                Boolean(streamPrefix && String(streamPrefix).trim()) ||
                /Continúa pegado al último carácter|Final ya escrito|continuar la respuesta/i.test(
                  String(trimmed || '')
                )
              const allowAuto = Boolean(
                !thisTurnIsWriteContinue &&
                  thisTurnIsDoc &&
                  flag &&
                  flag.convId === convId &&
                  flag.incomplete &&
                  flag.armed === true
              )
              if (allowAuto) {
                const paused = sessionStorage.getItem(pauseKey) === '1'
                const n = Number(sessionStorage.getItem(chainKey) || '0') || 0
                if (!paused && n < DOC_AUTO_MAX) {
                  sessionStorage.setItem(chainKey, String(n + 1))
                  try {
                    sessionStorage.setItem('kawaii-doc-auto-chain-at:' + convId, String(Date.now()))
                  } catch {
                    /* */
                  }
                  const fileHint = flag.fileName ? ` «${flag.fileName}»` : ''
                  try {
                    markDocReadingActive(120_000)
                  } catch {
                    /* */
                  }
                  // Sync helper — onDone is NOT async; never use await here.
                  scheduleDocAutoContinue(() => {
                    try {
                      if (sessionStorage.getItem(pauseKey) === '1') return
                      window.dispatchEvent(
                        new CustomEvent('kawaii:auto-doc-continue', {
                          detail: {
                            convId,
                            fileName: flag.fileName,
                            uiLabel: `Continuando la lectura${fileHint}… (${n + 1}/${DOC_AUTO_MAX})`
                          }
                        })
                      )
                    } catch {
                      /* */
                    }
                  }, 2200)
                } else if (!paused && n >= DOC_AUTO_MAX) {
                  // Switch to manual: user presses «Continuar lectura»
                  sessionStorage.setItem(chainKey, '0')
                  sessionStorage.setItem(pauseKey, '1')
                  try {
                    window.dispatchEvent(
                      new CustomEvent('kawaii:doc-auto-paused', {
                        detail: {
                          convId,
                          fileName: flag.fileName,
                          reason: 'max-auto'
                        }
                      })
                    )
                  } catch {
                    /* */
                  }
                }
              } else if (flag && flag.convId === convId && !flag.incomplete) {
                sessionStorage.setItem(chainKey, '0')
                sessionStorage.setItem(pauseKey, '0')
              }
              ;(globalThis as unknown as { __kawaiiDocAuto?: unknown }).__kawaiiDocAuto = undefined
            } catch {
              /* */
            }

            // X5 — agent/tools after reply (gated by DecisionPacket)
            try {
              scheduleTurnAgentAfterReply({
                convId: convId!,
                assistantId,
                trimmed,
                meta: {
                  model: meta.model,
                  provider: meta.provider,
                  latencyMs: meta.latencyMs,
                  route: meta.route
                },
                addMessage,
                updateMessage,
                deleteMessage,
                notifyChatReply,
                setPhase: setPhase as never,
                annotateEmojisForModel,
                apiKey: apiKey || undefined,
                providerKeys,
                decisionPacket
              })
            } catch {
              /* harness optional */
            }


            // Merge meta — never wipe limited/autoContinued flags set by finalize
            try {
              const cur = useChatStore
                .getState()
                .conversations.find((c) => c.id === convId)
                ?.messages.find((m) => m.id === assistantId)
              const prevMeta = (cur?.meta || {}) as Record<string, unknown>
              const bodyNow = String(cur?.content || '').trim()
              // UI «Continuar escribiendo» solo con corte real (no comas suaves en burbujas cortas).
              let limitedNow = false
              try {
                const decision = decideContinueWriting(bodyNow, {
                  finishReason: meta.finishReason,
                  limited: meta.limited === true || meta.finishReason === 'length',
                  alreadyAutoContinued: prevMeta.autoContinuedOnce === true
                })
                // limited meta flag drives the button; policy none clears soft false-positives
                limitedNow = decision !== 'none'
              } catch {
                // C3: no soft ellipsis-only fallback for UI limited flag
                limitedNow = String(meta.finishReason || '').toLowerCase() === 'length'
              }
              updateMessage(convId!, assistantId, {
                isStreaming: false,
                meta: {
                  ...prevMeta,
                  model: meta.model,
                  provider: meta.provider,
                  latencyMs: meta.latencyMs,
                  route: meta.route.target,
                  reason: meta.route.reason,
                  switchedAt: meta.route.at,
                  failover: meta.route.failover,
                  contextPacked: meta.route.contextPacked,
                  summarySource: meta.route.summarySource,
                  limited: limitedNow,
                  finishReason: meta.finishReason || undefined,
                  useWebSearch: Boolean(meta.route.useWebSearch),
                  webHitCount:
                    typeof meta.route.webHitCount === 'number'
                      ? meta.route.webHitCount
                      : meta.route.useWebSearch ||
                          /web/i.test(meta.route.reason || '') ||
                          /web/i.test(String(meta.route.target || ''))
                        ? 0
                        : undefined,
                  webSources: meta.route.webSources,
                  webSearchAttempted: Boolean(
                    meta.route.useWebSearch ||
                      typeof meta.route.webHitCount === 'number' ||
                      /\bweb\b/i.test(meta.route.reason || '')
                  )
                }
              })
            } catch {
              updateMessage(convId!, assistantId, {
                isStreaming: false,
                meta: {
                  model: meta.model,
                  provider: meta.provider,
                  latencyMs: meta.latencyMs,
                  route: meta.route.target,
                  reason: meta.route.reason,
                  limited: Boolean(meta.limited),
                  finishReason: meta.finishReason || undefined
                }
              })
            }
            try {
              const doneMsg = useChatStore
                .getState()
                .conversations.find((c) => c.id === convId)
                ?.messages.find((m) => m.id === assistantId)
              const preview = stripHarnessMarkup(doneMsg?.content || '').trim()
              // Skip notify on Continuar (streamPrefix) — avoids toast of the naked fragment
              const isContinue = Boolean(String(streamPrefix || '').trim())
              // Skip interim harness / plan noise; host or follow-up will notify when final
              if (
                !isContinue &&
                preview &&
                preview.length > 48 &&
                !/Creando imagen|Preparando motor|Buscando carpetas|Un momento, estoy revisando/i.test(
                  preview
                ) &&
                !/"goal"\s*:|<<<APP_/i.test(preview)
              ) {
                notifyChatReply(preview, { model: meta.model })
              }
            } catch {
              /* ignore */
            }
            try {
              setLiveStatus({
                phase: 'done',
                route: meta.route,
                label: labelForPhase('done', meta.route),
                tried: [...triedRef.current]
              })
            } catch {
              try {
                setLiveStatus({
                  phase: 'done',
                  route: meta.route,
                  label: 'Listo',
                  tried: [...triedRef.current]
                })
              } catch {
                /* ignore */
              }
            }
            // Brief "done" then clear so the bar doesn't stick
            window.setTimeout(() => {
              setLiveStatus((s) => (s?.phase === 'done' ? null : s))
            }, 1200)
          },
          onError: (err) => {
            // R1/R2 — abort from degeneration is expected; suppress scary error UI
            if (hitDegenerate) {
              try {
                setError(null)
                const pref = String(streamPrefix || '').trim()
                updateMessage(convId!, assistantId, {
                  content: pref,
                  isStreaming: true,
                  meta: {
                    degenerate: true,
                    degenerateReason: degenerateReason || 'aborted'
                  }
                })
              } catch {
                /* */
              }
              return
            }
            const code = err instanceof AppError ? err.code : 'UNKNOWN'
            const msg = err instanceof AppError ? err.message : String(err)
            const provider = err instanceof AppError ? err.provider : undefined
            const suggestion = learnFromError({
              code,
              message: msg,
              provider,
              model: routeSnapshot.current?.model
            })
            useRecoveryStore.getState().touch({
              dirty: true,
              lastErrorCode: code,
              lastErrorMessage: msg.slice(0, 200),
              lastRemedy: suggestion.title
            })
            setLiveStatus(null)
            const existing =
              useChatStore
                .getState()
                .conversations.find((c) => c.id === convId)
                ?.messages.find((m) => m.id === assistantId)?.content || ''
            const friendly =
              err instanceof AppError
                ? friendlyProviderMessage(err.code, err.message, err.provider)
                : friendlyProviderMessage('UNKNOWN', String(err))
            const hasReply =
              existing.trim().length > 24 &&
              !/^⚠/.test(existing.trim()) &&
              !/El modelo local no respondió/i.test(existing)
            setError(hasReply ? null : friendly)
            updateMessage(convId!, assistantId, {
              isStreaming: false,
              content: hasReply ? existing : ('⚠️ ' + friendly),
              meta: {
                isError: !hasReply,
                errorCode: hasReply
                  ? undefined
                  : err instanceof AppError
                    ? err.code
                    : 'UNKNOWN'
              }
            })

            if (!hasReply && settings.autoDiagnoseOnError && window.kawaii) {
              void (async () => {
                try {
                  const probe = await runNetworkProbe({ timeoutMs: 3500 })
                  const code =
                    err instanceof Error && 'code' in err
                      ? String((err as { code?: string }).code || '')
                      : ''
                  const hint = networkHintForError(
                    probe,
                    code,
                    err instanceof Error ? err.message : String(err)
                  )
                  // Only surface network hints when probe is NOT healthy and no reply
                  if (!hasReply && probe && probe.level !== 'online') {
                    setError((prev) => `${prev ?? ''} · ${hint}`.trim())
                  }
                } catch {
                  /* ignore probe fail */
                }
                const keys = (await window.kawaii?.getAllProviderKeys?.()) ?? {}
                const report = await runSelfDiagnosis({
                  localBaseUrl: settings.localBaseUrl,
                  localModel: settings.localModel,
                  cloudBaseUrl: settings.cloudBaseUrl,
                  hasCloudKey: Boolean(apiKey),
                  providerMode: settings.providerMode,
                  ollamaStart: () => window.kawaii.ollamaStart(settings.localBaseUrl),
                  imageGenEnabled: settings.imageGenEnabled,
                  imageProviderMode: settings.imageProviderMode,
                  a1111BaseUrl: settings.a1111BaseUrl,
                  cloudflareAccountId: settings.cloudflareAccountId,
                  hasCloudflareToken: Boolean((keys.cloudflare || '').trim()),
                  forgeStart: async () => {
                    const r = await window.kawaii.forgeStart?.()
                    return {
                      ok: Boolean(r && (r as { state?: string }).state !== 'error'),
                      message: (r as { message?: string })?.message,
                      baseUrl: (r as { baseUrl?: string })?.baseUrl
                    }
                  },
                  imageA1111Health: (u?: string) =>
                    window.kawaii.imageA1111Health?.(u) as Promise<{
                      ok: boolean
                      baseUrl?: string
                      error?: string
                    }>,
                  cloudflareProbe: (id: string) =>
                    window.kawaii.imageCloudflareProbe?.(id) as Promise<{
                      ok: boolean
                      error?: string
                    }>
                })
                // Skip image-only failures on local chat errors (Cloudflare FLUX noise)
                const failed = report.checks.filter((c) => {
                  if (c.status !== 'fail') return false
                  const lab = String(c.label || '')
                  if (/cloudflare|flux|pollinations|forge|imagen/i.test(lab)) return false
                  return true
                })
                if (!hasReply && failed.length > 0) {
                  setError(
                    (prev) =>
                      `${prev ?? ''} · Diagnóstico: ${failed
                        .map((f) => f.label)
                        .join(', ')}`.trim()
                  )
                }
              })()
            }
          }
        }
      })

      // R2 — one automatic regenerate on degeneration; stick to same resident model path
      if (hitDegenerate && !degenerateRetry) {
        try {
          console.warn('[stream-degeneration] auto-retry once', degenerateReason)
        } catch {
          /* */
        }
        try {
          setError(null)
          setLiveStatus({
            phase: 'generating',
            label: 'Reintentando respuesta…',
            tried: [...triedRef.current]
          } as LiveStatus)
        } catch {
          /* */
        }
        try {
          const pref = String(streamPrefix || '').trim()
          updateMessage(convId!, assistantId, {
            content: pref,
            isStreaming: true,
            meta: {
              degenerate: true,
              degenerateReason,
              autoRetry: true
            }
          })
        } catch {
          /* */
        }
        // Clear stream buffers before second attempt
        try {
          const k = `${convId}:${assistantId}`
          streamAccRef.current[k] = ''
          streamAccRef.current[`${k}:think`] = ''
          streamCheckAtRef.current[k] = 0
          streamCheckLenRef.current[k] = 0
        } catch {
          /* */
        }
        return runChatOrchestrationTurn({
          ...ctx,
          degenerateRetry: true
        })
      }
      if (hitDegenerate && degenerateRetry) {
        try {
          const soft =
            'La generación se corrompió (bucle o texto interno del modelo). Pulsa Regenerar o Continuar escribiendo.'
          setError(soft)
          updateMessage(convId!, assistantId, {
            content: String(streamPrefix || '').trim() || soft,
            isStreaming: false,
            meta: {
              isError: true,
              degenerate: true,
              degenerateReason: degenerateReason || 'retry_failed',
              errorCode: 'STREAM_DEGENERATE'
            }
          })
        } catch {
          /* */
        }
      }
    } catch (err) {
      // Abort from R1 degeneration is not a user-facing failure when retry will run
      try {
        if (hitDegenerate && !degenerateRetry) {
          return runChatOrchestrationTurn({
            ...ctx,
            degenerateRetry: true
          })
        }
      } catch {
        /* fall through */
      }
      const appErr = AppError.fromUnknown(err)
      const suggestion = learnFromError({
        code: appErr.code,
        message: appErr.message,
        provider: appErr.provider,
        model: routeSnapshot.current?.model
      })
      useRecoveryStore.getState().touch({
        dirty: true,
        lastErrorCode: appErr.code,
        lastErrorMessage: appErr.message.slice(0, 200),
        lastRemedy: suggestion.title
      })
      {
        const tip = softTipFromLearning()
        let base = friendlyProviderMessage(appErr.code, appErr.message, appErr.provider)
        // Light hint only — never run full harness (Forge/FaceID) on chat errors (freezes UI)
        try {
          if (
            appErr.code === 'PROVIDER_MODEL_NOT_FOUND' ||
            appErr.code === 'PROVIDER_TIMEOUT'
          ) {
            const p = String(appErr.provider || '')
            if (/local-openai|openai/i.test(p)) {
              base +=
                '\n\n_LM Studio: carga el modelo en la app (o JIT) y deja Developer → Server en marcha. El primer mensaje puede tardar 1–3 min._'
            } else if (/ollama/i.test(p)) {
              base +=
                '\n\n_Ollama: `ollama list` debe mostrar el tag exacto; si no, `ollama pull <tag>`._'
            }
          }
        } catch {
          /* optional */
        }
        const dlJobs = Object.values(useDownloadStore.getState().jobs || {})
        const pulling = dlJobs.filter((j) => j.state === 'running')
        const dlTip =
          pulling.length > 0
            ? ` Hay una descarga en curso (${pulling.map((j) => j.model).join(', ')}); la red o Ollama pueden ir justos.`
            : ''
        const text = [base, tip, dlTip].filter(Boolean).join(' · ')
        setLiveStatus(null)
        const existing =
          useChatStore
            .getState()
            .conversations.find((c) => c.id === convId)
            ?.messages.find((m) => m.id === assistantId)?.content || ''
        const keep =
          existing.trim().length > 24 &&
          !/El modelo local no respondió/i.test(existing) &&
          !/^⚠/.test(existing.trim())
        if (keep) {
          setError(null)
          updateMessage(convId, assistantId, {
            content: existing,
            isStreaming: false,
            meta: {
              model: routeSnapshot.current?.model,
              route: routeSnapshot.current?.target,
              reason: routeSnapshot.current?.reason,
              switchedAt: routeSnapshot.current?.at,
              failover: routeSnapshot.current?.failover,
              isError: false
            }
          })
        } else {
          setError(text)
          updateMessage(convId, assistantId, {
            content: text,
            isStreaming: false,
            meta: {
              model: routeSnapshot.current?.model,
              route: routeSnapshot.current?.target,
              reason: routeSnapshot.current?.reason,
              switchedAt: routeSnapshot.current?.at,
              failover: routeSnapshot.current?.failover,
              isError: true,
              errorCode: appErr.code
            }
          })
        }
      }
    } finally {
      clearLoading()
      abortRef.current = null
      triedRef.current = []
      try {
        setBackgroundSummaryBusy(false)
      } catch {
        /* */
      }
      try {
        setIdleReviewStreamBusy(false)
      } catch {
        /* */
      }
    }

}
