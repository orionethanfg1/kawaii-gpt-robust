import { describe, it, expect } from 'vitest'
import {
  createDurableGoal,
  upsertDurableGoal,
  listEligibleGoals,
  eligibleGoalTitles,
  migrateLegacyGoalStrings,
  buildGoalsContextBlock,
  extractExplicitDurableGoal,
  markGoalStatus,
  noteGoalProgress,
  normalizeGoalTitle
} from './memory-goals'

describe('M4 durable goals', () => {
  it('rejects casual titles', () => {
    expect(normalizeGoalTitle('un café')).toBe('')
    expect(createDurableGoal({ title: 'foto principal' })).toBeNull()
  })

  it('creates and lists eligible accepted goals only', () => {
    const a = createDurableGoal({
      title: 'Completar diseños de piteado Michoacán',
      source: 'user_explicit'
    })!
    const b = createDurableGoal({
      title: 'Cambiar avatar',
      source: 'assistant_proposed',
      accepted: false
    })!
    const list = upsertDurableGoal(upsertDurableGoal([], a), b)
    const el = listEligibleGoals(list)
    expect(el.map((g) => g.title)).toEqual([a.title])
    expect(eligibleGoalTitles(list).join(' ')).toMatch(/piteado/i)
  })

  it('migrates legacy strings without duplicating', () => {
    const a = createDurableGoal({ title: 'Terminar el libro' })!
    const list = migrateLegacyGoalStrings([a], ['Terminar el libro', 'Visitar un bosque celta'])
    expect(list.length).toBe(2)
    expect(list.map((g) => g.title).join(' ')).toMatch(/bosque/i)
  })

  it('notes progress and builds host block', () => {
    let list = [createDurableGoal({ title: 'Colección Michoacán' })!]
    list = noteGoalProgress(list, 'Colección Michoacán', 'faltan espacios del fajo', 'bocetos pendientes')
    const block = buildGoalsContextBlock(list)
    expect(block).toMatch(/OBJETIVOS_DURABLES/)
    expect(block).toMatch(/fajo|bocetos/i)
    list = markGoalStatus(list, 'Colección Michoacán', 'completed')
    expect(listEligibleGoals(list)).toHaveLength(0)
  })

  it('extracts only explicit goal language', () => {
    expect(extractExplicitDurableGoal('quiero un abrazo')).toBeNull()
    const g = extractExplicitDurableGoal('Mi objetivo es terminar los bocetos de Michoacán este mes')
    expect(g?.title).toMatch(/bocetos/i)
  })
})
