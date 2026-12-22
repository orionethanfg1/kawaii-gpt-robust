import { afterEach, describe, expect, it, vi } from 'vitest'
import * as documentAttach from '@core/chat/document-attach'
import { emptyDocReadingState } from '@core/chat/document-reading-state'
import { upsertDocReadingStates } from './documentReadingStore'
import { applyDocumentTurnPath } from './turn-document-path'

describe('turn-document-path X2', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('returns extraSystem unchanged when no docs/settings', async () => {
    const out = await applyDocumentTurnPath({
      convId: 'test-conv',
      trimmed: 'hola',
      attachments: [],
      settings: {},
      getMessages: () => [],
      extraSystem: 'BASE'
    })
    expect(out).toContain('BASE')
  })

  it('does not scan or hydrate old document attachments during unrelated chat', async () => {
    const hydrate = vi.spyOn(documentAttach, 'hydrateAttachmentTextsFromDisk')
    const messages = vi.fn(() => [
      {
        role: 'user',
        attachments: [
          {
            name: 'novela.pdf',
            filePath: 'C:\\books\\novela.pdf',
            mimeType: 'application/pdf',
            textContent: 'contenido previamente extraído'
          }
        ]
      }
    ])

    const out = await applyDocumentTurnPath({
      convId: 'casual-chat',
      trimmed: 'Sí mi amor, aquí estoy.',
      settings: {},
      getMessages: messages,
      extraSystem: 'BASE'
    })

    expect(out).toBe('BASE')
    expect(messages).not.toHaveBeenCalled()
    expect(hydrate).not.toHaveBeenCalled()
  })

  it('does not interpret a bare "sigue" as a document request without active reading', async () => {
    const hydrate = vi.spyOn(documentAttach, 'hydrateAttachmentTextsFromDisk')
    const messages = vi.fn(() => [])

    const out = await applyDocumentTurnPath({
      convId: 'no-active-reading',
      trimmed: 'sigue',
      settings: {},
      getMessages: messages,
      extraSystem: 'BASE'
    })

    expect(out).toBe('BASE')
    expect(messages).not.toHaveBeenCalled()
    expect(hydrate).not.toHaveBeenCalled()
  })

  it('uses saved memory for "qué dice el libro" without reopening historical attachments', async () => {
    const stored = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) || null,
      setItem: (key: string, value: string) => stored.set(key, value)
    })
    const base = emptyDocReadingState('remembered-book', 'novela.docx', 12000, 2)
    upsertDocReadingStates([
      Object.assign(base, {
        chapterIndex: 2,
        mode: 'read_and_remember',
        ingestComplete: true,
        rollingSummary: 'La novela sigue a una exploradora que descubre un reino oculto.',
        canonicalIndex: 'La protagonista descubre el reino y decide proteger a sus habitantes.',
        chapterMemories: [
          { index: 0, title: 'Capítulo 1', facts: 'La exploradora encuentra una carta.' },
          { index: 1, title: 'Capítulo 2', facts: 'La exploradora llega al reino oculto.' }
        ],
        uiSuspended: true
      })
    ])
    const hydrate = vi.spyOn(documentAttach, 'hydrateAttachmentTextsFromDisk')
    const messages = vi.fn(() => [
      {
        role: 'user',
        attachments: [
          {
            name: 'novela.docx',
            filePath: 'C:\\missing\\novela.docx',
            mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          }
        ]
      }
    ])

    const out = await applyDocumentTurnPath({
      convId: 'remembered-book',
      trimmed: '¿Qué dice el libro?',
      settings: {},
      getMessages: messages,
      extraSystem: 'BASE'
    })

    expect(out).toContain('DOC_INDEX canónico')
    expect(messages).not.toHaveBeenCalled()
    expect(hydrate).not.toHaveBeenCalled()
  })

  it('does not re-extract an attachment that already contains readable text', async () => {
    const ensure = vi.fn()
    const read = vi.fn()
    vi.stubGlobal('window', { kawaii: { filesEnsureDocExtract: ensure, filesReadTextPath: read } })
    const textContent = 'Texto extraído y completo del documento. '.repeat(8)

    const hydrated = await documentAttach.hydrateAttachmentTextsFromDisk([
      {
        name: 'novela.docx',
        filePath: 'C:\\books\\novela.docx',
        textContent
      }
    ])

    expect(hydrated[0].textContent).toBe(textContent)
    expect(ensure).not.toHaveBeenCalled()
    expect(read).not.toHaveBeenCalled()
  })
})
