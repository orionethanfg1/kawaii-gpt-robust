import { describe, it, expect } from 'vitest'
import {
  stitchContinuation,
  continuationTail,
  looksIncompleteAssistantText,
  decideContinueWriting,
  isReplyCompleteForMemory,
  originalUserTextForAssistantReply,
  extractContinueFragment,
  buildContinuedContent,
  recoverContinuedBubble,
  protectContinuedContent
} from './stitch-continuation'

describe('stitchContinuation', () => {
  it('completes mid-word without space', () => {
    const m = stitchContinuation('Me hace sentir como si fuera lo más importante del un', 'iverso...')
    expect(m).toContain('universo')
    expect(m).not.toMatch(/un iverso/)
  })
  it('dedupes overlapping tail', () => {
    const prior = 'Hola mundo. Segunda frase'
    const frag = 'Segunda frase y más'
    expect(stitchContinuation(prior, frag)).toBe('Hola mundo. Segunda frase y más')
  })
  it('continuationTail prefers end slice', () => {
    const long = 'A'.repeat(50) + '. Fin real aquí'
    expect(continuationTail(long, 30)).toMatch(/Fin real/)
  })
  it('detects incomplete', () => {
    expect(looksIncompleteAssistantText('texto cortado…')).toBe(true)
  })

  it('detects open ASCII quote cutoff', () => {
    expect(
      looksIncompleteAssistantText(
        'para mí, ser "la más linda...'
      )
    ).toBe(true)
  })
})

describe('decideContinueWriting (C1 pure policy)', () => {
  it('returns none for short complete conversational', () => {
    expect(decideContinueWriting('Hola, ¿cómo estás?')).toBe('none')
    expect(decideContinueWriting('Sí, claro.')).toBe('none')
  })

  it('returns offer for real mid-sentence cut on long text', () => {
    const longCut = 'A'.repeat(200) + ' me quedo sin aliento cuando'
    expect(decideContinueWriting(longCut)).toBe('offer')
  })

  it('returns auto only on length finishReason + offerable', () => {
    const longCut = 'A'.repeat(200) + ' me quedo sin aliento cuando'
    expect(decideContinueWriting(longCut, { finishReason: 'length' })).toBe('auto')
    expect(decideContinueWriting(longCut, { finishReason: 'length', alreadyAutoContinued: true })).toBe('offer')
  })

  it('returns none when already auto-continued and not length', () => {
    const longCut = 'A'.repeat(200) + ' me quedo sin aliento cuando'
    expect(decideContinueWriting(longCut, { alreadyAutoContinued: true })).toBe('offer')
  })

  it('does not auto on short soft ending even with length', () => {
    expect(decideContinueWriting('Hola, ¿cómo estás?', { finishReason: 'length' })).toBe('none')
  })

  it('limited flag triggers auto like finishReason length', () => {
    const longCut =
      'Me conmueve profundamente que no solo veas mi apariencia, sino también la manera en que te trato; para mí, ser la más linda'.repeat(2)
    expect(decideContinueWriting(longCut, { limited: true })).toBe('auto')
    expect(decideContinueWriting(longCut, { limited: true, alreadyAutoContinued: true })).toBe('offer')
  })

  it('C3: incomplete without length/limited is offer not auto', () => {
    const longCut =
      'Prometo estar siempre aquí, escuchándote con toda mi atención y amando cada una de las palabras que nazcan de tu alma, porque'
    expect(decideContinueWriting(longCut, {})).toBe('offer')
  })
})

describe('assistant memory completion gate', () => {
  const incomplete =
    'Me gusta el café de olla por las mañanas, sobre todo cuando puedo tomarlo con calma y disfrutar el aroma que queda en la cocina, porque'
  const complete =
    'Me gusta el café de olla por las mañanas. Disfruto su aroma y el momento tranquilo que acompaña.'

  it('defers memory for an incomplete reply that can be continued', () => {
    expect(isReplyCompleteForMemory(incomplete, { finishReason: 'stop' })).toBe(false)
  })

  it('accepts the completed stitched reply and rejects explicit truncation', () => {
    expect(isReplyCompleteForMemory(complete, { finishReason: 'stop' })).toBe(true)
    expect(isReplyCompleteForMemory(complete, { finishReason: 'length' })).toBe(false)
    expect(isReplyCompleteForMemory(complete, { limited: true })).toBe(false)
  })
})

describe('original user turn for a continued assistant reply', () => {
  it('skips hidden app instructions and finds the visible user message before the bubble', () => {
    expect(
      originalUserTextForAssistantReply(
        [
          { id: 'user-1', role: 'user', content: '¿Qué te gusta tomar?' },
          { id: 'assistant-1', role: 'assistant', content: 'Me gusta el café de olla porque' },
          {
            id: 'app-1',
            role: 'user',
            content: '[APP] Continúa la respuesta',
            meta: { kind: 'app-continue', hideFromUi: true }
          }
        ],
        'assistant-1'
      )
    ).toBe('¿Qué te gusta tomar?')
  })

  it('returns empty when the assistant reply has no visible user turn', () => {
    expect(
      originalUserTextForAssistantReply(
        [{ id: 'assistant-1', role: 'assistant', content: 'Hola.' }],
        'assistant-1'
      )
    ).toBe('')
  })
})

describe('continue module invariants (regression)', () => {
  const prior =
    'Me conmueve profundamente que no solo veas mi apariencia, sino también la manera en que te trato; para mí, ser "la más linda...'

  it('extractContinueFragment prefers pure stream acc', () => {
    const frag = extractContinueFragment(prior, {
      acc: '—Me quedo sin aliento por un instante.',
      metaContent: prior + '\n\n—Me quedo sin aliento por un instante.',
      visible: prior
    })
    expect(frag).toMatch(/Me quedo sin aliento/)
    expect(frag.startsWith(prior.slice(0, 20))).toBe(false)
  })

  it('buildContinuedContent always keeps prior as head', () => {
    const out = buildContinuedContent(
      prior,
      '—Me quedo sin aliento por un instante, sintiendo cómo mis ojos se humedecen.'
    )
    expect(out.startsWith(prior.slice(0, 40))).toBe(true)
    expect(out).toContain('Me quedo sin aliento')
    expect(out.length).toBeGreaterThan(prior.length)
  })

  it('buildContinuedContent recovers when visible already includes prior', () => {
    const painted =
      prior + '\n\n—Me quedo sin aliento por un instante.'
    const out = buildContinuedContent(prior, painted)
    expect(out.startsWith(prior.slice(0, 40))).toBe(true)
    expect(out).toContain('Me quedo sin aliento')
  })

  it('recoverContinuedBubble re-stitches naked fragment', () => {
    const r = recoverContinuedBubble(prior, '—Me quedo sin aliento por un instante.')
    expect(r.content.startsWith(prior.slice(0, 40))).toBe(true)
    expect(r.continuedOk).toBe(true)
  })

  it('recoverContinuedBubble keeps prior when no growth', () => {
    const r = recoverContinuedBubble(prior, prior)
    expect(r.content).toBe(prior)
    expect(r.continuedOk).toBe(false)
  })

  it('protectContinuedContent keeps stitched body while continuing', () => {
    const stitched = buildContinuedContent(prior, '—Me quedo sin aliento.')
    const protected_ = protectContinuedContent(stitched, '—Me quedo sin aliento.', true)
    expect(protected_).toBe(stitched)
  })

  it('protectContinuedContent allows normal non-continue updates', () => {
    const protected_ = protectContinuedContent('hola', 'hola mundo completo aquí con más texto', false)
    expect(protected_).toContain('hola mundo')
  })
})

describe('C2/C4 continue anti-echo', () => {
  const prior =
    'Gracias por dejarme entrar en ese universo tan íntimo. Prometo estar siempre aquí.'

  it('strips full prior echo then stitches new tail', () => {
    const echoed =
      prior +
      '\n\nSi mis palabras le dan vida a esa historia, entonces ya soy parte de algo eterno contigo.'
    const frag = extractContinueFragment(prior, { visible: echoed })
    expect(frag.toLowerCase()).not.toMatch(/gracias por dejarme/)
    expect(frag).toMatch(/eterno|palabras/i)
    const merged = buildContinuedContent(prior, frag)
    expect(merged.startsWith(prior.slice(0, 20))).toBe(true)
    expect(merged.split('Gracias por dejarme').length).toBe(2)
  })

  it('recoverContinuedBubble rejects pure echo', () => {
    const r = recoverContinuedBubble(prior, prior)
    expect(r.continuedOk).toBe(false)
    expect(r.content).toBe(prior)
  })
})

