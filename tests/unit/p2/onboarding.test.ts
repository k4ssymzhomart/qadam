import { describe, expect, it } from 'vitest'
import { categories, isCategory } from '@/config/categories'
import { onViolet } from '@/config/art'
import { subjects } from '@/config/subjects'
import { afterStep3, completeStep, firstUnanswered, parseDraft } from '@/features/onboarding/draft'
import { Interests, OnboardingInput, pseudonymProblem } from '@/features/onboarding/schemas'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'

const schoolId = '20000000-0000-4000-a000-000000000001'
const student = { role: 'student', firstName: ' Аружан ', lastName: 'Сериккызы', schoolId, grade: 9, consent: true }

describe('subjects and categories (P2 §5.5, docs/02 §4.8)', () => {
  it('has 15 subjects and 12 categories, each with copy in three languages', () => {
    expect(subjects).toHaveLength(15)
    expect(categories.map((c) => c.key)).toHaveLength(12)
    for (const m of [ru, kk, en]) {
      expect(Object.keys(m.common.subjects)).toEqual([...subjects])
      expect(Object.keys(m.categories)).toEqual(categories.map((c) => c.key))
    }
  })

  it('uses only art that may sit on violet', () => {
    for (const c of categories) expect(onViolet(c.art), c.key).not.toBe('unsafe')
    expect(isCategory('ecology')).toBe(true)
    expect(isCategory('toString')).toBe(false)
  })
})

describe('OnboardingInput', () => {
  it('accepts a student and trims names', () => {
    const parsed = OnboardingInput.parse({ ...student, joinCode: ' binom1 ' })
    expect(parsed).toMatchObject({ role: 'student', firstName: 'Аружан', joinCode: 'BINOM1', grade: 9 })
  })

  it('lets a mistyped school code through: the server leaves membership unconfirmed (docs/02 §7.3)', () => {
    expect(OnboardingInput.parse({ ...student, joinCode: 'bin' })).toMatchObject({ joinCode: 'BIN' })
    expect(OnboardingInput.parse({ ...student, joinCode: '  ' })).not.toHaveProperty('joinCode', '')
  })

  it.each([
    ['no consent', { consent: false }],
    ['grade 4', { grade: 4 }],
    ['grade 12', { grade: 12 }],
    ['grade 9.5', { grade: 9.5 }],
    ['blank name', { firstName: '   ' }],
    ['61-character name', { lastName: 'а'.repeat(61) }],
    ['bad school', { schoolId: 'binom' }],
    ['staff role', { role: 'school_admin' }],
    ['admin role', { role: 'admin' }],
  ])('refuses %s', (_name, patch) => {
    expect(OnboardingInput.safeParse({ ...student, ...patch }).success).toBe(false)
  })

  it('accepts a teacher with known subjects and a deputy request', () => {
    const teacher = {
      role: 'teacher',
      firstName: 'Гүлнара',
      lastName: 'Ахметова',
      patronymic: '',
      schoolId,
      consent: true,
    }
    const parsed = OnboardingInput.parse({ ...teacher, displayName: 'Гүлнара апай', subjects: ['math'], deputy: true })
    expect(parsed).toMatchObject({ displayName: 'Гүлнара апай', subjects: ['math'], deputy: true })
    expect(parsed).not.toHaveProperty('patronymic', '')
    const wrong = { ...teacher, displayName: 'Гүлнара апай', subjects: ['alchemy'], deputy: false }
    expect(OnboardingInput.safeParse(wrong).success).toBe(false)
  })

  it('accepts a committee member only with a well-formed invite', () => {
    const member = { role: 'committee', firstName: 'Дана', lastName: 'Омарова', consent: true, position: 'Менеджер' }
    expect(OnboardingInput.parse({ ...member, inviteCode: 'demo 0001' })).toMatchObject({ inviteCode: 'KOM-DEMO-0001' })
    expect(OnboardingInput.safeParse({ ...member, inviteCode: 'demo' }).success).toBe(false)
  })
})

describe('interests and pseudonym', () => {
  it('takes up to five distinct category keys', () => {
    expect(Interests.parse(['ecology', 'it', 'ecology'])).toEqual(['ecology', 'it'])
    expect(Interests.safeParse(['ecology', 'it', 'sport', 'art', 'media', 'city']).success).toBe(false)
    expect(Interests.safeParse(['экология']).success).toBe(false)
  })

  it('checks length, characters, banned words and real names (US-PRIV-01)', () => {
    const me = { firstName: 'Аружан', lastName: 'Сериккызы' }
    for (const fine of ['Тихий Барс', 'Barys_07', 'Ақ-құс', 'a.b', 'Сериккызыл'])
      expect(pseudonymProblem(fine, me)).toBeNull()
    for (const bad of ['ab', 'а'.repeat(21), 'a@b.c', '<b>x', 'барс!', '   '])
      expect(pseudonymProblem(bad, me)).toBe('privacy.pseudonymRules')
    for (const bad of ['Qadam', 'Админ Барс', 'ADMIN', 'учитель7', 'Завуч', 'Moderator'])
      expect(pseudonymProblem(bad, me), bad).toBe('errors.pseudonym_banned')
    for (const bad of ['аружан', ' АРУЖАН ', 'Аружан 2010', 'сериккызы'])
      expect(pseudonymProblem(bad, me), bad).toBe('errors.pseudonym_real_name')
    // ordinary words that merely contain a banned one
    for (const fine of ['Мандарин', 'Badminton']) expect(pseudonymProblem(fine, me), fine).toBeNull()
  })
})

describe('draft (qadam:onb:v1)', () => {
  const names = { v: 1, role: 'student', step: 1, firstName: 'Аружан', lastName: 'С', consent: true } as const

  it('resumes a student at the first unanswered step', () => {
    expect(firstUnanswered(parseDraft(null))).toBe(0)
    expect(firstUnanswered({ v: 1, role: 'student', step: 1 })).toBe(1)
    expect(firstUnanswered({ ...names, consent: false })).toBe(1)
    expect(firstUnanswered(names)).toBe(2)
    expect(firstUnanswered({ ...names, schoolId })).toBe(3)
    expect(firstUnanswered({ ...names, schoolId, grade: 9 })).toBe(3) // answered but never saved: submit again
  })

  it('resumes after step 3 from the remaining list, step 6 only from grade 9', () => {
    expect(afterStep3(8).remaining).toEqual([4, 5])
    expect(afterStep3(9).remaining).toEqual([4, 5, 6])
    const next = completeStep(afterStep3(9), 4)
    expect(next && firstUnanswered(next)).toBe(5)
    expect(completeStep({ v: 1, phase: 'after', remaining: [6] }, 6)).toBeNull()
  })

  it('resumes teachers and committee members', () => {
    const teacher = { ...names, role: 'teacher' } as const
    expect(firstUnanswered(teacher)).toBe(2)
    expect(firstUnanswered({ ...teacher, displayName: 'Аружан апай', schoolId })).toBe(4)
    expect(firstUnanswered({ ...teacher, displayName: 'Аружан апай', schoolId, subjects: [] })).toBe(5)
    expect(firstUnanswered({ v: 1, role: 'committee', step: 1 })).toBe(1)
    expect(firstUnanswered({ v: 1, role: 'committee', step: 2, inviteCode: 'KOM-DEMO-0001' })).toBe(2)
  })

  it('ignores anything unreadable', () => {
    for (const raw of [
      '{',
      '[]',
      '{"v":2}',
      '{"v":1,"role":"admin","step":1}',
      '{"v":1,"phase":"after","remaining":[9]}',
    ])
      expect(parseDraft(raw)).toBeNull()
    expect(parseDraft(JSON.stringify(names))).toEqual(names)
  })
})
