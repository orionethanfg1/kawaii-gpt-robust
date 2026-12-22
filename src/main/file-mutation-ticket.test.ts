import { describe, expect, it } from 'vitest'
import { FileMutationTicketStore, type FileMutationClaims } from './file-mutation-ticket'

const claims: FileMutationClaims = {
  op: 'move',
  path: 'C:\\app\\userData\\user-uploads\\draft.txt',
  dest: 'C:\\app\\userData\\app-context\\draft.txt'
}

describe('FileMutationTicketStore', () => {
  it('binds a one-use ticket to operation, source, and destination', () => {
    const store = new FileMutationTicketStore({ now: () => 10, createId: () => 'ticket-1' })
    const { ticket } = store.issue(claims)

    expect(store.consume(ticket, { ...claims, dest: 'C:\\app\\userData\\backups\\draft.txt' }).ok).toBe(false)
    expect(store.consume(ticket, claims).ok).toBe(true)
    expect(store.consume(ticket, claims)).toEqual({ ok: false, error: 'Ticket inválido o ya usado' })
  })

  it('expires tickets and binds file edits to the exact content hash', () => {
    let now = 100
    const store = new FileMutationTicketStore({ now: () => now, createId: () => 'ticket-2' })
    const edit = {
      op: 'write',
      path: 'C:\\app\\userData\\app-context\\notes.txt',
      contentHash: 'approved-content-hash',
      sourceHash: 'approved-source-hash'
    } as const
    const { ticket } = store.issue(edit, 5)

    expect(store.consume(ticket, { ...edit, contentHash: 'different-content-hash' }).ok).toBe(
      false
    )
    expect(store.consume(ticket, { ...edit, sourceHash: 'changed-source-hash' }).ok).toBe(false)
    now = 105
    expect(store.consume(ticket, edit)).toEqual({ ok: false, error: 'Ticket expirado' })
  })
})
