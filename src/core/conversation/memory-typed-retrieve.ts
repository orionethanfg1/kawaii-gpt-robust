/**
 * M3 pure — Typed memory retrieval for the host (not the LLM).
 * Filters by domain/query kind, then relevance + recency budget.
 * No first-like / first-fact fallback when there is no match.
 * Deterministic; no I/O; model never writes memory here.
 */

import type { UserMemory } from './user-memory'
import type { AssistantMemory } from './assistant-memory'
import {
  isAssistantSelfAsk,
  isGreetingOnly,
  isUserPreferenceFollowup
} from './memory-query-intent'
import type { MemoryFact } from './user-memory'
import type { MemorySourceReference } from './memory-source-reference'

export type MemoryQueryKind =
  | 'identity'
  | 'preferences'
  | 'goals'
  | 'relationship'
  | 'people'
  | 'appearance'
  | 'document'
  | 'assistant_self'
  | 'general'
  | 'greeting'

export type MemoryItemDomain =
  | 'identity'
  | 'preference'
  | 'goal'
  | 'relationship'
  | 'person'
  | 'appearance'
  | 'document'
  | 'assistant'
  | 'instruction'
  | 'episode'

export type MemorySide = 'user' | 'assistant' | 'shared'

export type TypedMemoryItem = {
  id: string
  side: MemorySide
  domain: MemoryItemDomain
  text: string
  /** 0..1 optional; defaults by domain */
  confidence: number
  /** ms epoch if known */
  updatedAt?: number
  evidence?: string
  sourceRef?: MemorySourceReference
}

export type TypedRetrieveResult = {
  kind: MemoryQueryKind
  items: TypedMemoryItem[]
  /** Approx chars kept under budget */
  usedChars: number
  promptBlock: string
  /** IDs selected — host can log / audit */
  selectedIds: string[]
}

const STOP = new Set(
  'que de la el los las un una y o en con por para del al se su mi tu es son fue ser como pero mas más si no ya lo le les nos me te'.split(
    ' '
  )
)

export function classifyMemoryQueryKind(userText: string): MemoryQueryKind {
  const q = String(userText || '').toLowerCase().trim()
  if (!q) return 'general'
  if (isGreetingOnly(q)) return 'greeting'
  if (isAssistantSelfAsk(q)) return 'assistant_self'
  if (isUserPreferenceFollowup(q)) return 'preferences'
  if (/\b(mi nombre|c[oó]mo me (?:llamas|dices)|apodo|ll[aá]mame)\b/i.test(q)) return 'identity'
  if (/\b(apariencia|c[oó]mo me veo|mi aspecto|mi cabello|mi foto)\b/i.test(q)) return 'appearance'
  if (/\b(nuestra relaci[oó]n|nuestro v[ií]nculo|c[oó]mo vamos)\b/i.test(q)) return 'relationship'
  if (/\b(meta|objetivo|proyecto|enfoque|plan)\b/i.test(q)) return 'goals'
  if (
    /\b(amigo|amiga|hermano|hermana|familia|mam[aá]|pap[aá]|novio|novia)\b/i.test(q)
  ) {
    return 'people'
  }
  if (
    /\b(libro|novela|cap[ií]tulo|personaje|protagonista|elenco|documento)\b/i.test(q)
  ) {
    return 'document'
  }
  if (
    /\b(me gusta|mis gustos|mi favorito|lo que me gusta|qu[eé] no me gusta)\b/i.test(q) ||
    /caf[eé]|moka|comida|favorit/i.test(q)
  ) {
    return 'preferences'
  }
  if (/\b(recuerdas|te acuerdas|qu[eé] sabes de m[ií]|qu[eé] recuerdas)\b/i.test(q)) {
    return 'general'
  }
  return 'general'
}

function tokens(s: string): string[] {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9áéíóúüñ]+/i)
    .filter((w) => w.length >= 3 && !STOP.has(w))
}

function relevanceScore(text: string, queryToks: string[]): number {
  if (!queryToks.length) return 0
  const n = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  let hits = 0
  for (const t of queryToks) {
    if (n.includes(t)) hits++
  }
  return hits / queryToks.length
}

function domainMatchesKind(domain: MemoryItemDomain, kind: MemoryQueryKind): boolean {
  switch (kind) {
    case 'greeting':
      return domain === 'identity' || domain === 'instruction'
    case 'identity':
      return domain === 'identity'
    case 'preferences':
      return domain === 'preference'
    case 'goals':
      return domain === 'goal'
    case 'relationship':
      return domain === 'relationship' || domain === 'identity'
    case 'people':
      return domain === 'person'
    case 'appearance':
      return domain === 'appearance'
    case 'document':
      return domain === 'document' || domain === 'episode'
    case 'assistant_self':
      return domain === 'assistant'
    case 'general':
      return domain !== 'assistant' // user-side + shared; not assistant tastes unless asked
    default:
      return true
  }
}

export function indexUserMemoryItems(mem?: UserMemory | null): TypedMemoryItem[] {
  if (!mem) return []
  const out: TypedMemoryItem[] = []
  const recordFor = (text: string, category?: MemoryFact['category']) =>
    (mem.factEntries || []).find(
      (entry) =>
        entry.text.trim().toLowerCase() === text.trim().toLowerCase() &&
        (!category || entry.category === category)
    )
  const push = (
    domain: MemoryItemDomain,
    text: string,
    conf: number,
    prefix: string,
    i: number,
    record?: MemoryFact,
    evidence?: string
  ) => {
    const t = String(text || '').trim()
    if (!t) return
    const itemText = t.slice(0, 200)
    const existingIndex = out.findIndex(
      (item) => item.domain === domain && item.text === itemText
    )
    const item: TypedMemoryItem = {
      id: record?.id || `u:${prefix}:${i}:${itemText.slice(0, 24)}`,
      side: 'user',
      domain,
      text: itemText,
      confidence: conf,
      updatedAt: record?.at ?? mem.updatedAt,
      sourceRef: record?.sourceRef,
      evidence: evidence || (record?.pinned ? 'pinned' : undefined)
    }
    if (existingIndex >= 0) {
      const previous = out[existingIndex]
      out[existingIndex] = {
        ...previous,
        ...item,
        id: record?.id || previous.id,
        updatedAt: record?.at ?? previous.updatedAt,
        sourceRef: record?.sourceRef || previous.sourceRef
      }
    } else {
      out.push(item)
    }
  }
  if (mem.userName) push('identity', `Nombre: ${mem.userName}`, 0.95, 'name', 0)
  if (mem.preferredName && mem.preferredName !== mem.userName) {
    push('identity', `Trato: ${mem.preferredName}`, 0.9, 'pref', 0)
  }
  ;(mem.standingInstructions || []).forEach((x, i) =>
    push('instruction', x, 0.9, 'si', i, undefined, 'standing')
  )
  ;(mem.likes || []).forEach((x, i) => {
    const text = String(x)
    push('preference', text, 0.75, 'like', i, recordFor(text, 'preference'))
  })
  ;(mem.favorites || []).forEach((x, i) => {
    const text = `favorito:${x}`
    push('preference', text, 0.85, 'fav', i, recordFor(text, 'preference'))
  })
  ;(mem.dislikes || []).forEach((x, i) => {
    const text = `no:${x}`
    push('preference', text, 0.8, 'dis', i, recordFor(text, 'preference'))
  })
  ;(mem.goals || []).forEach((x, i) => push('goal', x, 0.8, 'goal', i))
  if (mem.currentFocus) push('goal', `enfoque:${mem.currentFocus}`, 0.7, 'focus', 0)
  try {
    const durable = (mem as { durableGoals?: Array<{ title?: string; status?: string; accepted?: boolean; progressNote?: string }> }).durableGoals || []
    durable.forEach((g, i) => {
      if (!g?.title || g.accepted === false) return
      if (g.status && g.status !== 'active' && g.status !== 'paused') return
      const text = g.progressNote ? `${g.title} — ${g.progressNote}` : String(g.title)
      push('goal', text, 0.85, 'durable-goal', i)
    })
  } catch {
    /* */
  }
  ;(mem.people || []).forEach((p, i) => {
    const label = p.name + (p.relation ? ` (${p.relation})` : '')
    push('person', label, 0.8, 'ppl', i)
  })
  if (mem.appearanceNotes) push('appearance', mem.appearanceNotes, 0.7, 'app', 0)
  if (mem.relationshipSummary) push('relationship', mem.relationshipSummary, 0.65, 'rel', 0)
  const categoryDomain: Record<NonNullable<MemoryFact['category']>, MemoryItemDomain> = {
    general: 'episode',
    preference: 'preference',
    appearance: 'appearance',
    goal: 'goal',
    person: 'person',
    emotion: 'relationship',
    work: 'goal'
  }
  ;(mem.factEntries || []).forEach((fe, i) => {
    const text = String(fe?.text || '').trim()
    if (!text || /^INTIMACY_/i.test(text)) return
    const domain = fe.pinned
      ? 'instruction'
      : fe.category
        ? categoryDomain[fe.category]
        : 'episode'
    push(domain, text, fe.pinned ? 0.92 : 0.55, 'entry', i, fe, fe.pinned ? 'pinned' : undefined)
  })
  ;(mem.facts || []).forEach((raw, i) => {
    const text = String(raw || '').replace(/^PIN:\s*/i, '').trim()
    if (!text || /^INTIMACY_/i.test(text)) return
    if (/^DOC_/i.test(text)) {
      push('document', text, 0.7, 'doc', i, recordFor(text))
      return
    }
    const record = recordFor(text)
    const domain = record?.pinned
      ? 'instruction'
      : record?.category
        ? categoryDomain[record.category]
        : 'episode'
    push(domain, text, record?.pinned ? 0.92 : 0.55, 'fact', i, record, record?.pinned ? 'pinned' : undefined)
  })
  return out
}

export function indexAssistantMemoryItems(mem?: AssistantMemory | null): TypedMemoryItem[] {
  if (!mem) return []
  const out: TypedMemoryItem[] = []
  let i = 0
  const recordFor = (text: string) =>
    (mem.preferenceEntries || []).find(
      (entry) => entry.text.trim().toLowerCase() === text.trim().toLowerCase()
    )
  for (const x of mem.likes || []) {
    const record = recordFor(String(x))
    out.push({
      id: record?.id || `a:like:${i++}`,
      side: 'assistant',
      domain: 'assistant',
      text: String(x).slice(0, 160),
      confidence: 0.7,
      updatedAt: record?.at ?? mem.updatedAt,
      sourceRef: record?.sourceRef
    })
  }
  for (const x of mem.favorites || []) {
    const record = recordFor(String(x))
    out.push({
      id: record?.id || `a:fav:${i++}`,
      side: 'assistant',
      domain: 'assistant',
      text: String(x).slice(0, 160),
      confidence: 0.75,
      updatedAt: record?.at ?? mem.updatedAt,
      sourceRef: record?.sourceRef
    })
  }
  return out
}

export type TypedRetrieveInput = {
  userText: string
  userMemory?: UserMemory | null
  assistantMemory?: AssistantMemory | null
  /** Soft char budget for prompt body (not counting header). Default 360 */
  charBudget?: number
  /** Include assistant items only when kind is assistant_self */
  allowAssistant?: boolean
  /** Recent local conversation text, used only to resolve a short possessive follow-up. */
  contextText?: string
  /** Override current time for deterministic retrieval tests. */
  now?: number
}

/**
 * Host-side retrieval: domain filter → score → budget.
 * Empty match → empty items (no filler first-like).
 */
export function retrieveTypedMemory(input: TypedRetrieveInput): TypedRetrieveResult {
  const kind = classifyMemoryQueryKind(input.userText)
  const budget = Math.max(80, input.charBudget ?? 360)
  const queryText = isUserPreferenceFollowup(input.userText)
    ? `${input.userText} ${input.contextText || ''}`
    : input.userText
  const qToks = tokens(queryText)
  const now = input.now ?? Date.now()
  const preferenceFollowup = isUserPreferenceFollowup(input.userText)

  let pool = [
    ...indexUserMemoryItems(input.userMemory),
    ...((input.allowAssistant !== false ? indexAssistantMemoryItems(input.assistantMemory) : []) as TypedMemoryItem[])
  ]

  // Domain filter
  pool = pool.filter((item) => {
    if (kind === 'greeting') {
      return item.domain === 'identity' || (item.domain === 'instruction' && item.evidence === 'standing')
    }
    if (kind === 'assistant_self') return item.domain === 'assistant'
    if (item.domain === 'assistant') return false
    return domainMatchesKind(item.domain, kind)
  })

  // Scoring
  type Ranked = TypedMemoryItem & { score: number }
  const ranked: Ranked[] = pool.map((item) => {
    const rel = relevanceScore(item.text, qToks)
    const ageDays = item.updatedAt
      ? Math.max(0, (now - item.updatedAt) / (24 * 60 * 60 * 1000))
      : Number.POSITIVE_INFINITY
    const recency = Number.isFinite(ageDays) ? 0.15 * Math.exp(-ageDays / 90) : 0
    let score = item.confidence * 0.35 + rel * 0.55 + recency
    // Kind boost
    if (kind === 'preferences' && item.domain === 'preference') score += 0.1
    if (kind === 'goals' && item.domain === 'goal') score += 0.1
    if (kind === 'document' && item.domain === 'document') score += 0.15
    // Greeting: only high-conf identity/instructions, zero relevance required
    if (kind === 'greeting') {
      score = item.confidence * 0.5
    }
    // General without token overlap: keep instructions + high conf identity only
    if (kind === 'general' && qToks.length && rel === 0) {
      if (item.domain !== 'instruction' && item.domain !== 'identity') score *= 0.15
    }
    if (kind === 'general' && !qToks.length) {
      if (item.domain !== 'instruction' && item.domain !== 'identity') score = 0
    }
    return { ...item, score }
  })

  ranked.sort((a, b) => b.score - a.score)

  // Threshold: require some score; greeting keeps identity if conf high
  const minScore = preferenceFollowup
    ? 0.2
    : kind === 'greeting'
      ? 0.35
      : kind === 'assistant_self'
        ? qToks.length
          ? 0.25
          : 0.2
        : qToks.length
          ? 0.22
          : 0.4

  const selected: TypedMemoryItem[] = []
  let used = 0
  const selectedIds: string[] = []
  for (const r of ranked) {
    if (r.score < minScore) continue
    const line = r.text
    if (used + line.length > budget) continue
    selected.push(r)
    selectedIds.push(r.id)
    used += line.length + 1
    if (preferenceFollowup && selected.length >= 1) break
    if (selected.length >= 8) break
  }

  const promptBlock = formatTypedMemoryPrompt(kind, selected)
  return { kind, items: selected, usedChars: used, promptBlock, selectedIds }
}

export function formatTypedMemoryPrompt(
  kind: MemoryQueryKind,
  items: TypedMemoryItem[]
): string {
  if (!items.length) return ''
  const byDomain = new Map<string, string[]>()
  for (const it of items) {
    const k = it.domain
    const arr = byDomain.get(k) || []
    arr.push(it.text)
    byDomain.set(k, arr)
  }
  const lines: string[] = ['[MEMORIA tipada M3 — solo ítems recuperados; no inventes]']
  const label: Record<string, string> = {
    identity: 'Identidad usuario',
    preference: 'Preferencias usuario',
    goal: 'Metas/enfoque',
    relationship: 'Vínculo',
    person: 'Personas',
    appearance: 'Apariencia usuario',
    document: 'Documento',
    instruction: 'Instrucciones estables',
    episode: 'Recuerdos',
    assistant: 'Preferencias del asistente (suyas, no del usuario)'
  }
  for (const [d, texts] of byDomain) {
    lines.push(`${label[d] || d}: ${texts.join('; ')}`)
  }
  if (kind === 'assistant_self') {
    lines.push('No copies gustos del usuario como si fueran tuyos.')
  } else {
    lines.push('Integra con naturalidad solo lo que encaje; no enumeres inventario completo.')
  }
  return lines.join('\n')
}
