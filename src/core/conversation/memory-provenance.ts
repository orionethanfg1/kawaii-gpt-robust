/**
 * M2 pure — Provenance + confidence for memory candidates.
 * No Zustand, no localStorage, no I/O. Does not expand collection surface:
 * only classifies and decides auto_persist | review | reject.
 */

export type MemoryDomain =
  | 'stable'
  | 'relational'
  | 'meta'
  | 'episode'
  | 'temporal'
  | 'reject'

export type MemoryProvenance =
  | 'user_explicit'
  | 'assistant_self'
  | 'quoted'
  | 'scene_narrative'
  | 'image_request'
  | 'roleplay_stage'
  | 'negation'
  | 'unknown'

export type MemoryCandidateDecision = 'auto_persist' | 'review' | 'reject'

export type MemoryCandidateField =
  | 'likes'
  | 'dislikes'
  | 'habits'
  | 'preferredNames'
  | 'relational'
  | 'facts'
  | 'other'

export type MemoryCandidate = {
  text: string
  field: MemoryCandidateField
  domain: MemoryDomain
  provenance: MemoryProvenance
  /** 0..1 heuristic confidence */
  confidence: number
  evidence: string
  decision: MemoryCandidateDecision
  reasons: string[]
}

export type AssessMemoryCandidateInput = {
  text: string
  field?: MemoryCandidateField
  /** User message that triggered the turn (optional). */
  userText?: string | null
  /** Assistant reply or fragment containing the claim. */
  replyText?: string | null
  /** Who is asserting the preference. */
  side?: 'user' | 'assistant' | 'unknown'
}

const IMAGE_SCENE_RE =
  /\b(genera|generame|genérame|dibuja|imagen|foto|selfie|retrato|pose|escena\s+(íntima|intima|erótica|erotica)|txt2img|forge|checkpoint)\b/i

const ROLEPLAY_STAGE_RE =
  /\b(narraci[oó]n|escena\s+rp|roleplay|juego\s+de\s+rol|\*[^*]{3,}\*|^\s*—\s*\w+)/im

const EXPLICIT_PREF_RE =
  /\b(me\s+gusta|me\s+encant[ao]|prefiero|odio|no\s+me\s+gusta|me\s+molesta|siempre\s+he\s+querido|mi\s+favorit[oa])\b/i

const NEGATION_RE =
  /\b(ya\s+no\s+(?:me\s+|te\s+|le\s+)?gusta|ya\s+no\s+(?:me\s+)?encant|antes\s+s[ií]\s+pero|no\s+es\s+cierto|corrige|olvida(?:\s+que|\s+eso|\s+esto|\s+lo)?|no\s+digas\s+que|deja\s+de\s+recordar)\b/i

const TEMPORAL_RE =
  /\b(hoy|ahora|esta\s+noche|en\s+este\s+momento|temporalmente|por\s+ahora|de\s+momento)\b/i

const RELATIONAL_RE =
  /\b(te\s+quiero|te\s+amo|mi\s+(amor|vida|cielo)|cercan[ií]a|cariño\s+contigo|nuestra\s+relaci[oó]n)\b/i

const QUOTE_RE = /[«"].{3,}[»"]|^\s*>\s+/m

const FIRST_PERSON_ASSISTANT_RE =
  /\b(me\s+gusta|prefiero|odio|me\s+encant[ao]|soy\s+de\s+las\s+que|a\s+m[ií]\s+me)\b/i

/** Too vague to store as a preference. */
const FILLER_ONLY_RE =
  /^(tal\s+vez|quiz[aá]s?|no\s+s[eé]|ok|vale|claro|bueno|este|eso|esto|nada|algo|pues|hmm+|eh+|ah+)$/i

/** Auto-persist threshold (explicit + high confidence). */
export const M2_AUTO_PERSIST_MIN_CONFIDENCE = 0.78

export function normalizeCandidateText(text: string): string {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200)
}

/**
 * Assess a single candidate. Pure.
 */
export function assessMemoryCandidate(input: AssessMemoryCandidateInput): MemoryCandidate {
  const text = normalizeCandidateText(input.text)
  const field = input.field || 'other'
  const userText = String(input.userText || '')
  const replyText = String(input.replyText || '')
  const context = `${userText}\n${replyText}\n${text}`
  const side = input.side || 'unknown'
  const reasons: string[] = []
  let provenance: MemoryProvenance = 'unknown'
  let domain: MemoryDomain = 'stable'
  let confidence = 0.45

  if (!text || text.length < 2) {
    return {
      text,
      field,
      domain: 'reject',
      provenance: 'unknown',
      confidence: 0,
      evidence: text,
      decision: 'reject',
      reasons: ['empty']
    }
  }

  if (FILLER_ONLY_RE.test(text) || (text.length < 4 && !EXPLICIT_PREF_RE.test(text))) {
    return {
      text,
      field,
      domain: 'reject',
      provenance: 'unknown',
      confidence: 0.1,
      evidence: text,
      decision: 'reject',
      reasons: ['filler-or-too-short']
    }
  }

  // Image / generation: reject scene-like claims, never explicit "me gusta X"
  if (IMAGE_SCENE_RE.test(text)) {
    provenance = 'image_request'
    domain = 'reject'
    confidence = 0.15
    reasons.push('image-or-scene-in-claim')
  } else if (
    IMAGE_SCENE_RE.test(userText) &&
    !EXPLICIT_PREF_RE.test(text) &&
    !/\b(gusta|prefiero|odio|encant)/i.test(text)
  ) {
    provenance = 'image_request'
    domain = 'reject'
    confidence = 0.2
    reasons.push('image-request-context-non-pref')
  }

  // Roleplay stage directions
  if (ROLEPLAY_STAGE_RE.test(userText) || ROLEPLAY_STAGE_RE.test(text)) {
    if (domain !== 'reject') {
      provenance = 'roleplay_stage'
      domain = 'episode'
      confidence = Math.min(confidence, 0.35)
      reasons.push('roleplay-or-stage')
    }
  }

  // Quoted material — do not treat as speaker preference
  if (QUOTE_RE.test(text) && !EXPLICIT_PREF_RE.test(text)) {
    provenance = 'quoted'
    domain = domain === 'reject' ? 'reject' : 'episode'
    confidence = Math.min(confidence, 0.3)
    reasons.push('quoted-or-cited')
  }

  // Negation / correction
  if (NEGATION_RE.test(userText) || NEGATION_RE.test(text)) {
    provenance = 'negation'
    domain = 'reject'
    confidence = 0.2
    reasons.push('negation-or-correction')
  }

  // Temporal mood
  if (TEMPORAL_RE.test(text) && !EXPLICIT_PREF_RE.test(text)) {
    domain = domain === 'reject' ? 'reject' : 'temporal'
    confidence = Math.min(confidence, 0.4)
    reasons.push('temporal-marker')
  }

  // Relational
  if (RELATIONAL_RE.test(text) || RELATIONAL_RE.test(userText)) {
    if (domain !== 'reject') {
      domain = 'relational'
      reasons.push('relational-signal')
    }
  }

  // Explicit preference language (only on the claim text promotes stable)
  if (EXPLICIT_PREF_RE.test(text)) {
    if (domain !== 'reject') {
      confidence = Math.max(confidence, 0.82)
      reasons.push('explicit-preference-language')
      if (side === 'assistant' || FIRST_PERSON_ASSISTANT_RE.test(text)) {
        provenance = provenance === 'unknown' || provenance === 'scene_narrative' || provenance === 'roleplay_stage'
          ? 'assistant_self'
          : provenance
      }
      if (side === 'user') {
        provenance = provenance === 'unknown' ? 'user_explicit' : provenance
      }
      if (domain === 'relational') {
        /* keep */
      } else if (domain === 'episode' || domain === 'temporal') {
        // Explicit claim overrides scene/episode packaging
        domain = 'stable'
      } else {
        domain = 'stable'
      }
    }
  } else if (EXPLICIT_PREF_RE.test(replyText) && domain !== 'reject' && domain !== 'episode') {
    // Reply carries explicit pref; candidate is the object phrase (e.g. "el café de olla")
    const substantive =
      text.length >= 4 &&
      !FILLER_ONLY_RE.test(text) &&
      !/^(el|la|los|las|un|una|de|del|en|con|por|para)\b$/i.test(text)
    if (substantive) {
      confidence = Math.max(confidence, 0.82)
      reasons.push('explicit-pref-in-reply-with-object')
      if (side === 'assistant') {
        provenance = provenance === 'unknown' || provenance === 'scene_narrative' ? 'assistant_self' : provenance
      }
      if (side === 'user') {
        provenance = provenance === 'unknown' ? 'user_explicit' : provenance
      }
      if (domain !== 'relational') domain = 'stable'
    } else {
      confidence = Math.max(confidence, 0.5)
      reasons.push('pref-language-in-reply-only')
    }
  } else if (
    EXPLICIT_PREF_RE.test(userText) &&
    domain !== 'reject' &&
    domain !== 'episode' &&
    text.length >= 4 &&
    !FILLER_ONLY_RE.test(text)
  ) {
    confidence = Math.max(confidence, 0.82)
    reasons.push('explicit-pref-in-user-with-object')
    if (side === 'user') provenance = provenance === 'unknown' ? 'user_explicit' : provenance
    if (side === 'assistant') {
      provenance = provenance === 'unknown' ? 'assistant_self' : provenance
    }
    if (domain !== 'relational') domain = 'stable'
  }

  // Scene narrative without explicit pref → reject stable
  if (
    domain !== 'reject' &&
    /\b(se\s+acerc|acerc[oó]|susurr|bes[oó]|gemid|entre\s+las\s+s[aá]banas|al\s+o[ií]do)\b/i.test(text) &&
    !EXPLICIT_PREF_RE.test(text)
  ) {
    provenance = 'scene_narrative'
    domain = 'episode'
    confidence = Math.min(confidence, 0.28)
    reasons.push('scene-narrative')
  }

  // Decision — episode/temporal/meta go to review (not silent reject by low conf)
  let decision: MemoryCandidateDecision = 'review'
  if (domain === 'reject') {
    decision = 'reject'
  } else if (domain === 'episode' || domain === 'temporal' || domain === 'meta') {
    decision = 'review'
  } else if (
    confidence >= M2_AUTO_PERSIST_MIN_CONFIDENCE &&
    (provenance === 'user_explicit' || provenance === 'assistant_self') &&
    (domain === 'stable' || domain === 'relational')
  ) {
    decision = 'auto_persist'
  } else if (confidence >= 0.55) {
    decision = 'review'
  } else if (confidence < 0.35) {
    decision = 'reject'
  } else {
    decision = 'review'
  }

  if (!reasons.length) reasons.push('default-heuristic')

  return {
    text,
    field,
    domain,
    provenance,
    confidence: Math.round(confidence * 1000) / 1000,
    evidence: text.slice(0, 120),
    decision,
    reasons
  }
}

export function assessManyCandidates(
  texts: string[],
  opts: Omit<AssessMemoryCandidateInput, 'text'> & { field?: MemoryCandidateField }
): MemoryCandidate[] {
  return (texts || [])
    .map((t) => assessMemoryCandidate({ ...opts, text: t }))
    .filter((c) => c.text.length > 0)
}

export type FilteredCandidates = {
  autoPersist: MemoryCandidate[]
  review: MemoryCandidate[]
  reject: MemoryCandidate[]
}

export function partitionCandidates(cands: MemoryCandidate[]): FilteredCandidates {
  const autoPersist: MemoryCandidate[] = []
  const review: MemoryCandidate[] = []
  const reject: MemoryCandidate[] = []
  for (const c of cands) {
    if (c.decision === 'auto_persist') autoPersist.push(c)
    else if (c.decision === 'review') review.push(c)
    else reject.push(c)
  }
  return { autoPersist, review, reject }
}

/**
 * Filter string lists for auto-persist path: drop rejects; optionally keep only auto.
 * Default mode 'drop-reject' preserves previous volume except dangerous scene/image.
 */
export function filterTextsByProvenance(
  texts: string[],
  opts: Omit<AssessMemoryCandidateInput, 'text'> & {
    field?: MemoryCandidateField
    mode?: 'drop-reject' | 'auto-only'
  }
): { kept: string[]; rejected: MemoryCandidate[]; review: MemoryCandidate[] } {
  const mode = opts.mode || 'drop-reject'
  const assessed = assessManyCandidates(texts, opts)
  const kept: string[] = []
  const rejected: MemoryCandidate[] = []
  const review: MemoryCandidate[] = []
  for (const c of assessed) {
    if (c.decision === 'reject') {
      rejected.push(c)
      continue
    }
    if (mode === 'auto-only' && c.decision !== 'auto_persist') {
      review.push(c)
      continue
    }
    if (c.decision === 'review') review.push(c)
    kept.push(c.text)
  }
  return { kept, rejected, review }
}
