/**
 * M1 — Pure restart / readback harness for assistant-memory writes.
 * Simulates: gate → serialize settings → "app restart" → gate again.
 * No Zustand, no localStorage, no Electron.
 */

import {
  appendAssistantMemoryTurnReceipt,
  appendForgottenTurnReceipt,
  createAssistantMemoryTurnReceipt,
  decideMemoryWrite,
  hasAssistantMemoryTurnReceipt,
  isTurnReceiptForgotten,
  simulateMemoryWriteGate,
  type MemoryWriteEvent
} from './assistant-memory-idempotency'

export type M1AssistantMemoryBlob = {
  likes: string[]
  dislikes: string[]
  habits: string[]
  preferredNames: string[]
  updatedAt: number
}

export type M1SettingsBlob = {
  assistantMemory: M1AssistantMemoryBlob
  assistantMemoryTurnReceipts: string[]
  assistantMemoryForgottenReceipts: string[]
}

export function emptyM1Settings(): M1SettingsBlob {
  return {
    assistantMemory: {
      likes: [],
      dislikes: [],
      habits: [],
      preferredNames: [],
      updatedAt: 0
    },
    assistantMemoryTurnReceipts: [],
    assistantMemoryForgottenReceipts: []
  }
}

/** Deep JSON round-trip = process restart that only restores durable settings. */
export function simulateSettingsRestart(settings: M1SettingsBlob): M1SettingsBlob {
  return JSON.parse(JSON.stringify(settings)) as M1SettingsBlob
}

export type M1CollectResult = {
  applied: boolean
  persistOk: boolean
  reason: string
  settings: M1SettingsBlob
}

/**
 * Single durable collect attempt:
 * 1) gate 2) mutate memory 3) append receipt 4) optional fail-before-receipt (crash).
 */
export function applyM1Collect(
  settings: M1SettingsBlob,
  opts: {
    conversationId: string
    assistantTurnId: string
    likes?: string[]
    /** If true, memory mutates but receipt is NOT written (crash between write and receipt). */
    crashAfterMemoryBeforeReceipt?: boolean
    /** If true, nothing is written (disk full simulation). */
    failPersist?: boolean
  }
): M1CollectResult {
  const receipt = createAssistantMemoryTurnReceipt(opts.conversationId, opts.assistantTurnId)
  if (!receipt) {
    return { applied: false, persistOk: false, reason: 'invalid-receipt', settings }
  }

  const event: MemoryWriteEvent = { kind: 'collect', turnReceipt: receipt }
  const decision = decideMemoryWrite(settings.assistantMemoryTurnReceipts, event, {
    forgotten: settings.assistantMemoryForgottenReceipts
  })

  if (!decision.allowWrite) {
    return {
      applied: false,
      persistOk: true,
      reason: decision.reason,
      settings: {
        ...settings,
        assistantMemoryTurnReceipts: decision.receipts,
        assistantMemoryForgottenReceipts: decision.forgotten
      }
    }
  }

  if (opts.failPersist) {
    return {
      applied: false,
      persistOk: false,
      reason: 'persist-failed',
      settings
    }
  }

  const nextMem: M1AssistantMemoryBlob = {
    ...settings.assistantMemory,
    likes: [
      ...settings.assistantMemory.likes,
      ...(opts.likes || []).filter((x) => !settings.assistantMemory.likes.includes(x))
    ].slice(0, 24),
    updatedAt: Date.now()
  }

  if (opts.crashAfterMemoryBeforeReceipt) {
    // Memory changed in volatile state but durable receipt never landed.
    return {
      applied: true,
      persistOk: false,
      reason: 'crash-after-memory-before-receipt',
      settings: {
        ...settings,
        assistantMemory: nextMem
        // receipts unchanged
      }
    }
  }

  const nextReceipts = appendAssistantMemoryTurnReceipt(
    settings.assistantMemoryTurnReceipts,
    receipt
  )
  // Readback: receipt must be present after write
  const readbackOk = hasAssistantMemoryTurnReceipt(nextReceipts, receipt)
  if (!readbackOk) {
    return {
      applied: false,
      persistOk: false,
      reason: 'receipt-readback-failed',
      settings
    }
  }

  return {
    applied: true,
    persistOk: true,
    reason: decision.reason,
    settings: {
      ...settings,
      assistantMemory: nextMem,
      assistantMemoryTurnReceipts: nextReceipts,
      assistantMemoryForgottenReceipts: decision.forgotten
    }
  }
}

export function applyM1Forget(
  settings: M1SettingsBlob,
  opts: { conversationId: string; assistantTurnId: string; removeLikes?: string[] }
): M1CollectResult {
  const receipt = createAssistantMemoryTurnReceipt(opts.conversationId, opts.assistantTurnId)
  if (!receipt) {
    return { applied: false, persistOk: false, reason: 'invalid-receipt', settings }
  }

  // Gate: forget/correct marks the ledger (allowWrite is intentionally false).
  const event: MemoryWriteEvent = { kind: 'forget', turnReceipt: receipt }
  const decision = decideMemoryWrite(settings.assistantMemoryTurnReceipts, event, {
    forgotten: settings.assistantMemoryForgottenReceipts
  })

  const remove = new Set((opts.removeLikes || []).map((x) => x.toLowerCase()))
  const nextMem: M1AssistantMemoryBlob = {
    ...settings.assistantMemory,
    likes: settings.assistantMemory.likes.filter((x) => !remove.has(x.toLowerCase())),
    updatedAt: Date.now()
  }

  const forgotten = decision.forgotten.length
    ? decision.forgotten
    : appendForgottenTurnReceipt(settings.assistantMemoryForgottenReceipts, receipt)

  return {
    applied: true,
    persistOk: isTurnReceiptForgotten(forgotten, receipt),
    reason: decision.reason || 'forgotten',
    settings: {
      ...settings,
      assistantMemory: nextMem,
      // Receipts after forget: gate may drop the receipt from "written" set
      assistantMemoryTurnReceipts: decision.receipts,
      assistantMemoryForgottenReceipts: forgotten
    }
  }
}

/** Full scenario helper used by tests. */
export function runM1RestartScenario(): {
  afterFirst: M1SettingsBlob
  afterRestart: M1SettingsBlob
  secondCollect: M1CollectResult
  afterForgetRestart: M1SettingsBlob
  lateCollectAfterForget: M1CollectResult
} {
  let s = emptyM1Settings()
  const first = applyM1Collect(s, {
    conversationId: 'conv-1',
    assistantTurnId: 'asst-1',
    likes: ['café de olla']
  })
  s = first.settings
  const afterRestart = simulateSettingsRestart(s)
  const secondCollect = applyM1Collect(afterRestart, {
    conversationId: 'conv-1',
    assistantTurnId: 'asst-1',
    likes: ['duplicado-no-debe']
  })
  // New turn forget
  const forget = applyM1Forget(secondCollect.settings, {
    conversationId: 'conv-1',
    assistantTurnId: 'asst-2',
    removeLikes: ['café de olla']
  })
  const afterForgetRestart = simulateSettingsRestart(forget.settings)
  const lateCollectAfterForget = applyM1Collect(afterForgetRestart, {
    conversationId: 'conv-1',
    assistantTurnId: 'asst-2',
    likes: ['no-reinsert']
  })
  return {
    afterFirst: first.settings,
    afterRestart,
    secondCollect,
    afterForgetRestart,
    lateCollectAfterForget
  }
}

/** Gate composition smoke (re-exports simulateMemoryWriteGate path). */
export function simulateM1GateSequence(
  events: MemoryWriteEvent[]
): ReturnType<typeof simulateMemoryWriteGate> {
  return simulateMemoryWriteGate(events)
}
