import { mergeUserMemory, type ExtractedFacts, type UserMemory } from '@core/conversation/user-memory'
import {
  buildUserMemoryExtractMessages,
  filterKnownUserMemoryPatch,
  parseUserMemoryExtractJson,
  sanitizeUserMemoryExtract,
  shouldReviewUserMemoryText
} from '@core/conversation/user-memory-llm'
import { useSettingsStore } from '@shared/lib/stores/settingsStore'
import type { Settings } from '@shared/types/settings'
import { recordMemoryWrite } from '@core/conversation/memory-write-log'
import type { MemorySourceReference } from '@core/conversation/memory-source-reference'
import { useChatStore } from '@shared/lib/stores/chatStore'
import { isChatBusy } from './chatBusy'

const PENDING_REVIEW_STORAGE_KEY = 'kawaii-user-memory-review-queue-v1'
const scheduledTurns = new Set<string>()
const completedTurns = new Set<string>()
type ReviewTask = {
  args: UserMemoryReviewArgs
  memorySnapshot: string
  memoryFingerprint: string
}
const pendingTurns = new Map<string, ReviewTask>()
type PendingReviewRecord = {
  conversationId: string
  assistantId: string
  userMessageId: string
  memoryFingerprint: string
  enqueuedAt: number
  attempts: number
  nextAttemptAt: number
}
const MAX_COMPLETED_TURNS = 500
const MAX_PENDING_TURNS = 40
const MAX_REVIEW_ATTEMPTS = 12
const REVIEW_RECORD_TTL_MS = 14 * 24 * 60 * 60 * 1000
const REVIEW_RETRY_BASE_MS = 60_000
const REVIEW_RETRY_MAX_MS = 60 * 60 * 1000
let reviewRuntimeTimer: ReturnType<typeof setInterval> | null = null
let drainingPersistedReviews = false

type UserMemoryReviewArgs = {
  convId: string
  assistantId: string
  userMessageId?: string
  userText: string
  previousAssistantText?: string
}

type ReviewMessage = {
  id?: string
  role?: string
  content?: string
  meta?: { hideFromUi?: boolean; kind?: string }
}

export function findUserMemoryReviewContext(
  messages: ReviewMessage[],
  assistantId: string,
  userText?: string
): { userMessageId?: string; previousAssistantText?: string } {
  const assistantIndex = messages.findIndex((message) => message.id === assistantId)
  const beforeReply = messages.slice(0, assistantIndex >= 0 ? assistantIndex : messages.length)
  const normalize = (value: string) => value.replace(/\s+/g, ' ').trim().toLocaleLowerCase()
  const isUserSource = (message: ReviewMessage) => {
      const kind = message.meta?.kind
      return (
        message.role === 'user' &&
        message.meta?.hideFromUi !== true &&
        !(typeof kind === 'string' && kind.startsWith('app-')) &&
        !/^\s*\[APP\]/i.test(String(message.content || ''))
      )
    }
  const expectedUserText = normalize(String(userText || ''))
  let userIndex = -1
  for (let i = beforeReply.length - 1; i >= 0; i -= 1) {
    if (
      isUserSource(beforeReply[i]) &&
      expectedUserText &&
      normalize(String(beforeReply[i].content || '')) === expectedUserText
    ) {
      userIndex = i
      break
    }
  }
  if (userIndex < 0) {
    for (let i = beforeReply.length - 1; i >= 0; i -= 1) {
      if (isUserSource(beforeReply[i])) {
        userIndex = i
        break
      }
    }
  }
  if (userIndex < 0) return {}

  const previousAssistant = beforeReply
    .slice(0, userIndex)
    .reverse()
    .find(
      (message) =>
        message.role === 'assistant' &&
        message.meta?.hideFromUi !== true &&
        !/^\s*\[APP\]/i.test(String(message.content || ''))
    )
  return {
    ...(beforeReply[userIndex].id ? { userMessageId: beforeReply[userIndex].id } : {}),
    ...(previousAssistant?.content
      ? { previousAssistantText: previousAssistant.content }
      : {})
  }
}

function toSettingsUserMemory(memory: UserMemory): NonNullable<Settings['userMemory']> {
  return {
    ...memory,
    facts: memory.facts || [],
    nicknames: memory.nicknames || [],
    avatarScenes: memory.avatarScenes || [],
    goals: memory.goals || [],
    likes: memory.likes || [],
    favorites: memory.favorites || [],
    dislikes: memory.dislikes || [],
    standingInstructions: memory.standingInstructions || []
  }
}

function persistedMemoryContainsPatch(
  expected: UserMemory,
  patch: Partial<ExtractedFacts>,
  sourceRef?: MemorySourceReference
): boolean {
  try {
    const raw = localStorage.getItem('kawaii-settings-v2')
    if (!raw) return false
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return false
    const root = parsed as Record<string, unknown>
    const state =
      root.state && typeof root.state === 'object'
        ? (root.state as Record<string, unknown>)
        : root
    const settings =
      state.settings && typeof state.settings === 'object'
        ? (state.settings as Record<string, unknown>)
        : null
    const saved =
      settings?.userMemory && typeof settings.userMemory === 'object'
        ? (settings.userMemory as Record<string, unknown>)
        : null
    if (!saved) return false
    for (const field of [
      'userName',
      'preferredName',
      'appearanceNotes',
      'currentFocus'
    ] as const) {
      if (patch[field] && saved[field] !== expected[field]) return false
    }
    for (const field of [
      'facts',
      'standingInstructions',
      'goals',
      'likes',
      'favorites',
      'dislikes'
    ] as const) {
      const expectedValues = patch[field]
      if (!expectedValues?.length) continue
      const savedValues = Array.isArray(saved[field]) ? (saved[field] as unknown[]) : []
      if (expectedValues.some((value) => !savedValues.includes(value))) return false
    }
    if (patch.people?.length) {
      const savedPeople = Array.isArray(saved.people) ? saved.people : []
      if (
        patch.people.some(
          (person) =>
            !savedPeople.some(
              (stored) =>
                stored &&
                typeof stored === 'object' &&
                (stored as { name?: unknown }).name === person.name
            )
        )
      ) {
        return false
      }
    }
    if (sourceRef) {
      const expectedEntries = (expected.factEntries || []).filter(
        (entry) => JSON.stringify(entry.sourceRef) === JSON.stringify(sourceRef)
      )
      const savedEntries = Array.isArray(saved.factEntries) ? saved.factEntries : []
      if (
        expectedEntries.some(
          (entry) =>
            !savedEntries.some(
              (stored) =>
                stored &&
                typeof stored === 'object' &&
                (stored as { id?: unknown }).id === entry.id &&
                (stored as { text?: unknown }).text === entry.text &&
                JSON.stringify((stored as { sourceRef?: unknown }).sourceRef) ===
                  JSON.stringify(sourceRef)
            )
        )
      ) {
        return false
      }
    }
    return true
  } catch {
    return false
  }
}

function rememberCompletedTurn(turnKey: string): void {
  completedTurns.add(turnKey)
  if (completedTurns.size > MAX_COMPLETED_TURNS) {
    const oldest = completedTurns.values().next().value
    if (oldest) completedTurns.delete(oldest)
  }
}

function semanticMemorySnapshot(memory: UserMemory | null | undefined): string {
  const semanticMemory = { ...(memory || {}) }
  delete semanticMemory.updatedAt
  delete semanticMemory.lastRecalledAt
  return JSON.stringify(semanticMemory)
}

async function fingerprintMemory(memory: UserMemory | null | undefined): Promise<string | null> {
  try {
    const subtle = globalThis.crypto?.subtle
    if (!subtle) return null
    const bytes = new TextEncoder().encode(semanticMemorySnapshot(memory))
    const digest = await subtle.digest('SHA-256', bytes)
    return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('')
  } catch {
    return null
  }
}

function readPendingReviewRecords(): PendingReviewRecord[] {
  try {
    const raw = localStorage.getItem(PENDING_REVIEW_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) throw new Error('queue-not-array')
    return parsed.filter((record): record is PendingReviewRecord => {
      if (!record || typeof record !== 'object') return false
      const item = record as Record<string, unknown>
      return (
        typeof item.conversationId === 'string' &&
        item.conversationId.length > 0 &&
        item.conversationId.length <= 512 &&
        typeof item.assistantId === 'string' &&
        item.assistantId.length > 0 &&
        item.assistantId.length <= 512 &&
        typeof item.userMessageId === 'string' &&
        item.userMessageId.length > 0 &&
        item.userMessageId.length <= 512 &&
        typeof item.memoryFingerprint === 'string' &&
        /^[a-f0-9]{64}$/i.test(item.memoryFingerprint) &&
        typeof item.enqueuedAt === 'number' &&
        Number.isFinite(item.enqueuedAt) &&
        typeof item.attempts === 'number' &&
        Number.isInteger(item.attempts) &&
        item.attempts >= 0 &&
        item.attempts < MAX_REVIEW_ATTEMPTS &&
        typeof item.nextAttemptAt === 'number' &&
        Number.isFinite(item.nextAttemptAt)
      )
    })
  } catch (error) {
    console.warn('[user-memory] llm-review queue read failed', {
      errorName: error instanceof Error ? error.name : 'unknown'
    })
    return []
  }
}

function writePendingReviewRecords(records: PendingReviewRecord[]): boolean {
  try {
    if (records.length) {
      localStorage.setItem(PENDING_REVIEW_STORAGE_KEY, JSON.stringify(records))
    } else {
      localStorage.removeItem(PENDING_REVIEW_STORAGE_KEY)
    }
    return true
  } catch (error) {
    console.warn('[user-memory] llm-review queue write failed', {
      errorName: error instanceof Error ? error.name : 'unknown'
    })
    return false
  }
}

function upsertPendingReviewRecord(
  args: UserMemoryReviewArgs,
  memoryFingerprint: string
): void {
  if (!args.userMessageId) return
  const records = readPendingReviewRecords()
  const existing = records.find(
    (record) =>
      record.conversationId === args.convId && record.assistantId === args.assistantId
  )
  if (existing?.memoryFingerprint === memoryFingerprint) return
  const updated = records.filter(
    (record) =>
      record.conversationId !== args.convId || record.assistantId !== args.assistantId
  )
  updated.push({
    conversationId: args.convId,
    assistantId: args.assistantId,
    userMessageId: args.userMessageId,
    memoryFingerprint,
    enqueuedAt: existing?.enqueuedAt || Date.now(),
    attempts: existing?.attempts || 0,
    nextAttemptAt: existing?.nextAttemptAt || Date.now()
  })
  const capped = updated.slice(-MAX_PENDING_TURNS)
  if (capped.length < updated.length) {
    console.warn('[user-memory] llm-review outcome', {
      status: 'pending-capacity',
      evicted: updated.length - capped.length
    })
  }
  writePendingReviewRecords(capped)
}

function finishPendingReviewRecord(
  args: UserMemoryReviewArgs,
  success: boolean
): void {
  const records = readPendingReviewRecords()
  const record = records.find(
    (item) =>
      item.conversationId === args.convId && item.assistantId === args.assistantId
  )
  if (!record) return
  const remaining = records.filter((item) => item !== record)
  if (success) {
    writePendingReviewRecords(remaining)
    return
  }

  const attempts = record.attempts + 1
  if (attempts >= MAX_REVIEW_ATTEMPTS) {
    writePendingReviewRecords(remaining)
    console.warn('[user-memory] llm-review outcome', {
      status: 'retry-limit',
      conversationId: args.convId,
      assistantId: args.assistantId,
      attempts
    })
    return
  }
  const delay = Math.min(REVIEW_RETRY_BASE_MS * 2 ** (attempts - 1), REVIEW_RETRY_MAX_MS)
  writePendingReviewRecords([
    ...remaining,
    { ...record, attempts, nextAttemptAt: Date.now() + delay }
  ])
}

function patchCounts(patch: Partial<ExtractedFacts>): Record<string, number> {
  return {
    facts: patch.facts?.length || 0,
    standingInstructions: patch.standingInstructions?.length || 0,
    userName: patch.userName ? 1 : 0,
    preferredName: patch.preferredName ? 1 : 0,
    likes: patch.likes?.length || 0,
    dislikes: patch.dislikes?.length || 0,
    favorites: patch.favorites?.length || 0,
    goals: patch.goals?.length || 0,
    people: patch.people?.length || 0,
    appearanceNotes: patch.appearanceNotes ? 1 : 0
  }
}

async function reviewPendingTurn(turnKey: string, task: ReviewTask): Promise<void> {
  if (completedTurns.has(turnKey) || scheduledTurns.has(turnKey)) return
  scheduledTurns.add(turnKey)
  let status = 'provider-error'
  let shouldComplete = false
  let writeAttempted = false
  let loggedPatch: Partial<ExtractedFacts> = {}
  try {
    if (
      semanticMemorySnapshot(useSettingsStore.getState().settings.userMemory) !==
      task.memorySnapshot
    ) {
      status = 'memory-conflict'
      shouldComplete = true
      return
    }

    for (let attempt = 0; isChatBusy() && attempt < 30; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 2_000))
    }
    if (isChatBusy()) {
      status = 'busy-timeout'
      return
    }

    const before = useSettingsStore.getState().settings
    if (semanticMemorySnapshot(before.userMemory) !== task.memorySnapshot) {
      status = 'memory-conflict'
      shouldComplete = true
      return
    }
    const model = String(before.localModel || '').trim()
    if (!model) {
      status = 'model-unavailable'
      return
    }
    const openAIUrl = String(before.localOpenAIBaseUrl || '').trim()
    const ollamaUrl = String(before.localBaseUrl || '').trim()
    if (!openAIUrl && !ollamaUrl) {
      status = 'endpoint-unavailable'
      return
    }

    const { OpenAICompatibleProvider, OllamaProvider } = await import('@core/providers')
    const provider = openAIUrl
      ? new OpenAICompatibleProvider({
          id: 'user-memory-reviewer',
          displayName: 'User memory reviewer',
          baseUrl: openAIUrl,
          timeoutMs: 45_000
        })
      : new OllamaProvider({ baseUrl: ollamaUrl, timeoutMs: 45_000 })

    const result = await provider.chat({
      model,
      messages: buildUserMemoryExtractMessages(task.args.userText, task.args.previousAssistantText),
      temperature: 0.1,
      maxTokens: 240
    })
    const proposedPatch = sanitizeUserMemoryExtract(
      parseUserMemoryExtractJson(result.content),
      task.args.userText
    )
    const current = useSettingsStore.getState().settings.userMemory
    if (semanticMemorySnapshot(current) !== task.memorySnapshot) {
      status = 'memory-conflict'
      shouldComplete = true
      return
    }
    const patch = filterKnownUserMemoryPatch(proposedPatch, current)
    const hasProposal = Object.values(proposedPatch).some((value) =>
      Array.isArray(value) ? value.length > 0 : Boolean(value)
    )
    if (!hasProposal) {
      status = 'no-new-memory'
      shouldComplete = true
      return
    }
    const hasPatch = Object.values(patch).some((value) =>
      Array.isArray(value) ? value.length > 0 : Boolean(value)
    )
    if (!hasPatch) {
      if (persistedMemoryContainsPatch(current || {}, proposedPatch)) {
        status = 'no-new-memory'
        shouldComplete = true
      } else {
        status = 'readback-mismatch'
      }
      return
    }

    loggedPatch = patch
    const sourceRef: MemorySourceReference = {
      kind: 'conversation',
      conversationId: task.args.convId,
      ...(task.args.userMessageId ? { messageId: task.args.userMessageId } : {})
    }
    const next = mergeUserMemory(current, patch, sourceRef)
    writeAttempted = true
    useSettingsStore.getState().update({ userMemory: toSettingsUserMemory(next) })
    if (!persistedMemoryContainsPatch(next, patch, sourceRef)) {
      status = 'readback-mismatch'
      recordMemoryWrite({
        side: 'user',
        reason: 'llm-review',
        fields: patchCounts(patch),
        persistOk: false,
        error: status,
        conversationId: task.args.convId
      })
      return
    }
    status = 'persisted'
    shouldComplete = true
    recordMemoryWrite({
      side: 'user',
      reason: 'llm-review',
      fields: patchCounts(patch),
      persistOk: true,
      conversationId: task.args.convId
    })
  } catch (error) {
    status = writeAttempted ? 'write-error' : 'provider-error'
    if (writeAttempted) {
      recordMemoryWrite({
        side: 'user',
        reason: 'llm-review',
        fields: patchCounts(loggedPatch),
        persistOk: false,
        error: status,
        conversationId: task.args.convId
      })
    }
    console.warn('[user-memory] llm-review failed', {
      status,
      errorName: error instanceof Error ? error.name : 'unknown'
    })
  } finally {
    scheduledTurns.delete(turnKey)
    if (shouldComplete) {
      pendingTurns.delete(turnKey)
      rememberCompletedTurn(turnKey)
      finishPendingReviewRecord(task.args, true)
    } else {
      pendingTurns.delete(turnKey)
      pendingTurns.set(turnKey, task)
      finishPendingReviewRecord(task.args, false)
    }
    console.info('[user-memory] llm-review outcome', {
      status,
      conversationId: task.args.convId,
      assistantId: task.args.assistantId,
      counts: patchCounts(loggedPatch)
    })
  }
}

export async function scheduleUserMemoryLlmReview(args: UserMemoryReviewArgs): Promise<void> {
  const text = String(args.userText || '').trim()
  const turnKey = `${args.convId}:${args.assistantId}`
  if (
    !shouldReviewUserMemoryText(text) ||
    completedTurns.has(turnKey) ||
    scheduledTurns.has(turnKey)
  ) {
    return
  }

  const existingTask = pendingTurns.get(turnKey)
  if (!existingTask && pendingTurns.size >= MAX_PENDING_TURNS) {
    const oldest = [...pendingTurns.keys()].find((key) => !scheduledTurns.has(key))
    if (oldest) {
      pendingTurns.delete(oldest)
      console.warn('[user-memory] llm-review outcome', { status: 'pending-capacity' })
    } else {
      console.warn('[user-memory] llm-review outcome', { status: 'pending-capacity' })
      return
    }
  }
  const task = existingTask || {
    args: { ...args, userText: text },
    memorySnapshot: semanticMemorySnapshot(useSettingsStore.getState().settings.userMemory),
    memoryFingerprint: args.userMessageId
      ? (await fingerprintMemory(useSettingsStore.getState().settings.userMemory)) || ''
      : ''
  }
  if (!task.memoryFingerprint && args.userMessageId) {
    console.warn('[user-memory] llm-review queue not durable; memory fingerprint unavailable')
  }
  if (!existingTask && task.memoryFingerprint) {
    upsertPendingReviewRecord(task.args, task.memoryFingerprint)
  }
  pendingTurns.set(turnKey, task)

  const previousPendingKey = [...pendingTurns.keys()].find(
    (key) => key !== turnKey && !scheduledTurns.has(key) && !completedTurns.has(key)
  )
  await reviewPendingTurn(turnKey, task)
  if (previousPendingKey) {
    const previousTask = pendingTurns.get(previousPendingKey)
    if (previousTask) await reviewPendingTurn(previousPendingKey, previousTask)
  }
}

async function restorePendingReview(record: PendingReviewRecord): Promise<void> {
  const memory = useSettingsStore.getState().settings.userMemory
  const fingerprint = await fingerprintMemory(memory)
  if (!fingerprint || fingerprint !== record.memoryFingerprint) {
    finishPendingReviewRecord(
      {
        convId: record.conversationId,
        assistantId: record.assistantId,
        userMessageId: record.userMessageId,
        userText: ''
      },
      true
    )
    console.info('[user-memory] llm-review outcome', {
      status: fingerprint ? 'memory-conflict' : 'fingerprint-unavailable',
      conversationId: record.conversationId,
      assistantId: record.assistantId
    })
    return
  }

  const { loadConversationFromDisk, hydrateConversationIfNeeded } = await import('./chatDiskSpill')
  const partial = useChatStore
    .getState()
    .conversations.find((conversation) => conversation.id === record.conversationId)
  const conversation = partial
    ? await hydrateConversationIfNeeded(partial)
    : await loadConversationFromDisk(record.conversationId)
  if (!conversation) {
    console.warn('[user-memory] llm-review outcome', {
      status: 'source-conversation-missing',
      conversationId: record.conversationId,
      assistantId: record.assistantId
    })
    finishPendingReviewRecord(
      {
        convId: record.conversationId,
        assistantId: record.assistantId,
        userMessageId: record.userMessageId,
        userText: ''
      },
      true
    )
    return
  }

  const userMessage = conversation.messages.find(
    (message) => message.id === record.userMessageId && message.role === 'user'
  )
  const assistantMessage = conversation.messages.find(
    (message) => message.id === record.assistantId && message.role === 'assistant'
  )
  if (
    !userMessage ||
    !assistantMessage ||
    !shouldReviewUserMemoryText(String(userMessage.content || '')) ||
    userMessage.meta?.hideFromUi === true ||
    String(userMessage.content || '').trim().startsWith('[APP]')
  ) {
    console.warn('[user-memory] llm-review outcome', {
      status: 'source-message-missing',
      conversationId: record.conversationId,
      assistantId: record.assistantId
    })
    finishPendingReviewRecord(
      {
        convId: record.conversationId,
        assistantId: record.assistantId,
        userMessageId: record.userMessageId,
        userText: ''
      },
      true
    )
    return
  }

  const context = findUserMemoryReviewContext(
    conversation.messages,
    record.assistantId,
    userMessage.content
  )
  await scheduleUserMemoryLlmReview({
    convId: record.conversationId,
    assistantId: record.assistantId,
    userMessageId: record.userMessageId,
    userText: userMessage.content,
    ...context
  })
}

export async function retryPersistedUserMemoryReviews(): Promise<void> {
  if (drainingPersistedReviews || isChatBusy()) return
  drainingPersistedReviews = true
  try {
    const now = Date.now()
    const records = readPendingReviewRecords()
    const valid = records.filter((record) => {
      const notExpired = now - record.enqueuedAt <= REVIEW_RECORD_TTL_MS
      if (!notExpired) {
        console.info('[user-memory] llm-review outcome', {
          status: 'retry-expired',
          conversationId: record.conversationId,
          assistantId: record.assistantId
        })
        finishPendingReviewRecord(
          {
            convId: record.conversationId,
            assistantId: record.assistantId,
            userMessageId: record.userMessageId,
            userText: ''
          },
          true
        )
      }
      return notExpired
    })
    const due = valid
      .filter((record) => record.nextAttemptAt <= now)
      .slice(0, 1)
    for (const record of due) {
      await restorePendingReview(record)
      if (isChatBusy()) break
    }
  } finally {
    drainingPersistedReviews = false
  }
}

export function startUserMemoryReviewRuntime(opts?: { scanIntervalMs?: number }): () => void {
  stopUserMemoryReviewRuntime()
  const interval = Math.max(5_000, opts?.scanIntervalMs || 30_000)
  void retryPersistedUserMemoryReviews()
  reviewRuntimeTimer = setInterval(() => {
    void retryPersistedUserMemoryReviews()
  }, interval)
  return stopUserMemoryReviewRuntime
}

export function stopUserMemoryReviewRuntime(): void {
  if (reviewRuntimeTimer) {
    clearInterval(reviewRuntimeTimer)
    reviewRuntimeTimer = null
  }
}
