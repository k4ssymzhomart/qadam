import { describe, expect, it } from 'vitest'
import { rankTeamCalls } from '@/features/teams/rank'

const call = (id: string, ...titles: string[]) => ({ id, roles: titles.map((title) => ({ title })) })
const ids = (calls: { id: string }[]) => calls.map((c) => c.id)

describe('rankTeamCalls', () => {
  const calls = [call('a', 'спикер'), call('b', 'дизайнер'), call('c', 'Инженер'), call('d', 'designer', 'editor')]

  it('puts a call whose role matches a skill first', () => {
    expect(ids(rankTeamCalls(calls, ['дизайн']))).toEqual(['b', 'd', 'a', 'c'])
    expect(ids(rankTeamCalls(calls, ['лидерство', 'дизайн']))).toEqual(['b', 'd', 'a', 'c']) // a student of the seed
  })

  it('leaves out my teams', () => {
    expect(ids(rankTeamCalls(calls, ['дизайн'], ['b', 'c']))).toEqual(['d', 'a'])
  })

  it('puts the call with more matching roles in front', () => {
    expect(ids(rankTeamCalls(calls, ['Figma', 'монтаж видео']))).toEqual(['d', 'b', 'a', 'c'])
  })

  it('keeps the order it was given for equals, and the list itself', () => {
    expect(ids(rankTeamCalls(calls, []))).toEqual(['a', 'b', 'c', 'd'])
    const copy = structuredClone(calls)
    rankTeamCalls(calls, ['дизайн'])
    expect(calls).toEqual(copy)
  })

  it('knows what the students of the seed write', () => {
    const roles = [
      call('designer', 'дизайнер'),
      call('analyst', 'аналитик'),
      call('developer', 'developer'),
      call('researcher', 'исследователь'),
    ]
    const first = (skill: string) => rankTeamCalls(roles, [skill])[0]!.id
    expect(first('Python')).toBe('developer')
    expect(first('исследование')).toBe('researcher')
    expect(first('анализ данных')).toBe('analyst')
    expect(first('UX-дизайн')).toBe('designer')
    expect(first('зерттеу')).toBe('researcher')
    expect(first('бағдарламалау')).toBe('developer')
  })

  it('compares a custom role by its words', () => {
    const custom = [call('a', 'Спикер'), call('b', 'Инженер-электронщик'), call('c', '3D-печать')]
    expect(ids(rankTeamCalls(custom, ['электроника']))).toEqual(['b', 'a', 'c'])
    expect(ids(rankTeamCalls(custom, ['3D']))).toEqual(['c', 'a', 'b'])
  })

  it('does not take short or unrelated words for a match', () => {
    const roles = [call('a', 'спикер'), call('b', 'дизайнер'), call('c', 'разработчик')]
    for (const skill of ['спорт', 'экология', 'разговорный английский', 'дизель', '', ' ', 'и'])
      expect(ids(rankTeamCalls(roles, [skill]))).toEqual(['a', 'b', 'c'])
  })
})
