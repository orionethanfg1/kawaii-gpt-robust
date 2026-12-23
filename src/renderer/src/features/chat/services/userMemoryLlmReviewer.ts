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
import { isChatBusy } from './chatBusy'

const scheduledTurns = new Set<string>()
const completedTurns = new Set<string>()
type ReviewTask = {
  args: UserMemoryReviewArgs
  memorySnapshot: string
}
const pendingTurns = new Map<string, ReviewTask>()
const MAX_COMPLETED_TURNS = 500
const MAX_PENDING_TURNS = 40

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
  const isUserSource = (message: ReviewMessage) =>
    message.role === 'user' &&
    message.meta?.hideFromUi !== true &&
    !message.meta?.kind?.startsWith('app-') &&
    !/^\s*\[APP\]/i.test(String(message.content || ''))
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
    if (JSON.stringify(useSettingsStore.getState().settings.userMemory || null) !== task.memorySnapshot) {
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
    if (JSON.stringify(before.userMemory || null) !== task.memorySnapshot) {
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
    if (JSON.stringify(current || null) !== task.memorySnapshot) {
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
    } else {
      pendingTurns.delete(turnKey)
      pendingTurns.set(turnKey, task)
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
    memorySnapshot: JSON.stringify(useSettingsStore.getState().settings.userMemory || null)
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
