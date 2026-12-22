import { describe, it, expect } from 'vitest'
import {
  classifyMemoryQueryKind,
  retrieveTypedMemory,
  indexUserMemoryItems
} from './memory-typed-retrieve'
import { buildSelectiveUserMemoryPrompt } from './user-memory'
import type { UserMemory } from './user-memory'

const sampleUser: UserMemory = {
  userName: 'Nahum',
  preferredName: 'amor',
  likes: ['café de olla', 'senderismo', 'jazz en vivo'],
  favorites: ['Moka pot'],
  goals: ['Terminar el libro de Michoacán'],
  currentFocus: 'diseños de piteado',
  people: [{ name: 'Mamá', relation: 'familia' }],
  facts: ['DOC_READ: capítulo 3 Iris', 'Viajó a Morelia en 2024'],
  standingInstructions: ['Hablarle de usted solo si lo pide'],
  updatedAt: Date.now()
}

describe('M3 typed memory retrieve', () => {
  it('classifies preference vs assistant_self vs greeting', () => {
    expect(classifyMemoryQueryKind('¿qué me gusta del café?')).toBe('preferences')
    expect(classifyMemoryQueryKind('¿qué te gusta a ti?')).toBe('assistant_self')
    expect(classifyMemoryQueryKind('hola')).toBe('greeting')
  })

  it('does not dump first likes on greeting', () => {
    const r = retrieveTypedMemory({ userText: 'hola', userMemory: sampleUser, charBudget: 400 })
    expect(r.kind).toBe('greeting')
    expect(r.items.every((i) => i.domain === 'identity' || i.domain === 'instruction')).toBe(
      true
    )
    expect(r.promptBlock).not.toMatch(/café de olla|senderismo/i)
  })

  it('keeps privileged intimacy memories out of general typed retrieval', () => {
    const privateFact = 'INTIMACY_FIRST: nos acercamos con calma en el jardín'
    const memory: UserMemory = {
      facts: [privateFact],
      factEntries: [{ text: privateFact, pinned: true }]
    }

    expect(indexUserMemoryItems(memory).some((item) => item.text.includes('INTIMACY_FIRST'))).toBe(
      false
    )
    const result = retrieveTypedMemory({
      userText: 'recuerda el jardín y cómo nos acercamos',
      userMemory: memory
    })
    expect(result.promptBlock).not.toContain(privateFact)
    expect(buildSelectiveUserMemoryPrompt(memory, '¿qué tiempo hará mañana?')).not.toContain(
      privateFact
    )
  })

  it('retrieves relevant preference on food query', () => {
    const r = retrieveTypedMemory({
      userText: '¿sigues recordando lo del café?',
      userMemory: sampleUser
    })
    expect(r.kind).toBe('preferences')
    expect(r.items.some((i) => /caf|moka/i.test(i.text))).toBe(true)
    expect(r.selectedIds.length).toBeGreaterThan(0)
  })

  it('returns empty preference match when query has no overlap and not preference-kind dump', () => {
    const r = retrieveTypedMemory({
      userText: '¿a qué hora sale el sol en Marte?',
      userMemory: sampleUser,
      charBudget: 300
    })
    // general + no token overlap → should not inject jazz/senderismo as filler
    expect(r.promptBlock).not.toMatch(/jazz en vivo|senderismo/i)
  })

  it('goals domain on project question', () => {
    const r = retrieveTypedMemory({
      userText: 'retomemos el proyecto de piteado',
      userMemory: sampleUser
    })
    expect(['goals', 'general', 'document']).toContain(r.kind)
    expect(r.items.some((i) => /piteado|Michoacán|libro/i.test(i.text))).toBe(true)
  })

  it('index assigns stable ids', () => {
    const items = indexUserMemoryItems(sampleUser)
    expect(items.every((i) => i.id.startsWith('u:'))).toBe(true)
    expect(items.some((i) => i.domain === 'preference')).toBe(true)
  })
})
