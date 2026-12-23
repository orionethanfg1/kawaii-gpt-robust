const GREETING_ONLY_RE =
  /^(?:hola|hey|buenas(?:\s+(?:tardes|noches))?|buenos\s+d[ií]as|buen\s+d[ií]a|qu[eé]\s+tal|hi|hello)[.!?…\s]*$/i

const ASSISTANT_SELF_RE =
  /\b(te gusta|te gustan|te encanta|te apasiona|disfrutas|prefieres|tus gustos|tu favorito|lo que a ti|sobre ti)\b/i
const ASSISTANT_COMPLEMENT_RE =
  /\b(?:algo|qu[eé]|cu[aá]l(?:es)?)\b.{0,40}\b(?:te\s+)?(?:guste|gusten|encante|apasione)\b/i

const ASSISTANT_POSSESSIVE_FOLLOWUP_RE =
  /^(?:y\s*)?(?:(?:la|el|los|las)\s+)?tuy[oa]s?[.!?…\s]*$/i

const ASSISTANT_TOPIC_RE =
  /\btu(?:s)?\s+(?:favorit\w*|gustos|fruta|comida|color|bebida|m[uú]sica|libro|animal|pel[ií]cula)\b/i

const USER_PREFERENCE_FOLLOWUP_RE =
  /^(?:y\s*)?(?:(?:la|el|los|las)\s+)?m[ií][oa]s?$/i

function stripOuterPunctuation(text?: string): string {
  return String(text || '')
    .trim()
    .replace(/^[¿¡\s]+/, '')
    .replace(/[?!.,;…\s]+$/, '')
}

export function isGreetingOnly(text?: string): boolean {
  return GREETING_ONLY_RE.test(stripOuterPunctuation(text))
}

export function isAssistantSelfAsk(text?: string): boolean {
  const q = stripOuterPunctuation(text)
  if (
    ASSISTANT_SELF_RE.test(q) ||
    ASSISTANT_COMPLEMENT_RE.test(q) ||
    ASSISTANT_TOPIC_RE.test(q)
  ) {
    return true
  }
  return ASSISTANT_POSSESSIVE_FOLLOWUP_RE.test(q)
}

export function isUserPreferenceFollowup(text?: string): boolean {
  return USER_PREFERENCE_FOLLOWUP_RE.test(stripOuterPunctuation(text))
}
