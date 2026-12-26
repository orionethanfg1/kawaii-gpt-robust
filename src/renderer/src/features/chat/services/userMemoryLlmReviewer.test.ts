import { beforeEach, describe, expect, it, vi } from 'vitest'

type ChatRequest = {
  model: string
  messages: Array<{ role: 'system' | 'user'; content: string }>
  temperature: number
  maxTokens: number
}

type FakeSettings = {
  localModel?: string
  localBaseUrl?: string
  localOpenAIBaseUrl?: string
  userMemory?: Record<string, unknown>
}

const fake = vi.hoisted(() => {
  const state: {
    settings: FakeSettings
    busy: boolean
    conversations: Array<Record<string, unknown>>
    diskConversation: Record<string, unknown> | null
  } = {
    settings: {
      localModel: 'test-model',
      localBaseUrl: '',
      localOpenAIBaseUrl: 'http://127.0.0.1:1234/v1',
      userMemory: { facts: [], likes: [] }
    },
    busy: false,
    conversations: [] as Array<Record<string, unknown>>,
    diskConversation: null as Record<string, unknown> | null
  }
  return {
    state,
    chat: async (_request: ChatRequest): Promise<{ content: string }> => ({ content: '{}' }),
    update(patch: Record<string, unknown>) {
      state.settings = { ...state.settings, ...patch }
      localStorage.setItem(
        'kawaii-settings-v2',
        JSON.stringify({ state: { settings: state.settings } })
      )
    }
  }
})

vi.mock('@shared/lib/stores/settingsStore', () => ({
  useSettingsStore: {
    getState: () => ({
      settings: fake.state.settings,
      update: fake.update
    })
  }
}))

vi.mock('@shared/lib/stores/chatStore', () => ({
  useChatStore: {
    getState: () => ({ conversations: fake.state.conversations })
  }
}))

vi.mock('./chatDiskSpill', () => ({
  loadConversationFromDisk: async () => fake.state.diskConversation,
  hydrateConversationIfNeeded: async (conversation: unknown) =>
    fake.state.diskConversation || conversation
}))

vi.mock('./chatBusy', () => ({
  isChatBusy: () => fake.state.busy
}))

vi.mock('@core/providers', () => {
  class TestProvider {
    constructor(_options?: Record<string, unknown>) {}
    chat(request: ChatRequest): Promise<{ content: string }> {
      return fake.chat(request)
    }
  }
  return {
    OpenAICompatibleProvider: TestProvider,
    OllamaProvider: TestProvider
  }
})

function installStorage(): void {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) || null,
    setItem: (key: string, value: string) => data.set(key, String(value)),
    removeItem: (key: string) => data.delete(key)
  })
}

const turn = {
  convId: 'conversation-1',
  assistantId: 'assistant-2',
  userMessageId: 'user-2',
  userText: 'Me gusta el café de olla.'
}

describe('user memory LLM reviewer runtime', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.useRealTimers()
    installStorage()
    fake.state.busy = false
    fake.state.conversations = []
    fake.state.diskConversation = null
    fake.state.settings = {
      localModel: 'test-model',
      localBaseUrl: '',
      localOpenAIBaseUrl: 'http://127.0.0.1:1234/v1',
      userMemory: { facts: [], likes: [] }
    }
    fake.chat = async () => ({ content: '{}' })
  })

  it('retries the same turn after the model becomes available', async () => {
    const { scheduleUserMemoryLlmReview } = await import('./userMemoryLlmReviewer')
    const chat = vi.fn(async (_request: ChatRequest) => ({
      content: '{"likes":["café de olla"]}'
    }))
    fake.state.settings.localModel = ''
    fake.chat = chat

    await scheduleUserMemoryLlmReview(turn)
    expect(chat).not.toHaveBeenCalled()

    fake.state.settings.localModel = 'test-model'
    await scheduleUserMemoryLlmReview(turn)

    expect(chat).toHaveBeenCalledTimes(1)
    expect(fake.state.settings.userMemory?.likes).toEqual(['café de olla'])
  })

  it('does not complete a failed provider attempt and can retry it', async () => {
    const { scheduleUserMemoryLlmReview } = await import('./userMemoryLlmReviewer')
    const chat = vi
      .fn(async (_request: ChatRequest) => ({ content: '{"likes":["café de olla"]}' }))
      .mockRejectedValueOnce(new Error('temporary provider failure'))
    fake.chat = chat

    await scheduleUserMemoryLlmReview(turn)
    await scheduleUserMemoryLlmReview(turn)

    expect(chat).toHaveBeenCalledTimes(2)
    expect(fake.state.settings.userMemory?.likes).toEqual(['café de olla'])
  })

  it('retries one earlier pending turn when another turn completes', async () => {
    const { scheduleUserMemoryLlmReview } = await import('./userMemoryLlmReviewer')
    let calls = 0
    fake.chat = async (request) => {
      calls += 1
      if (calls === 1) throw new Error('temporary provider failure')
      if (request.messages[1].content.includes('té verde')) return { content: '{}' }
      return { content: '{"likes":["café de olla"]}' }
    }

    await scheduleUserMemoryLlmReview(turn)
    await scheduleUserMemoryLlmReview({
      ...turn,
      assistantId: 'assistant-3',
      userMessageId: 'user-3',
      userText: 'Me gusta el té verde.'
    })

    expect(calls).toBe(3)
    expect(fake.state.settings.userMemory?.likes).toEqual(['café de olla'])
  })

  it('retries after the chat-busy wait expires', async () => {
    const { scheduleUserMemoryLlmReview } = await import('./userMemoryLlmReviewer')
    const chat = vi.fn(async () => ({ content: '{"likes":["café de olla"]}' }))
    fake.chat = chat
    fake.state.busy = true
    vi.useFakeTimers()

    const firstAttempt = scheduleUserMemoryLlmReview({ ...turn, userMessageId: undefined })
    await vi.runAllTimersAsync()
    await firstAttempt
    expect(chat).not.toHaveBeenCalled()

    fake.state.busy = false
    await scheduleUserMemoryLlmReview({ ...turn, userMessageId: undefined })
    expect(chat).toHaveBeenCalledTimes(1)
  })

  it('does not overwrite memory changed during extraction', async () => {
    const { scheduleUserMemoryLlmReview } = await import('./userMemoryLlmReviewer')
    const chat = vi.fn(async () => {
      fake.update({ userMemory: { facts: ['corrección concurrente'], likes: [] } })
      return { content: '{"likes":["café de olla"]}' }
    })
    fake.chat = chat

    await scheduleUserMemoryLlmReview(turn)
    await scheduleUserMemoryLlmReview(turn)

    expect(chat).toHaveBeenCalledTimes(1)
    expect(fake.state.settings.userMemory).toEqual({
      facts: ['corrección concurrente'],
      likes: []
    })
  })

  it('stores the source message and prior assistant context without logging chat text', async () => {
    const { scheduleUserMemoryLlmReview, findUserMemoryReviewContext } = await import(
      './userMemoryLlmReviewer'
    )
    const context = findUserMemoryReviewContext(
      [
        { id: 'assistant-1', role: 'assistant', content: 'Hablábamos de bebidas.' },
        { id: 'user-2', role: 'user', content: turn.userText },
        {
          id: 'app-continuation',
          role: 'user',
          content: '[APP] sigue leyendo el documento',
          meta: { kind: 'app-doc-continue' }
        },
        { id: 'assistant-2', role: 'assistant', content: 'Qué rico.' }
      ],
      turn.assistantId,
      turn.userText
    )
    expect(context.userMessageId).toBe(turn.userMessageId)
    const chat = vi.fn(async (_request: ChatRequest) => ({
      content: '{"likes":["café de olla"]}'
    }))
    fake.chat = chat

    await scheduleUserMemoryLlmReview({ ...turn, ...context })

    expect(chat.mock.calls[0][0].messages[1].content).toContain('Hablábamos de bebidas.')
    const saved = JSON.parse(localStorage.getItem('kawaii-settings-v2') || '{}')
      .state.settings.userMemory
    expect(saved.factEntries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: 'café de olla',
          sourceRef: {
            kind: 'conversation',
            conversationId: turn.convId,
            messageId: turn.userMessageId
          }
        })
      ])
    )
    const { getLastMemoryWrite } = await import('@core/conversation/memory-write-log')
    const log = getLastMemoryWrite('user')
    expect(log?.reason).toBe('llm-review')
    expect(log?.samples).toBeUndefined()
    expect(log?.conversationId).toBe(turn.convId)
  })

  it('resumes a failed review after module restart using only stored message references', async () => {
    const { scheduleUserMemoryLlmReview } = await import('./userMemoryLlmReviewer')
    fake.chat = async () => {
      throw new Error('temporary provider failure')
    }

    await scheduleUserMemoryLlmReview(turn)
    const queueKey = 'kawaii-user-memory-review-queue-v1'
    const queued = JSON.parse(localStorage.getItem(queueKey) || '[]')
    expect(queued).toHaveLength(1)
    expect(JSON.stringify(queued)).not.toContain(turn.userText)
    expect(queued[0]).toMatchObject({
      conversationId: turn.convId,
      assistantId: turn.assistantId,
      userMessageId: turn.userMessageId,
      attempts: 1
    })

    queued[0].nextAttemptAt = 0
    localStorage.setItem(queueKey, JSON.stringify(queued))
    fake.state.diskConversation = {
      id: turn.convId,
      messages: [
        { id: turn.userMessageId, role: 'user', content: turn.userText },
        { id: turn.assistantId, role: 'assistant', content: 'Tiene un sabor muy particular.' }
      ]
    }
    fake.state.settings.userMemory = {
      ...fake.state.settings.userMemory,
      updatedAt: 123,
      lastRecalledAt: 456
    }
    vi.resetModules()
    fake.chat = async () => ({ content: '{"likes":["café de olla"]}' })

    const { retryPersistedUserMemoryReviews } = await import('./userMemoryLlmReviewer')
    await retryPersistedUserMemoryReviews()

    expect(fake.state.settings.userMemory?.likes).toEqual(['café de olla'])
    expect(localStorage.getItem(queueKey)).toBeNull()
  })
})
