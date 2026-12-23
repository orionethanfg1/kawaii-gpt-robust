import { describe, expect, it } from 'vitest'
import {
  createDefaultInitiativeSchedulerState,
  getInitiativeLocalDayKey,
  parseInitiativeSchedulerState,
  reconcilePendingInitiativeAttempt
} from './initiative-scheduler-state'

describe('initiative scheduler state', () => {
  it('creates and validates a versioned default state', () => {
    const now = new Date(2025, 3, 5, 12).getTime()
    const state = createDefaultInitiativeSchedulerState(now)

    expect(state.dailyDate).toBe('2025-04-05')
    expect(parseInitiativeSchedulerState(state)).toEqual({ ok: true, state })
    expect(parseInitiativeSchedulerState({ ...state, revision: -1 })).toEqual({
      ok: false,
      errorCode: 'invalid-state'
    })
  })

  it('reconciles a message persisted before scheduler state was committed', () => {
    const now = new Date(2025, 3, 5, 12).getTime()
    const state = {
      ...createDefaultInitiativeSchedulerState(now),
      ignoredCount: 2,
      pendingAttempt: {
        id: 'attempt-1',
        conversationId: 'conversation-1',
        startedAt: now - 1000,
        leaseExpiresAt: now + 60_000
      }
    }

    const reconciled = reconcilePendingInitiativeAttempt(
      state,
      [{ createdAt: now, meta: { initiativeAttemptId: 'attempt-1' } }],
      now
    )

    expect(reconciled.outcome).toBe('delivered')
    expect(reconciled.state).toMatchObject({
      ignoredCount: 3,
      dailyDate: getInitiativeLocalDayKey(now),
      dailyCount: 1,
      lastInitiativeSentAt: now,
      pendingAttempt: null
    })
  })

  it('waits for an unexpired lease when no delivered message exists', () => {
    const now = 1000
    const state = {
      ...createDefaultInitiativeSchedulerState(now),
      pendingAttempt: {
        id: 'attempt-2',
        conversationId: 'conversation-1',
        startedAt: now,
        leaseExpiresAt: now + 60_000
      }
    }

    expect(reconcilePendingInitiativeAttempt(state, [], now)).toEqual({
      outcome: 'waiting',
      state: { ...state, retryNotBefore: now + 60_000 }
    })
  })

  it('clears an expired lease without treating it as delivered', () => {
    const now = 100_000
    const state = {
      ...createDefaultInitiativeSchedulerState(now),
      pendingAttempt: {
        id: 'attempt-3',
        conversationId: 'conversation-1',
        startedAt: now - 60_000,
        leaseExpiresAt: now - 1
      }
    }

    expect(reconcilePendingInitiativeAttempt(state, [], now)).toEqual({
      outcome: 'expired',
      state: { ...state, pendingAttempt: null }
    })
  })
})
