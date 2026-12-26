import { describe, expect, it, vi } from 'vitest'
import ru from '../../../messages/ru.json'
import { ROLE_PRESETS, roleLabel, rolePreset, roleWord } from '@/features/teams/roles'

const t = vi.fn((key: string) => `teams.${key}`)

describe('rolePreset', () => {
  it('knows the keys and the words of the seed, in any case', () => {
    expect(ROLE_PRESETS).toEqual(['designer', 'developer', 'analyst', 'researcher', 'speaker', 'editor'])
    for (const preset of ROLE_PRESETS) expect(rolePreset(preset)).toBe(preset)
    expect(
      ['дизайнер', 'Разработчик', 'АНАЛИТИК', ' исследователь ', 'спикер', 'монтажёр', 'монтажер'].map(rolePreset),
    ).toEqual(['designer', 'developer', 'analyst', 'researcher', 'speaker', 'editor', 'editor'])
  })

  it('leaves everything else to the students', () => {
    for (const title of ['Инженер 3D', 'дизайнер одежды', '', 'constructor', 'toString'])
      expect(rolePreset(title)).toBeNull()
  })
})

describe('roleLabel', () => {
  it('gives the reader the word of their language', () => {
    expect(roleLabel('designer', t)).toBe('teams.role.designer')
    expect(roleLabel('дизайнер', t)).toBe('teams.role.designer')
    expect(ROLE_PRESETS.map((preset) => roleLabel(preset, t))).toEqual(ROLE_PRESETS.map((p) => `teams.role.${p}`))
  })

  it('returns a custom title as it is', () => {
    expect(roleLabel('Инженер 3D', t)).toBe('Инженер 3D')
  })

  it('reads a missing title as «any role», so that no sentence has a hole', () => {
    expect(roleLabel('', t)).toBe('teams.anyRole')
    expect(roleLabel('  ', t)).toBe('teams.anyRole')
  })

  it('has copy for every preset', () => {
    const teams = (ru as { teams?: { role?: Record<string, string>; anyRole?: string } }).teams
    expect(Object.keys(teams?.role ?? {}).sort()).toEqual([...ROLE_PRESETS].sort())
    expect(teams?.anyRole).toBeTruthy()
  })
})

it('roleWord: a role of the list is a word of the sentence, a title of one’s own stays as it was typed', () => {
  const say = (title: string) => roleWord(title, (key) => (key === 'role.designer' ? 'Дизайнер' : key), 'ru')
  expect([say('designer'), say('дизайнер'), say('Инженер 3D')]).toEqual(['дизайнер', 'дизайнер', 'Инженер 3D'])
})
