import { z } from 'zod'
import { DEFAULT_CHARACTER } from '@core/character/profile'
import { defaultCloudSlots } from '@core/models/cloud-rotation'

export const ProviderModeSchema = z.enum(['local', 'cloud', 'smart'])
export type ProviderMode = z.infer<typeof ProviderModeSchema>

export const CharacterProfileSchema = z.object({
  name: z.string().min(1),
  tagline: z.string().default(''),
  personality: z.string().default(''),
  style: z.string().default(''),
  visualEmoji: z.string().default('🌸'),
  visualImageUrl: z.string().optional(),
  /** FaceID anchor (can differ from chat bubble primary) */
  facePrimaryUrl: z.string().optional(),
  avatarFocusMode: z.enum(['auto', 'manual']).optional(),
  avatarFocusX: z.number().min(0).max(100).optional(),
  avatarFocusY: z.number().min(0).max(100).optional(),
  visualGallery: z
    .array(
      z
        .object({
          id: z.string().optional().default(''),
          /** May be empty when filePath is set (hydrated on boot) */
          dataUrl: z.string().optional().default(''),
          /** Disk path under userData/wardrobe when persisted */
          filePath: z.string().optional(),
          label: z.string().optional(),
          scene: z.string().optional(),
          /** W1 wardrobe tags e.g. outfit:rojo, scene:playa */
          tags: z.array(z.string()).max(24).optional(),
          /** face | half | full | scene | outfit | chat | … */
          role: z.string().optional(),
          intimacy: z
            .union([
              z.literal(0),
              z.literal(1),
              z.literal(2),
              z.literal(3),
              z.number().int().min(0).max(3)
            ])
            .optional()
        })
        .passthrough()
    )
    .max(48)
    .optional(),
  visualDescription: z.string().optional(),
  visualFromAvatar: z.boolean().optional(),
  relationshipRole: z.string().optional(),
  /** female | male | neutral — pronouns for the character */
  gender: z.enum(['female', 'male', 'neutral']).optional().or(z.literal('')),
  relationshipReaction: z.string().optional(),
  relationshipHistory: z
    .array(
      z.object({
        at: z.number(),
        fromRole: z.string(),
        toRole: z.string(),
        trigger: z.string(),
        reaction: z.string()
      })
    )
    .optional(),
  traits: z.array(z.string()).default([])
}).passthrough()

export const CloudSlotSchema = z.object({
  id: z.string(),
  name: z.string(),
  baseUrl: z.string(),
  model: z.string(),
  enabled: z.boolean(),
  priority: z.number().int()
})

const MemorySourceReferenceSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('conversation'),
    conversationId: z.string(),
    messageId: z.string().optional()
  }),
  z.object({
    kind: z.literal('document'),
    conversationId: z.string(),
    documentKey: z.string(),
    fingerprint: z.string().optional(),
    section: z.string().optional()
  })
])

const MemoryFactEntrySchema = z.object({
  id: z.string().optional(),
  text: z.string(),
  importance: z.number().optional(),
  pinned: z.boolean().optional(),
  at: z.number().optional(),
  category: z
    .enum(['general', 'preference', 'appearance', 'goal', 'person', 'emotion', 'work'])
    .optional(),
  sourceRef: MemorySourceReferenceSchema.optional()
})

export const SettingsSchema = z.object({
  providerMode: ProviderModeSchema.default('smart'),
  /** Harness: switch local model by task (code/vision/chat) when better match exists */
  autoModelRouting: z.boolean().default(true),

  localBaseUrl: z.string().min(1).default('http://localhost:11434'),
  localModel: z.string().default(''),
  /**
   * Optional model for intimacy / companion turns (C3).
   * Empty = auto-pick best installed abliterated/companion.
   */
  localModelIntimate: z.string().default(''),
  /**
   * When true, user chose a model explicitly («Usar»).
   * Auto-routing will not override until they press Auto / unpin.
   */
  localModelPinned: z.boolean().default(false),
  /**
   * Model ids the smart router must ignore (user opted out).
   * Does not delete weights — only eligibility for Auto.
   */
  disabledLocalModels: z.array(z.string()).max(64).default([]),
  /**
   * A2+: extra folders the user trusts for file tools (absolute paths).
   * Always includes userData; these are additive for copy/move/describe.
   */
  trustedFileRoots: z.array(z.string()).max(16).default([]),
  /** Last time the app proposed a wardrobe photo change (ms epoch) */
  lastWardrobeProposeAt: z.number().int().min(0).default(0),
  /** Opt-in: fetch weather for wardrobe/initiative context (Open-Meteo, no key) */
  weatherEnabled: z.boolean().default(false),
  /** City name for geocoding (e.g. "Guadalajara" / "Ciudad de México") */
  weatherCity: z.string().default(''),
  /** Cached snapshot from last successful fetch */
  weatherSummary: z.string().default(''),
  weatherTempC: z.number().optional(),
  weatherCondition: z.string().default(''),
  weatherFetchedAt: z.number().int().min(0).default(0),
  /** T3 — last time UI was visible/focused (ms) */
  lastAppForegroundAt: z.number().int().min(0).default(0),
  /** T3 — last time UI was hidden/background (ms) */
  lastAppBackgroundAt: z.number().int().min(0).default(0),
  /** T3 — process/session open (ms) */
  lastSessionOpenAt: z.number().int().min(0).default(0),
  /** auto = detect Ollama or LM Studio / llama.cpp; transparent to user */
  localRuntimePreference: z.enum(['auto', 'ollama', 'openai-compatible']).default('auto'),
  /** Optional explicit OpenAI-compatible base (e.g. http://127.0.0.1:1234/v1) */
  localOpenAIBaseUrl: z.string().default(''),
  /**
   * C5 — LM Studio API token when Require Authentication is enabled.
   * Sent as Authorization: Bearer …
   */
  lmStudioApiToken: z.string().default(''),
  /** Last resolved runtime label (informational) */
  localRuntimeLabel: z.string().default(''),

  localMaxTokens: z.number().int().min(64).max(32768).default(4096),
  localTimeoutMs: z.number().int().min(5000).max(1_200_000).default(600_000),

  /** Legacy primary cloud (kept for compatibility; also mirrored in cloudSlots) */
  cloudBaseUrl: z.string().default('https://openrouter.ai/api/v1'),
  cloudModel: z.string().default('openrouter/free'),
  cloudMaxTokens: z.number().int().min(64).max(32768).default(4096),
  cloudTimeoutMs: z.number().int().min(5000).max(300000).default(90000),

  /** Multi-provider cloud rotation list */
  cloudSlots: z.array(CloudSlotSchema).default(defaultCloudSlots()),
  /** Prefer free-tier models when rotating */
  preferFreeTiers: z.boolean().default(true),
  /** Auto-rotate to next cloud on rate limit / quota */
  cloudAutoRotate: z.boolean().default(true),

  longPromptThreshold: z.number().int().min(100).max(20000).default(1500),
  webSearchEnabled: z.boolean().default(true),
  /** off | on | auto — reasoning visible; auto = on for document/code */
  thinkMode: z.enum(['off', 'on', 'auto']).default('off'),
  webSearchMaxResults: z.number().int().min(1).max(10).default(5),
  /** Optional SearXNG base URL e.g. http://127.0.0.1:8080 */
  searxngBaseUrl: z.string().optional().default(''),

  systemPrompt: z.string().default(''),
  temperature: z.number().min(0).max(2).default(0.7),
  streaming: z.boolean().default(true),

  theme: z.enum(['kawaii', 'dark']).default('kawaii'),
  fontScale: z.number().min(0.85).max(1.3).default(1),

  hasCompletedSetup: z.boolean().default(false),
  /** First-run CharacterSetupAssistant finished (género, rol, tono, avatar…) */
  hasCompletedCharacterSetup: z.boolean().default(false),
  /** User date of birth YYYY-MM-DD (local only; age gate + birthday) */
  userBirthDate: z.string().optional().default(''),
  /** User confirmed DOB step in wizard or settings */
  ageGateCompleted: z.boolean().default(false),

  character: CharacterProfileSchema.default(DEFAULT_CHARACTER),

  /** Compact facts about the user (injected as short system text, not full history) */
  /** How the assistant should address the user (optional) */
  userGender: z.enum(['female', 'male', 'neutral']).optional(),
  userMemory: z
    .object({
      facts: z.array(z.string()).default([]),
      factEntries: z.array(MemoryFactEntrySchema).max(80).optional(),
      /** Identity name (distinct from preferredName / apodo de trato) */
      userName: z.string().max(48).optional(),
      preferredName: z.string().max(48).optional(),
      nicknames: z.array(z.string()).max(24).default([]),
      pendingNickname: z.string().optional(),
      appearanceNotes: z.string().optional(),
      /**
       * User visual identity (photos of the human). Paths on disk only in settings —
       * dataUrls hydrate in memory when needed for vision turns.
       */
      visualGallery: z
        .array(
          z
            .object({
              id: z.string().optional(),
              filePath: z.string().optional(),
              dataUrl: z.string().optional(),
              label: z.string().optional(),
              note: z.string().optional(),
              role: z.enum(['face', 'full', 'scene', 'other']).optional()
            })
            .passthrough()
        )
        .max(12)
        .optional(),
      /** Primary face/path for “quién es el usuario” */
      visualPrimaryPath: z.string().optional(),
      avatarScenes: z.array(z.string()).max(24).default([]),
      goals: z.array(z.string()).max(12).default([]),
      durableGoals: z
        .array(
          z.object({
            id: z.string(),
            title: z.string(),
            detail: z.string().optional(),
            status: z.enum(['active', 'paused', 'completed', 'abandoned']),
            source: z.enum(['user_explicit', 'import', 'assistant_proposed']),
            accepted: z.boolean(),
            progressNote: z.string().optional(),
            nextStep: z.string().optional(),
            lastAdvanceAt: z.number().optional(),
            createdAt: z.number(),
            updatedAt: z.number()
          })
        )
        .max(24)
        .optional(),
      currentFocus: z.string().optional(),
      people: z
        .array(
          z.object({
            name: z.string(),
            relation: z.string().optional(),
            note: z.string().optional()
          })
        )
        .max(12)
        .optional(),
      likes: z.array(z.string()).max(48).default([]),
      favorites: z.array(z.string()).max(24).default([]),
      dislikes: z.array(z.string()).max(24).default([]),
      emotionalNotes: z.array(z.string()).max(8).optional(),
      relationshipSummary: z.string().optional(),
      standingInstructions: z.array(z.string()).max(16).default([]),
      lastRecalledAt: z.number().optional(),
      updatedAt: z.number().optional(),
      /** Relative path under userData for overflow archive (JSON) */
      archiveRelPath: z.string().optional()
    })
    .passthrough()
    .default({
      facts: [],
      avatarScenes: [],
      goals: [],
      likes: [],
      dislikes: [],
      nicknames: [],
      standingInstructions: []
    }),

  /** M0 — character individuality (separate from userMemory) */
  assistantMemory: z
    .object({
      likes: z.array(z.string()).max(24).default([]),
      favorites: z.array(z.string()).max(16).default([]),
      preferenceEntries: z
        .array(
          z.object({
            id: z.string(),
            text: z.string(),
            at: z.number(),
            sourceRef: MemorySourceReferenceSchema.optional()
          })
        )
        .max(40)
        .optional(),
      preferredNameEntries: z
        .array(
          z.object({
            id: z.string(),
            text: z.string(),
            at: z.number(),
            sourceRef: MemorySourceReferenceSchema.optional()
          })
        )
        .max(12)
        .optional(),
      dislikes: z.array(z.string()).max(16).default([]),
      habits: z.array(z.string()).max(12).default([]),
      boundaries: z.array(z.string()).max(10).default([]),
      voiceNotes: z.array(z.string()).max(8).default([]),
      relational: z.array(z.string()).max(16).optional(),
      preferredNames: z.array(z.string()).max(12).optional(),
      rejectedNames: z.array(z.string()).max(8).optional(),
      growthNotes: z.array(z.string()).max(12).optional(),
      updatedAt: z.number().optional(),
      version: z.number().optional()
    })
    .passthrough()
    .default({
      likes: [],
      favorites: [],
      dislikes: [],
      habits: [],
      boundaries: [],
      voiceNotes: []
    }),
  /** M1 — durable idempotency receipts for completed assistant-memory extraction turns */
  assistantMemoryTurnReceipts: z.array(z.string().max(512)).max(512).default([]),
  /** M1 — turn receipts blocked after user forget/correct (late jobs must not re-write) */
  assistantMemoryForgottenReceipts: z.array(z.string().max(512)).max(512).default([]),

  /** E3 — episodic shared memories (capped in settings; full history can live in archive) */
  memoryEpisodes: z
    .object({
      episodes: z
        .array(
          z.object({
            id: z.string(),
            at: z.number(),
            day: z.string().optional(),
            approxTime: z.string().optional(),
            summary: z.string().max(320),
            tags: z.array(z.string()).max(8).default([]),
            people: z.array(z.string()).max(6).optional(),
            conversationId: z.string().optional(),
            conversationTitle: z.string().optional(),
            sourceRef: MemorySourceReferenceSchema.optional(),
            source: z.enum(['live', 'migrated', 'manual', 'system']).optional()
          })
        )
        .max(40)
        .default([]),
      updatedAt: z.number().optional(),
      migratedFromLegacyAt: z.number().optional()
    })
    .optional(),


  /** B2b — user mood with timestamps (sensitive UI) */
  userMood: z
    .array(
      z.object({
        text: z.string(),
        polarity: z.enum(['up', 'down', 'mixed', 'neutral']).optional(),
        at: z.number(),
        expiresAt: z.number().optional(),
        source: z.enum(['user', 'assistant']).default('user'),
        sensitivity: z.enum(['normal', 'sensitive']).optional()
      })
    )
    .max(8)
    .default([]),

  /** B2b — assistant transient mood */
  assistantMood: z
    .array(
      z.object({
        text: z.string(),
        polarity: z.enum(['up', 'down', 'mixed', 'neutral']).optional(),
        at: z.number(),
        expiresAt: z.number().optional(),
        source: z.enum(['user', 'assistant']).default('assistant'),
        sensitivity: z.enum(['normal', 'sensitive']).optional()
      })
    )
    .max(6)
    .default([]),

  /** A0 — agenda items (talk / reminder) */
  agendaItems: z
    .array(
      z.object({
        id: z.string(),
        type: z.enum(['talk', 'reminder', 'event']),
        title: z.string(),
        topic: z.string().optional(),
        sensitivity: z.enum(['normal', 'sensitive']).default('normal'),
        when: z.object({
          kind: z.enum(['exact', 'window', 'relative']),
          at: z.number().optional(),
          windowStart: z.number().optional(),
          windowEnd: z.number().optional(),
          relativeMs: z.number().optional(),
          tz: z.string().optional(),
          label: z.string().optional()
        }),
        status: z.enum(['pending', 'due', 'done', 'snoozed', 'cancelled']),
        notify: z.object({
          leadMinutes: z.number().optional(),
          insist: z.enum(['off', 'once', 'gentle', 'learned']).default('once'),
          maxNudges: z.number().optional(),
          nudgesSent: z.number().optional(),
          nextNudgeAt: z.number().optional()
        }),
        createdAt: z.number(),
        updatedAt: z.number(),
        sourceTurnId: z.string().optional()
      })
    )
    .max(40)
    .default([]),

  agendaPrefs: z
    .object({
      defaultLeadMinutes: z.number().default(15),
      insistStyle: z.enum(['off', 'once', 'gentle', 'learned']).default('once'),
      quietHours: z
        .object({ startH: z.number(), endH: z.number() })
        .optional(),
      learned: z
        .object({
          snoozeRate: z.number().optional(),
          preferLead: z.number().optional(),
          snoozeCount: z.number().optional(),
          doneCount: z.number().optional()
        })
        .optional()
    })
    .default({ defaultLeadMinutes: 15, insistStyle: 'once', quietHours: { startH: 8, endH: 20 } }),

  /** M1 — UI flag: offer restore vs start fresh after clear */
  memoryGatePending: z.boolean().default(false),

  /** M2 — soft get-to-know flow when user memory is sparse */
  memoryOnboarding: z
    .object({
      active: z.boolean().optional(),
      step: z.enum(['name', 'nickname', 'like', 'dislike', 'done']).optional(),
      dismissed: z.boolean().optional(),
      updatedAt: z.number().optional(),
      /** Relative path under userData for overflow archive (JSON) */
      archiveRelPath: z.string().optional()
    })
    .optional(),

  /** M4 shell — relationship confidence (optional) */
  relationshipState: z
    .object({
      stage: z.string().optional(),
      acceptedNicknames: z.array(z.string()).max(12).optional(),
      rejectedNicknames: z.array(z.string()).max(12).optional(),
      lastProposalAt: z.number().optional(),
      lastIntimacyProposalAt: z.number().optional(),
      lastBirthdayWishAt: z.number().optional(),
      intimacyOpen: z.boolean().optional(),
      turnsTogether: z.number().optional(),
      updatedAt: z.number().optional(),
      /** Relative path under userData for overflow archive (JSON) */
      archiveRelPath: z.string().optional()
    })
    .optional(),

  /**
   * R2 — Allow adult (erotic) closeness layer. Off by default.
   * Not a porn mode: stage rules + user accept/reject still apply.
   */
  adultIntimacyOptIn: z.boolean().default(false),

  /** B — App lock (PIN propio; sin Windows Hello ni biometría del SO) */
  appLockEnabled: z.boolean().default(false),
  appLockSaltB64: z.string().optional().default(''),
  appLockPinHashB64: z.string().optional().default(''),
  appLockTimeoutMinutes: z.number().int().min(1).max(120).default(5),
  discreteMode: z.boolean().default(false),

  showRouteInfo: z.boolean().default(true),
  autoDiagnoseOnError: z.boolean().default(true),

  /** Hide post-setup checklist when all items done */
  dismissSetupChecklist: z.boolean().default(false),

  /** Pre-summarize long chats while idle (local model preferred) */
  backgroundSummaryEnabled: z.boolean().default(true),
  /**
   * Allow background summary via cloud if local is unavailable.
   * Opt-in: may consume paid/free-tier quota.
   */
  backgroundSummaryAllowCloud: z.boolean().default(false),

  /** Master switch for image generation (Phase 0–1 default off) */
  imageGenEnabled: z.boolean().default(true),
  /** smart = fewer options; advanced = full controls */
  uiComplexity: z.enum(['smart', 'advanced']).default('smart'),
  /** Soft tips from assistant while using the app */
  assistantTipsEnabled: z.boolean().default(true),

  imageProviderMode: z.enum(['off', 'cloud', 'local', 'smart']).default('smart'),
  imageWidth: z.number().int().min(256).max(1536).default(1024),
  imageHeight: z.number().int().min(256).max(1536).default(1024),
  imageTimeoutMs: z.number().int().min(15000).max(300000).default(90000),
  /** Automatic1111 / Forge API base */
  a1111BaseUrl: z.string().default('http://127.0.0.1:7860'),
  a1111Steps: z.number().int().min(5).max(50).default(20),
  a1111CfgScale: z.number().min(1).max(20).default(7),
  /** Checkpoint preferred for self-portraits (FaceID identity) */
  preferredIdentityCheckpoint: z.string().default(''),
  /** Selected checkpoint title/name from A1111 */
  a1111Checkpoint: z.string().default(''),
  /** Cloudflare Workers AI (FLUX) — account id is not secret; token in secure store */
  cloudflareAccountId: z.string().default(''),
  imagePreferCloudflare: z.boolean().default(true),
  /** Append character style to image prompts */
  imageUseCharacterStyle: z.boolean().default(true),

  /** Multi-layer generative: music / video (engines optional; off by default) */
  musicGenEnabled: z.boolean().default(false),
  /** auto = pick ACE if eligible else skip YuE if low VRAM */
  musicPreferredBackend: z.enum(['auto', 'ace-step', 'yue', 'off']).default('auto'),
  /** If true, assistant may send a short message after idle time while app is open */
  conversationInitiativeEnabled: z.boolean().default(true),
  /** personality = cadence from character; fixed = conversationInitiativeMinutes */
  conversationInitiativeMode: z.enum(['personality', 'fixed']).default('personality'),
  /** Minutes of idle before initiative when mode is fixed (min 2) */
  conversationInitiativeMinutes: z.number().min(1).max(120).default(4),
  /** Epoch ms — do not send initiative until this time (chat: "dame 5 minutos") */
  conversationInitiativeSnoozeUntil: z.number().optional(),
  /** N3 — quiet hours start (0–23). Default 23 */
  initiativeQuietHoursStart: z.number().int().min(0).max(23).default(23),
  /** N3 — quiet hours end (0–23). Default 8 */
  initiativeQuietHoursEnd: z.number().int().min(0).max(23).default(8),
  /** N3 — max proactive messages per local day (0 = use stage default) */
  initiativeMaxPerDay: z.number().int().min(0).max(20).default(0),
  /** N3 — when false, ignore quiet hours (fixed mode still respects if true) */
  initiativeRespectQuietHours: z.boolean().default(true),
  musicProviderMode: z.enum(['off', 'local', 'smart']).default('off'),
  videoGenEnabled: z.boolean().default(false),
  videoProviderMode: z.enum(['off', 'local', 'smart']).default('off'),

  /** TTS: leer respuestas del chat (Edge neural es-MX por defecto) */
  voiceTtsEnabled: z.boolean().default(true),
  /** Edge voice id, e.g. es-MX-DaliaNeural */
  voiceTtsVoiceId: z.string().default('es-MX-DaliaNeural'),
  /** Auto-play assistant replies */
  voiceTtsAutoPlay: z.boolean().default(false),
  /**
   * If true: voice only during mini-games (aventura/ajedrez).
   * Main chat stays silent unless the user presses the speaker button.
   */
  voiceTtsActivitiesOnly: z.boolean().default(false),

  /**
   * Epoch ms of last explicit user edit (settings UI / personality / prefs).
   * Recovery and backups MUST prefer higher lastUserEditAt over visual "richness".
   */
  lastUserEditAt: z.number().optional()
})

export type Settings = z.infer<typeof SettingsSchema>
export type CharacterProfile = z.infer<typeof CharacterProfileSchema>
export type CloudSlot = z.infer<typeof CloudSlotSchema>

export const DEFAULT_SETTINGS: Settings = SettingsSchema.parse({})
