export type MemorySourceReference =
  | {
      kind: 'conversation'
      conversationId: string
      messageId?: string
    }
  | {
      kind: 'document'
      conversationId: string
      documentKey: string
      fingerprint?: string
      section?: string
    }

export function normalizeMemorySourceReference(
  raw: unknown
): MemorySourceReference | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const value = raw as Record<string, unknown>
  const conversationId =
    typeof value.conversationId === 'string' ? value.conversationId.trim() : ''
  if (!conversationId) return undefined

  if (value.kind === 'conversation') {
    const messageId = typeof value.messageId === 'string' ? value.messageId.trim() : ''
    return {
      kind: 'conversation',
      conversationId,
      ...(messageId ? { messageId } : {})
    }
  }

  if (value.kind === 'document') {
    const documentKey = typeof value.documentKey === 'string' ? value.documentKey.trim() : ''
    if (!documentKey) return undefined
    const fingerprint = typeof value.fingerprint === 'string' ? value.fingerprint.trim() : ''
    const section = typeof value.section === 'string' ? value.section.trim() : ''
    return {
      kind: 'document',
      conversationId,
      documentKey,
      ...(fingerprint ? { fingerprint } : {}),
      ...(section ? { section } : {})
    }
  }

  return undefined
}

export function createMemoryRecordId(prefix = 'memory'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}
