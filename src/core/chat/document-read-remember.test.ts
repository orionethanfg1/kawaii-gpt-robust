import { describe, it, expect } from 'vitest'
import {
  shouldPreferReadAndRemember,
  ingestDocumentOffline,
  detectDocSeekIntent,
  seekAndRereadPassage,
  applyDocMemoryRefinement,
  buildReadAndRememberOpinionBlock,
  explicitlyRequestsDocSource
} from './document-read-remember'
import { buildCanonicalIndexBlock } from './document-ingest-etl'

const BOOK =
  'Capítulo 1\n\nHabía una vez un bosque y una princesa celta.\n\n' +
  'Capítulo 2\n\nEl héroe cruzó el río bajo la luna.\n\n' +
  'Capítulo 3\n\nAl final encontraron paz en el castillo.\n\n' +
  'x'.repeat(30_000)

describe('read_and_remember', () => {
  it('prefers mode for large docs', () => {
    expect(shouldPreferReadAndRemember({ totalChars: 50_000 })).toBe('read_and_remember')
    expect(shouldPreferReadAndRemember({ totalChars: 1000 })).toBe('progressive')
    expect(shouldPreferReadAndRemember({ totalChars: 1000, fileName: 'novela.docx' })).toBe(
      'read_and_remember'
    )
    expect(
      shouldPreferReadAndRemember({
        totalChars: 50_000,
        userMessage: 'continuar lectura por capítulo'
      })
    ).toBe('progressive')
    expect(
      shouldPreferReadAndRemember({
        totalChars: 1000,
        fileName: 'novela.docx',
        userMessage: 'continúa leyendo capítulo por capítulo'
      })
    ).toBe('progressive')
  })

  it('ingests offline without LLM', () => {
    const st = ingestDocumentOffline(BOOK, { convId: 'c1', fileName: 'saga.md' })
    expect(st.mode).toBe('read_and_remember')
    expect(st.ingestComplete).toBe(true)
    expect((st.chapterMemories || []).length).toBeGreaterThanOrEqual(2)
    expect(st.rollingSummary.length).toBeGreaterThan(20)
  })

  it('seek by chapter number enriches memory', () => {
    const st = ingestDocumentOffline(BOOK, { convId: 'c1', fileName: 'saga.md' })
    const hit = seekAndRereadPassage({
      fullText: BOOK,
      state: st,
      chapterNum: 2
    })
    expect(hit.found).toBe(true)
    expect(hit.body).toMatch(/río|luna/i)
    const mem = hit.state.chapterMemories?.find((m) => m.index === 1)
    expect(mem && mem.visits >= 1).toBe(true)
  })

  it('detectDocSeekIntent', () => {
    expect(detectDocSeekIntent('qué pasaba en el capítulo 3').seek).toBe(true)
    expect(detectDocSeekIntent('capítulo 2').chapterNum).toBe(2)
    expect(detectDocSeekIntent('¿Qué opinas del libro?').seek).toBe(false)
    expect(detectDocSeekIntent('hola qué tal').seek).toBe(false)
    expect(explicitlyRequestsDocSource('relee el capítulo 2')).toBe(true)
    expect(explicitlyRequestsDocSource('¿Qué dice el libro?')).toBe(false)
  })

  it('refines global and chapter memories from validated JSON only', () => {
    const state = ingestDocumentOffline(BOOK, { convId: 'c1', fileName: 'saga.docx' })
    const first = state.chapterMemories?.[0]
    expect(first).toBeDefined()
    const refined = applyDocMemoryRefinement(
      state,
      JSON.stringify({
        summary: 'Resumen global refinado con los hechos principales de la historia y sus personajes.',
        chapters: [{ index: first!.index, summary: 'La protagonista descubre una pista que cambia su objetivo.' }]
      })
    )

    expect(refined?.rollingSummary).toContain('Resumen global refinado')
    expect(refined?.chapterMemories?.find((chapter) => chapter.index === first!.index)?.facts).toContain(
      'descubre una pista'
    )
    expect(applyDocMemoryRefinement(state, '{"summary":')).toBeNull()
  })

  it('asks for one visible global response, not chapter-by-chapter messages', () => {
    const state = ingestDocumentOffline(BOOK, { convId: 'c1', fileName: 'saga.docx' })
    const prompt = buildReadAndRememberOpinionBlock({ state })
    expect(prompt).toContain('UN solo resumen global')
    expect(prompt).toContain('no hagas un resumen ni una respuesta por capítulo')
  })

  it('retrieves a requested chapter from memory without including unrelated chapter entries', () => {
    const state = ingestDocumentOffline(BOOK, { convId: 'c1', fileName: 'saga.docx' })
    const block = buildCanonicalIndexBlock(
      { ...state, canonicalIndex: 'Índice general de la saga.' },
      '¿Qué pasaba en el capítulo 2?'
    )
    expect(block).toContain('#2')
    expect(block).not.toContain('#1')
  })
})
