export type InitiativePendingAttempt = {
  id: string
  conversationId: string
  startedAt: number
  leaseExpiresAt: number
}

export type InitiativeSchedulerState = {
  version: 1
  revision: number
  lastAttemptAt: number
  retryNotBefore: number
  failureCount: number
  ignoredCount: number
  dailyDate: string
  dailyCount: number
  lastInitiativeSentAt: number
  pendingAttempt: InitiativePendingAttempt | null
}

export type InitiativeSchedulerStateResult =
  | { ok: true; state: InitiativeSchedulerState }
  | {
      ok: false
      errorCode: 'invalid-state' | 'read-failed' | 'write-failed' | 'revision-conflict'
      current?: InitiativeSchedulerState
    }

export type InitiativeDeliveryMessage = {
  createdAt?: number
  meta?: Record<string, unknown>
}

export function getInitiativeLocalDayKey(timestamp: number): string {
  const date = new Date(timestamp)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function createDefaultInitiativeSchedulerState(
  now = Date.now()
): InitiativeSchedulerState {
  return {
    version: 1,
    revision: 0,
    lastAttemptAt: 0,
    retryNotBefore: 0,
    failureCount: 0,
    ignoredCount: 0,
    dailyDate: getInitiativeLocalDayKey(now),
    dailyCount: 0,
    lastInitiativeSentAt: 0,
    pendingAttempt: null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isTimestamp(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0
}

export function parseInitiativeSchedulerState(value: unknown): InitiativeSchedulerStateResult {
  if (!isRecord(value) || value.version !== 1) {
    return { ok: false, errorCode: 'invalid-state' }
  }

  const {
    revision,
    lastAttemptAt,
    retryNotBefore,
    failureCount,
    ignoredCount,
    dailyDate,
    dailyCount,
    lastInitiativeSentAt,
    pendingAttempt
  } = value
  if (
    !isTimestamp(revision) ||
    !isTimestamp(lastAttemptAt) ||
    !isTimestamp(retryNotBefore) ||
    !Number.isInteger(failureCount) ||
    Number(failureCount) < 0 ||
    Number(failureCount) > 100 ||
    !Number.isInteger(ignoredCount) ||
    Number(ignoredCount) < 0 ||
    Number(ignoredCount) > 8 ||
    typeof dailyDate !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dailyDate) ||
    !Number.isInteger(dailyCount) ||
    Number(dailyCount) < 0 ||
    Number(dailyCount) > 1000 ||
    !isTimestamp(lastInitiativeSentAt)
  ) {
    return { ok: false, errorCode: 'invalid-state' }
  }

  let parsedPending: InitiativePendingAttempt | null = null
  if (pendingAttempt !== null) {
    if (
      !isRecord(pendingAttempt) ||
      typeof pendingAttempt.id !== 'string' ||
      !/^[a-zA-Z0-9._:-]{1,120}$/.test(pendingAttempt.id) ||
      typeof pendingAttempt.conversationId !== 'string' ||
      pendingAttempt.conversationId.length < 1 ||
      pendingAttempt.conversationId.length > 200 ||
      !isTimestamp(pendingAttempt.startedAt) ||
      !isTimestamp(pendingAttempt.leaseExpiresAt) ||
      Number(pendingAttempt.leaseExpiresAt) < Number(pendingAttempt.startedAt)
    ) {
      return { ok: false, errorCode: 'invalid-state' }
    }
    parsedPending = {
      id: pendingAttempt.id,
      conversationId: pendingAttempt.conversationId,
      startedAt: Number(pendingAttempt.startedAt),
      leaseExpiresAt: Number(pendingAttempt.leaseExpiresAt)
    }
  }

  const parsedDate = new Date(`${dailyDate}T00:00:00`)
  if (Number.isNaN(parsedDate.getTime()) || getInitiativeLocalDayKey(parsedDate.getTime()) !== dailyDate) {
    return { ok: false, errorCode: 'invalid-state' }
  }

  return {
    ok: true,
    state: {
      version: 1,
      revision,
      lastAttemptAt,
      retryNotBefore,
      failureCount: Number(failureCount),
      ignoredCount: Number(ignoredCount),
      dailyDate,
      dailyCount: Number(dailyCount),
      lastInitiativeSentAt,
      pendingAttempt: parsedPending
    }
  }
}

export function reconcilePendingInitiativeAttempt(
  state: InitiativeSchedulerState,
  messages: InitiativeDeliveryMessage[],
  now = Date.now()
): {
  state: InitiativeSchedulerState
  outcome: 'none' | 'delivered' | 'waiting' | 'expired'
} {
  const pending = state.pendingAttempt
  if (!pending) return { state, outcome: 'none' }

  const delivered = messages.find((message) => message.meta?.initiativeAttemptId === pending.id)
  if (delivered) {
    const sentAt = isTimestamp(delivered.createdAt) ? delivered.createdAt : pending.startedAt
    const sentDate = getInitiativeLocalDayKey(sentAt)
    return {
      outcome: 'delivered',
      state: {
        ...state,
        retryNotBefore: Math.max(state.retryNotBefore, sentAt),
        ignoredCount: Math.min(8, state.ignoredCount + 1),
        dailyDate: sentDate,
        dailyCount: (state.dailyDate === sentDate ? state.dailyCount : 0) + 1,
        lastInitiativeSentAt: sentAt,
        pendingAttempt: null
      }
    }
  }

  if (pending.leaseExpiresAt > now) {
    return {
      outcome: 'waiting',
      state: {
        ...state,
        retryNotBefore: Math.max(state.retryNotBefore, pending.leaseExpiresAt)
      }
    }
  }

  return {
    outcome: 'expired',
    state: { ...state, pendingAttempt: null }
  }
}
