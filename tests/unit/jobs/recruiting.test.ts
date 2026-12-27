// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { placeFor, suits, type Call } from '@/features/jobs/recruiting'

describe('a place that suits a student', () => {
  it('is one that Home would put first', () => {
    expect(suits('designer', ['Figma'])).toBe(true)
    expect(suits('Дизайнер', ['графический дизайн'])).toBe(true)
    expect(suits('developer', ['Figma', 'плавание'])).toBe(false)
  })
  it('is one whose very name stands among the skills', () => {
    expect(suits('Editor', ['editor'])).toBe(true)
    expect(suits(' Звукорежиссёр ', ['звукорежиссёр'])).toBe(true)
  })
  it('is none for somebody without skills', () => {
    expect(suits('designer', [])).toBe(false)
  })
})

describe('whom a team is announced to', () => {
  const call: Call = {
    id: 'eco',
    name: 'EcoBot',
    schoolId: 'binom',
    titles: ['developer', 'designer'],
    involved: new Set(['member', 'applicant']),
  }
  const student = (id: string, skills: string[], schoolId: string | null = 'binom') => ({ id, skills, schoolId })

  it('is a student of the school, with the place that suits them', () => {
    expect(placeFor(call, student('dana', ['Figma']))).toBe('designer')
    expect(placeFor(call, student('timur', ['Python', 'Figma']))).toBe('developer')
    expect(placeFor(call, student('alina', ['плавание']))).toBeNull()
  })
  it('is nobody in the team, nobody who has applied, and nobody of another school', () => {
    expect(placeFor(call, student('member', ['Figma']))).toBeNull()
    expect(placeFor(call, student('applicant', ['Figma']))).toBeNull()
    expect(placeFor(call, student('dana', ['Figma'], 'lyceum'))).toBeNull()
    expect(placeFor(call, student('dana', ['Figma'], null))).toBeNull()
  })
})
