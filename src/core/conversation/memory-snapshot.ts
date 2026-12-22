export type MemorySnapshotInput = {
  createdAt?: number
  appVersion: string
  sources: Record<string, unknown>
}

export type MemorySnapshot = {
  schemaVersion: 1
  createdAt: number
  appVersion: string
  sources: Record<string, unknown>
  sha256?: string
}

export type SnapshotIssue = {
  kind: 'duplicate' | 'contradiction' | 'oversized' | 'unknown-origin' | 'sparse' | 'other'
  source: string
  path: string
  detail: string
  severity: 'info' | 'warn'
}

export type SnapshotAnalysis = {
  issues: SnapshotIssue[]
  counts: Record<string, number>
  hasDuplicates: boolean
  hasContradictions: boolean
  hasOversizedEntries: boolean
}

const REVIEWABLE_FACT_LIMIT = 1200
const MEMORY_ARRAY_KEYS = [
  'likes',
  'dislikes',
  'facts',
  'factEntries',
  'goals',
  'people',
  'emotionalNotes'
] as const

export type ImportChange = {
  source: string
  action: 'replace' | 'skip'
  detail: string
}

export type ImportPreview = {
  ok: boolean
  reason?: string
  proposedSources: Record<string, unknown>
  changes: ImportChange[]
}

export async function createMemorySnapshot(input: MemorySnapshotInput): Promise<MemorySnapshot> {
  const snapshot: MemorySnapshot = {
    schemaVersion: 1,
    createdAt: input.createdAt ?? Date.now(),
    appVersion: input.appVersion,
    sources: structuredClone(input.sources) // deep copy, never mutate caller
  }
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(JSON.stringify(snapshot))
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    snapshot.sha256 = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, '0')
    ).join('')
  }
  return snapshot
}

/** Pure analysis: report issues without modifying snapshot or sources. */
export function analyzeMemorySnapshot(snapshot: MemorySnapshot): SnapshotAnalysis {
  const issues: SnapshotIssue[] = []
  const counts: Record<string, number> = {}

  for (const [key, value] of Object.entries(snapshot.sources || {})) {
    counts[key] = countLeaves(value)
    if (value == null) {
      issues.push({
        kind: 'unknown-origin',
        source: key,
        path: key,
        detail: 'Source is null or missing',
        severity: 'info'
      })
      continue
    }
    inspectSnapshotNode(value, key, key, issues)
  }

  return {
    issues,
    counts,
    hasDuplicates: issues.some((i) => i.kind === 'duplicate'),
    hasContradictions: issues.some((i) => i.kind === 'contradiction'),
    hasOversizedEntries: issues.some((i) => i.kind === 'oversized')
  }
}

function inspectSnapshotNode(
  value: unknown,
  source: string,
  path: string,
  issues: SnapshotIssue[],
  isMemoryArray = false
): void {
  if (Array.isArray(value)) {
    if (!isMemoryArray) reportDuplicates(value, source, path, issues)
    value.forEach((item, idx) => inspectSnapshotNode(item, source, `${path}[${idx}]`, issues))
    return
  }
  if (!value || typeof value !== 'object') return

  const obj = value as Record<string, unknown>
  for (const arrayKey of MEMORY_ARRAY_KEYS) {
    const entries = obj[arrayKey]
    if (!Array.isArray(entries)) continue
    const arrayPath = `${path}.${arrayKey}`
    reportDuplicates(entries, source, arrayPath, issues)
    if (arrayKey === 'facts' || arrayKey === 'factEntries') {
      entries.forEach((entry, idx) => {
        const text = memoryEntryText(entry)
        if (text && text.length > REVIEWABLE_FACT_LIMIT) {
          issues.push({
            kind: 'oversized',
            source,
            path: `${arrayPath}[${idx}]`,
            detail: `Fact exceeds the ${REVIEWABLE_FACT_LIMIT}-character review threshold`,
            severity: 'warn'
          })
        }
      })
    }
  }

  const likes = Array.isArray(obj.likes) ? obj.likes : []
  const dislikes = Array.isArray(obj.dislikes) ? obj.dislikes : []
  const likeSet = new Set(likes.map(memoryEntryText).map(normalizeMemoryText).filter(Boolean))
  dislikes.forEach((entry, idx) => {
    const normalized = normalizeMemoryText(memoryEntryText(entry))
    if (normalized && likeSet.has(normalized)) {
      issues.push({
        kind: 'contradiction',
        source,
        path: `${path}.dislikes[${idx}]`,
        detail: 'The same normalized entry appears in likes and dislikes',
        severity: 'warn'
      })
    }
  })

  const preferredName = normalizeMemoryText(
    typeof obj.preferredName === 'string' ? obj.preferredName : ''
  )
  const userName = normalizeMemoryText(typeof obj.userName === 'string' ? obj.userName : '')
  if (preferredName && userName && preferredName !== userName) {
    issues.push({
      kind: 'contradiction',
      source,
      path: `${path}.preferredName`,
      detail: 'preferredName and userName differ',
      severity: 'info'
    })
  }

  if (isArchivePath(path) && obj.status === 'unavailable') {
    issues.push({
      kind: 'sparse',
      source,
      path,
      detail: 'Archive unavailable',
      severity: 'info'
    })
  }

  for (const [childKey, child] of Object.entries(obj)) {
    inspectSnapshotNode(
      child,
      source,
      `${path}.${childKey}`,
      issues,
      (MEMORY_ARRAY_KEYS as readonly string[]).includes(childKey)
    )
  }
}

function reportDuplicates(
  entries: unknown[],
  source: string,
  path: string,
  issues: SnapshotIssue[]
): void {
  const seen = new Set<string>()
  entries.forEach((entry, idx) => {
    const signature = normalizeMemoryText(memoryEntryText(entry)) || stableJson(entry)
    if (seen.has(signature)) {
      issues.push({
        kind: 'duplicate',
        source,
        path: `${path}[${idx}]`,
        detail: 'Duplicate normalized entry',
        severity: 'warn'
      })
    } else if (signature) {
      seen.add(signature)
    }
  })
}

function memoryEntryText(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const text = (value as Record<string, unknown>).text
    if (typeof text === 'string') return text.trim()
  }
  return ''
}

function normalizeMemoryText(value: string): string {
  const preservedEnye = value.toLowerCase().replace(/ñ/g, '\uE000')
  return preservedEnye
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\uE000/g, 'ñ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function stableJson(value: unknown): string {
  try {
    return JSON.stringify(value) || ''
  } catch {
    return ''
  }
}

function isArchivePath(path: string): boolean {
  return /(?:^|\.)(?:archives|overflow)(?:\.|$)/.test(path)
}

/** Verify a snapshot can be re-imported: hash matches and structure is intact. Pure, no mutation. */
export async function verifyMemorySnapshot(snapshot: MemorySnapshot): Promise<{ ok: boolean; reason?: string }> {
  if (snapshot.schemaVersion !== 1) return { ok: false, reason: 'unsupported schema' }
  if (!snapshot.sources || typeof snapshot.sources !== 'object') return { ok: false, reason: 'missing sources' }
  if (snapshot.sha256) {
    const { sha256, ...rest } = snapshot
    const bytes = new TextEncoder().encode(JSON.stringify(rest))
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', bytes)
      const computed = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
      if (computed !== sha256) return { ok: false, reason: 'hash mismatch' }
    }
  }
  return { ok: true }
}

/**
 * Pure preview of importing a snapshot over current sources.
 * Never mutates inputs. Returns proposed sources only after verification.
 * Caller decides whether to apply the proposedSources.
 */
export async function previewMemoryImport(
  currentSources: Record<string, unknown>,
  snapshot: MemorySnapshot
): Promise<ImportPreview> {
  const verify = await verifyMemorySnapshot(snapshot)
  if (!verify.ok) {
    return {
      ok: false,
      reason: verify.reason,
      proposedSources: structuredClone(currentSources),
      changes: []
    }
  }

  const proposed = structuredClone(currentSources)
  const changes: ImportChange[] = []

  for (const [key, snapValue] of Object.entries(snapshot.sources || {})) {
    const currentValue = proposed[key]
    if (JSON.stringify(currentValue) === JSON.stringify(snapValue)) {
      changes.push({ source: key, action: 'skip', detail: 'identical' })
      continue
    }
    proposed[key] = structuredClone(snapValue)
    changes.push({ source: key, action: 'replace', detail: 'replaced with snapshot value' })
  }

  return { ok: true, proposedSources: proposed, changes }
}

export type ApplyImportResult = {
  ok: boolean
  reason?: string
  /** New sources object; never the same reference as currentSources when ok. */
  appliedSources: Record<string, unknown>
  changes: ImportChange[]
}

/**
 * Apply a verified import preview. Requires explicit confirm=true.
 * Never mutates currentSources, snapshot, or preview.proposedSources.
 * Without confirm, returns current deep-clone and ok:false.
 */
export async function applyMemoryImport(
  currentSources: Record<string, unknown>,
  snapshot: MemorySnapshot,
  opts: { confirm: boolean; preview?: ImportPreview }
): Promise<ApplyImportResult> {
  if (!opts.confirm) {
    return {
      ok: false,
      reason: 'confirmation required',
      appliedSources: structuredClone(currentSources),
      changes: []
    }
  }
  const preview =
    opts.preview ?? (await previewMemoryImport(currentSources, snapshot))
  if (!preview.ok) {
    return {
      ok: false,
      reason: preview.reason || 'preview rejected',
      appliedSources: structuredClone(currentSources),
      changes: preview.changes || []
    }
  }
  // Re-verify snapshot so a stale preview cannot apply tampered data
  const verify = await verifyMemorySnapshot(snapshot)
  if (!verify.ok) {
    return {
      ok: false,
      reason: verify.reason || 'snapshot invalid',
      appliedSources: structuredClone(currentSources),
      changes: []
    }
  }
  return {
    ok: true,
    appliedSources: structuredClone(preview.proposedSources),
    changes: preview.changes.map((c) => ({ ...c }))
  }
}

function countLeaves(v: unknown): number {
  if (v == null || typeof v !== 'object') return 1
  if (Array.isArray(v)) return v.reduce((n, x) => n + countLeaves(x), 0)
  return Object.values(v).reduce((n, x) => n + countLeaves(x), 0)
}


/** Keys under settingsStore source that map 1:1 to settings fields. */
export const MEMORY_SETTINGS_SOURCE_KEYS = [
  'userMemory',
  'assistantMemory',
  'memoryEpisodes',
  'relationshipState',
  'userMood',
  'assistantMood',
  'memoryOnboarding',
  'assistantMemoryTurnReceipts',
  'assistantMemoryForgottenReceipts'
] as const

export type MemorySettingsKey = (typeof MEMORY_SETTINGS_SOURCE_KEYS)[number]

/**
 * Pure: extract a settings patch from appliedSources after confirm.
 * Only settingsStore (or flat keys) are applied; mirrors/archives are reported, not written here.
 * Never mutates inputs.
 */
export function settingsPatchFromAppliedSources(
  appliedSources: Record<string, unknown>
): { patch: Record<string, unknown>; skipped: string[] } {
  const skipped: string[] = []
  const patch: Record<string, unknown> = {}
  const nested = appliedSources.settingsStore
  const bag =
    nested && typeof nested === 'object' && !Array.isArray(nested)
      ? (nested as Record<string, unknown>)
      : appliedSources
  for (const key of MEMORY_SETTINGS_SOURCE_KEYS) {
    if (key in bag && bag[key] !== undefined) {
      patch[key] = structuredClone(bag[key])
    }
  }
  for (const key of Object.keys(appliedSources)) {
    if (key === 'settingsStore') continue
    if ((MEMORY_SETTINGS_SOURCE_KEYS as readonly string[]).includes(key)) continue
    skipped.push(key)
  }
  return { patch, skipped }
}

/**
 * Build the canonical sources object for export (pure assembly; caller supplies values).
 * Keeps export modular and testable without touching stores.
 */
export function buildMemorySnapshotSources(parts: {
  settingsStore: Record<string, unknown>
  persistedSettings?: Record<string, unknown>
  assistantMirror?: unknown
  userMemoryBackups?: unknown
  episodeMigrationBackup?: unknown
  archives?: Record<string, unknown>
}): Record<string, unknown> {
  return structuredClone({
    settingsStore: parts.settingsStore,
    ...(parts.persistedSettings !== undefined
      ? { persistedSettings: parts.persistedSettings }
      : {}),
    ...(parts.assistantMirror !== undefined ? { assistantMirror: parts.assistantMirror } : {}),
    ...(parts.userMemoryBackups !== undefined
      ? { userMemoryBackups: parts.userMemoryBackups }
      : {}),
    ...(parts.episodeMigrationBackup !== undefined
      ? { episodeMigrationBackup: parts.episodeMigrationBackup }
      : {}),
    ...(parts.archives !== undefined ? { archives: parts.archives } : {})
  })
}
