import { randomUUID } from 'node:crypto'

export type FileMutationClaims = {
  op: 'copy' | 'move' | 'rename' | 'trash' | 'write'
  path: string
  dest?: string
  newName?: string
  contentHash?: string
  sourceHash?: string
}

type StoredTicket = FileMutationClaims & { id: string; expiresAt: number }

export class FileMutationTicketStore {
  private readonly tickets = new Map<string, StoredTicket>()
  private readonly now: () => number
  private readonly createId: () => string

  constructor(options?: { now?: () => number; createId?: () => string }) {
    this.now = options?.now || Date.now
    this.createId = options?.createId || randomUUID
  }

  issue(claims: FileMutationClaims, ttlMs = 120_000): { ticket: string; expiresAt: number } {
    const now = this.now()
    for (const [id, ticket] of this.tickets) {
      if (ticket.expiresAt <= now) this.tickets.delete(id)
    }
    const ticket = this.createId()
    const expiresAt = now + ttlMs
    this.tickets.set(ticket, { ...claims, id: ticket, expiresAt })
    return { ticket, expiresAt }
  }

  consume(ticket: string, claims: FileMutationClaims): { ok: true } | { ok: false; error: string } {
    const stored = this.tickets.get(ticket)
    if (!stored) return { ok: false, error: 'Ticket inválido o ya usado' }
    if (stored.expiresAt <= this.now()) {
      this.tickets.delete(ticket)
      return { ok: false, error: 'Ticket expirado' }
    }
    const { id: _id, expiresAt: _expiresAt, ...storedClaims } = stored
    if (
      storedClaims.op !== claims.op ||
      storedClaims.path !== claims.path ||
      (storedClaims.dest || '') !== (claims.dest || '') ||
      (storedClaims.newName || '') !== (claims.newName || '') ||
      (storedClaims.contentHash || '') !== (claims.contentHash || '') ||
      (storedClaims.sourceHash || '') !== (claims.sourceHash || '')
    ) {
      return { ok: false, error: 'Ticket no corresponde a la operación aprobada' }
    }
    this.tickets.delete(ticket)
    return { ok: true }
  }
}
