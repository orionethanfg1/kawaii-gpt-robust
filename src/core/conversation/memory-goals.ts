/**
 * M4 pure — durable user goals with status, progress and next step.
 * No I/O; no LLM; never auto-harvest from casual chat.
 * Legacy `userMemory.goals: string[]` migrates as active accepted goals.
 */

export type DurableGoalStatus = 'active' | 'paused' | 'completed' | 'abandoned'

export type DurableGoalSource = 'user_explicit' | 'import' | 'assistant_proposed'

export type DurableGoal = {
  id: string
  title: string
  detail?: string
  status: DurableGoalStatus
  source: DurableGoalSource
  /** User must accept assistant-proposed goals before initiative cites them. */
  accepted: boolean
  progressNote?: string
  nextStep?: string
  lastAdvanceAt?: number
  createdAt: number
  updatedAt: number
}

const MAX_GOALS = 24
const TITLE_MAX = 120

export function makeGoalId(title: string, at = Date.now()): string {
  const slug = String(title || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
  return `goal_${slug || 'x'}_${at.toString(36)}`
}

export function normalizeGoalTitle(raw: string): string {
  let t = String(raw || '').replace(/\s+/g, ' ').trim()
  t = t.replace(/[.,;!?]+$/g, '').trim()
  if (t.length < 4 || t.length > TITLE_MAX) return ''
  // Reject casual wants (café, abrazo, etc.)
  if (
    /^(un|una|el|la|te|me|que)\b/i.test(t) ||
    /\b(café|cafe|abrazo|beso|foto|selfie|mensaje|hola)\b/i.test(t)
  ) {
    return ''
  }
  return t.slice(0, TITLE_MAX)
}

export function createDurableGoal(input: {
  title: string
  detail?: string
  source?: DurableGoalSource
  accepted?: boolean
  nextStep?: string
  now?: number
}): DurableGoal | null {
  const title = normalizeGoalTitle(input.title)
  if (!title) return null
  const now = input.now ?? Date.now()
  const source = input.source || 'user_explicit'
  return {
    id: makeGoalId(title, now),
    title,
    detail: input.detail?.trim().slice(0, 400) || undefined,
    status: 'active',
    source,
    accepted: input.accepted ?? source !== 'assistant_proposed',
    nextStep: input.nextStep?.trim().slice(0, 200) || undefined,
    createdAt: now,
    updatedAt: now
  }
}

export function upsertDurableGoal(
  list: DurableGoal[] | undefined | null,
  goal: DurableGoal
): DurableGoal[] {
  const prev = Array.isArray(list) ? [...list] : []
  const titleKey = goal.title.toLowerCase()
  const idx = prev.findIndex(
    (g) => g.id === goal.id || g.title.toLowerCase() === titleKey
  )
  if (idx >= 0) {
    const merged: DurableGoal = {
      ...prev[idx],
      ...goal,
      id: prev[idx].id,
      createdAt: prev[idx].createdAt,
      updatedAt: goal.updatedAt || Date.now()
    }
    prev[idx] = merged
  } else {
    prev.unshift(goal)
  }
  return prev.slice(0, MAX_GOALS)
}

export function markGoalStatus(
  list: DurableGoal[] | undefined | null,
  goalIdOrTitle: string,
  status: DurableGoalStatus,
  now = Date.now()
): DurableGoal[] {
  const key = String(goalIdOrTitle || '').toLowerCase().trim()
  return (list || []).map((g) => {
    if (g.id === goalIdOrTitle || g.title.toLowerCase() === key) {
      return { ...g, status, updatedAt: now, lastAdvanceAt: now }
    }
    return g
  })
}

export function noteGoalProgress(
  list: DurableGoal[] | undefined | null,
  goalIdOrTitle: string,
  note: string,
  nextStep?: string,
  now = Date.now()
): DurableGoal[] {
  const key = String(goalIdOrTitle || '').toLowerCase().trim()
  const progressNote = String(note || '').trim().slice(0, 240)
  if (!progressNote) return list || []
  return (list || []).map((g) => {
    if (g.id === goalIdOrTitle || g.title.toLowerCase() === key) {
      return {
        ...g,
        progressNote,
        nextStep: nextStep?.trim().slice(0, 200) || g.nextStep,
        lastAdvanceAt: now,
        updatedAt: now,
        status: g.status === 'abandoned' || g.status === 'completed' ? g.status : 'active'
      }
    }
    return g
  })
}

/** Goals initiative / prompt may cite. */
export function listEligibleGoals(
  list: DurableGoal[] | undefined | null,
  max = 4
): DurableGoal[] {
  return (list || [])
    .filter((g) => g.status === 'active' && g.accepted && g.title.trim())
    .sort((a, b) => (b.lastAdvanceAt || b.updatedAt) - (a.lastAdvanceAt || a.updatedAt))
    .slice(0, max)
}

export function eligibleGoalTitles(
  list: DurableGoal[] | undefined | null,
  max = 4
): string[] {
  return listEligibleGoals(list, max).map((g) => {
    const bit = g.progressNote ? `${g.title} (${g.progressNote})` : g.title
    return bit.slice(0, 160)
  })
}

/**
 * Migrate legacy string goals without inventing progress.
 * Idempotent: existing durable titles are kept.
 */
export function migrateLegacyGoalStrings(
  durable: DurableGoal[] | undefined | null,
  legacy: string[] | undefined | null,
  now = Date.now()
): DurableGoal[] {
  let out = Array.isArray(durable) ? [...durable] : []
  for (const raw of legacy || []) {
    const title = normalizeGoalTitle(raw)
    if (!title) continue
    if (out.some((g) => g.title.toLowerCase() === title.toLowerCase())) continue
    const g = createDurableGoal({ title, source: 'user_explicit', accepted: true, now })
    if (g) out = upsertDurableGoal(out, g)
  }
  return out.slice(0, MAX_GOALS)
}

/** Host block for turns about goals / initiative context. */
export function buildGoalsContextBlock(
  list: DurableGoal[] | undefined | null,
  opts?: { max?: number; includePaused?: boolean }
): string {
  const max = opts?.max ?? 6
  const rows = (list || [])
    .filter((g) => {
      if (!g.title.trim()) return false
      if (g.status === 'active' && g.accepted) return true
      if (opts?.includePaused && g.status === 'paused' && g.accepted) return true
      return false
    })
    .sort((a, b) => (b.lastAdvanceAt || b.updatedAt) - (a.lastAdvanceAt || a.updatedAt))
    .slice(0, max)
  if (!rows.length) return ''
  const lines = rows.map((g) => {
    const parts = [`· ${g.title} [${g.status}]`]
    if (g.progressNote) parts.push(`avance: ${g.progressNote}`)
    if (g.nextStep) parts.push(`siguiente: ${g.nextStep}`)
    return parts.join(' · ')
  })
  return (
    '[OBJETIVOS_DURABLES — cita solo si encaja; no inventes metas ni avances]\n' +
    lines.join('\n')
  )
}

/**
 * Explicit user marks only. Does not invent goals from soft desire language.
 */
export function extractExplicitDurableGoal(userText: string, now = Date.now()): DurableGoal | null {
  const t = String(userText || '').trim()
  if (!t || t.length < 10) return null
  const m = t.match(
    /(?:mi meta es|mi objetivo es|quiero lograr|estoy enfocado en|estoy centrado en|ahora mismo quiero)\s+(.{6,120})/i
  )
  if (!m?.[1]) return null
  const title = normalizeGoalTitle(m[1].replace(/[.,;!?].*$/, ''))
  if (!title) return null
  return createDurableGoal({ title, source: 'user_explicit', accepted: true, now })
}

/** Complete / pause / abandon via explicit language. */
export function extractGoalStatusUpdate(
  userText: string
): { titleHint?: string; status: DurableGoalStatus } | null {
  const t = String(userText || '').trim()
  if (!t) return null
  if (/\b(meta|objetivo|proyecto)\b.{0,40}\b(completad[oa]|terminad[oa]|ya est[aá]|listo)\b/i.test(t) ||
      /\b(ya termin[eé]|completé|complete)\s+(la\s+)?(meta|objetivo|proyecto)\b/i.test(t)) {
    return { status: 'completed' }
  }
  if (/\b(pausa|pauso|dejemos en pausa)\s+(la\s+)?(meta|objetivo|proyecto)\b/i.test(t)) {
    return { status: 'paused' }
  }
  if (/\b(abandon[oó]|cancel[oó]|ya no quiero)\s+(la\s+)?(meta|objetivo|proyecto)\b/i.test(t)) {
    return { status: 'abandoned' }
  }
  return null
}
