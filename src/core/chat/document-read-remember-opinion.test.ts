import { describe, it, expect } from 'vitest'
import {
  buildReadAndRememberOpinionBlock,
  ingestDocumentOffline
} from './document-read-remember'

describe('read-and-remember opinion (attach awareness)', () => {
  it('forbids asking the user to re-send the file and includes sample', () => {
    const full =
      'Capítulo 1\n\nNahum caminó bajo la luna de plata mientras Iris observaba desde el umbral. '.repeat(
        40
      )
    const state = ingestDocumentOffline(full, {
      convId: 'c1',
      fileName: 'The cat and the silver moon.docx'
    })
    const block = buildReadAndRememberOpinionBlock({
      state,
      fileName: 'The cat and the silver moon.docx',
      sampleBody: full.slice(0, 500)
    })
    expect(block).toMatch(/ARCHIVO|YA está adjunto|MODO_LEER_Y_RECORDAR/i)
    expect(block).toMatch(/PROHIBIDO pedir/i)
    expect(block).toMatch(/MUESTRA_DEL_INICIO/i)
    expect(block).toMatch(/Nahum|Iris/i)
    expect(block.toLowerCase()).not.toMatch(/pide que vuelvan a adjuntar/)
  })
})
