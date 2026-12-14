/**
 * T3 pure — session / app presence anchors (no DOM, no Zustand).
 * Host records foreground/background; temporal layer formats gaps.
 */

export type SessionPresenceState = {
  /** Last time the app became visible / focused */
  lastAppForegroundAt: number
  /** Last time the app went to background / hidden */
  lastAppBackgroundAt: number
  /** Wall clock when this process/session started (or reopened) */
  lastSessionOpenAt: number
}

export function emptySessionPresence(now = Date.now()): SessionPresenceState {
  return {
    lastAppForegroundAt: now,
    lastAppBackgroundAt: 0,
    lastSessionOpenAt: now
  }
}

/** Normalize partial settings blob into presence state. */
export function readSessionPresence(
  raw?: Partial<SessionPresenceState> | null,
  now = Date.now()
): SessionPresenceState {
  const fg = Math.max(0, Number(raw?.lastAppForegroundAt) || 0)
  const bg = Math.max(0, Number(raw?.lastAppBackgroundAt) || 0)
  const open = Math.max(0, Number(raw?.lastSessionOpenAt) || 0)
  return {
    lastAppForegroundAt: fg || now,
    lastAppBackgroundAt: bg,
    lastSessionOpenAt: open || now
  }
}

/** App became visible (tab focus / Electron show). */
export function recordAppForeground(
  prev: Partial<SessionPresenceState> | null | undefined,
  now = Date.now()
): SessionPresenceState {
  const base = readSessionPresence(prev, now)
  return {
    ...base,
    lastAppForegroundAt: now
  }
}

/** App hidden / backgrounded. */
export function recordAppBackground(
  prev: Partial<SessionPresenceState> | null | undefined,
  now = Date.now()
): SessionPresenceState {
  const base = readSessionPresence(prev, now)
  return {
    ...base,
    lastAppBackgroundAt: now
  }
}

/**
 * Cold start or intentional session open.
 * If previous background was long ago, still keep lastSessionOpenAt = now.
 */
export function recordSessionOpen(
  prev: Partial<SessionPresenceState> | null | undefined,
  now = Date.now()
): SessionPresenceState {
  const base = readSessionPresence(prev, now)
  return {
    ...base,
    lastSessionOpenAt: now,
    lastAppForegroundAt: now
  }
}

/** Ms the app spent in background before the last foreground (0 if unknown). */
export function backgroundGapMs(
  state: Partial<SessionPresenceState> | null | undefined,
  now = Date.now()
): number {
  const bg = Math.max(0, Number(state?.lastAppBackgroundAt) || 0)
  const fg = Math.max(0, Number(state?.lastAppForegroundAt) || 0)
  if (bg <= 0) return 0
  if (fg > bg) return Math.max(0, fg - bg)
  // still in background
  return Math.max(0, now - bg)
}

/** Ms since last foreground (user away from app UI). */
export function sinceForegroundMs(
  state: Partial<SessionPresenceState> | null | undefined,
  now = Date.now()
): number {
  const fg = Math.max(0, Number(state?.lastAppForegroundAt) || 0)
  if (fg <= 0) return 0
  return Math.max(0, now - fg)
}

export type SessionAwaySummary = {
  backgroundGapMs: number
  sinceForegroundMs: number
  /** True if background or closed gap ≥ threshold */
  meaningfulAway: boolean
}

export function summarizeSessionAway(
  state: Partial<SessionPresenceState> | null | undefined,
  opts?: { now?: number; minAwayMs?: number }
): SessionAwaySummary {
  const now = opts?.now ?? Date.now()
  const minAway = opts?.minAwayMs ?? 15 * 60_000
  const bg = backgroundGapMs(state, now)
  const sf = sinceForegroundMs(state, now)
  const gap = Math.max(bg, sf)
  return {
    backgroundGapMs: bg,
    sinceForegroundMs: sf,
    meaningfulAway: gap >= minAway
  }
}
