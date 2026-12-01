import { describe, it, expect } from 'vitest'
import {
  applyM1Collect,
  applyM1Forget,
  emptyM1Settings,
  runM1RestartScenario,
  simulateSettingsRestart
} from './memory-m1-restart-harness'
import { createAssistantMemoryTurnReceipt } from './assistant-memory-idempotency'

describe('M1 restart / readback harness', () => {
  it('blocks duplicate collect after settings restart (same turn receipt)', () => {
    const sc = runM1RestartScenario()
    expect(sc.afterFirst.assistantMemory.likes).toContain('café de olla')
    expect(sc.afterFirst.assistantMemoryTurnReceipts.length).toBeGreaterThan(0)
    expect(sc.afterRestart.assistantMemoryTurnReceipts).toEqual(
      sc.afterFirst.assistantMemoryTurnReceipts
    )
    expect(sc.secondCollect.applied).toBe(false)
    expect(sc.secondCollect.reason).toMatch(/duplicate|already|receipt/i)
    expect(sc.secondCollect.settings.assistantMemory.likes).not.toContain('duplicado-no-debe')
  })

  it('forget survives restart and blocks late collect of same receipt', () => {
    const sc = runM1RestartScenario()
    const receipt = createAssistantMemoryTurnReceipt('conv-1', 'asst-2')
    expect(sc.afterForgetRestart.assistantMemoryForgottenReceipts).toContain(receipt)
    expect(sc.afterForgetRestart.assistantMemory.likes).not.toContain('café de olla')
    expect(sc.lateCollectAfterForget.applied).toBe(false)
    expect(sc.lateCollectAfterForget.settings.assistantMemory.likes).not.toContain('no-reinsert')
  })

  it('failPersist does not mark receipt; retry can write once', () => {
    let s = emptyM1Settings()
    const failed = applyM1Collect(s, {
      conversationId: 'c',
      assistantTurnId: 't1',
      likes: ['x'],
      failPersist: true
    })
    expect(failed.persistOk).toBe(false)
    expect(failed.settings.assistantMemoryTurnReceipts).toHaveLength(0)
    const ok = applyM1Collect(failed.settings, {
      conversationId: 'c',
      assistantTurnId: 't1',
      likes: ['x']
    })
    expect(ok.applied).toBe(true)
    expect(ok.persistOk).toBe(true)
    expect(ok.settings.assistantMemory.likes).toContain('x')
  })

  it('crash after memory before receipt allows durable retry of same turn', () => {
    let s = emptyM1Settings()
    const crashed = applyM1Collect(s, {
      conversationId: 'c',
      assistantTurnId: 't2',
      likes: ['volatile'],
      crashAfterMemoryBeforeReceipt: true
    })
    expect(crashed.persistOk).toBe(false)
    expect(crashed.settings.assistantMemoryTurnReceipts).toHaveLength(0)
    // After restart only durable slice matters — simulate lost volatile memory
    s = simulateSettingsRestart(emptyM1Settings())
    const retry = applyM1Collect(s, {
      conversationId: 'c',
      assistantTurnId: 't2',
      likes: ['volatile']
    })
    expect(retry.applied).toBe(true)
    expect(retry.settings.assistantMemoryTurnReceipts.length).toBe(1)
  })

  it('forget then collect different turn still allowed', () => {
    let s = emptyM1Settings()
    s = applyM1Collect(s, {
      conversationId: 'c',
      assistantTurnId: 'a1',
      likes: ['té']
    }).settings
    s = applyM1Forget(s, {
      conversationId: 'c',
      assistantTurnId: 'a1',
      removeLikes: ['té']
    }).settings
    const next = applyM1Collect(s, {
      conversationId: 'c',
      assistantTurnId: 'a3',
      likes: ['chocolate']
    })
    expect(next.applied).toBe(true)
    expect(next.settings.assistantMemory.likes).toContain('chocolate')
  })
})
