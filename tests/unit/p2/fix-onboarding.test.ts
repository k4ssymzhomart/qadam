import { beforeEach, describe, expect, it, vi } from 'vitest'
import { afterStep3, hasQuestionsLeft, leftAfterSave, parseDraft, type Draft } from '@/features/onboarding/draft'
import { addressOf } from '@/features/onboarding/format'
import { pseudonymProblem } from '@/features/onboarding/schemas'
import type { Viewer } from '@/lib/auth/viewer'

// Onboarding that was already saved, and what the device keeps afterwards (P2 §5.5, §6).
const rpc = vi.fn<(name: string) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>>()
const refresh = vi.fn()
const track = vi.fn()
let viewer: Partial<Viewer> = {}

vi.mock('next/navigation', () => ({
  redirect: (to: string, type?: string) => {
    throw new Error(`REDIRECT ${to} ${type}`)
  },
}))
vi.mock('next/headers', () => ({ headers: async () => ({ get: () => null }) }))
vi.mock('next/server', () => ({ after: (fn: () => unknown) => fn() }))
vi.mock('next/cache', () => ({ refresh }))
vi.mock('next-intl/server', () => ({ getLocale: async () => 'ru' }))
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram: () => {} }))
vi.mock('@/lib/auth/viewer', () => ({ requireUserId: async () => 'me', requireViewer: async () => viewer }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: 'me' } } }) },
    rpc,
    from: () => ({ update: () => ({ eq: async () => ({ error: null }) }) }),
  }),
}))

const { checkInvite, completeOnboarding, saveInterests } = await import('@/features/onboarding/actions')

const person = { firstName: 'Аружан', lastName: 'Сейткали', consent: true }
const schoolId = '11111111-1111-4111-8111-111111111111'
const student = { ...person, role: 'student', schoolId, grade: 9 }
const teacher = {
  ...person,
  role: 'teacher',
  schoolId,
  patronymic: '',
  displayName: 'Аружан',
  subjects: [],
  deputy: false,
}
const member = { ...person, role: 'committee', inviteCode: 'KOM-DEMO-0001', position: '' }
const saved = { data: null, error: { code: 'P0001', message: 'already_onboarded' } }

beforeEach(() => {
  vi.clearAllMocks()
  rpc.mockResolvedValue({ data: {}, error: null })
})

describe('completeOnboarding', () => {
  it('replaces the form in the history and drops the page kept for Back', async () => {
    await expect(completeOnboarding(teacher)).rejects.toThrow('REDIRECT /teacher replace')
    await expect(completeOnboarding(member)).rejects.toThrow('REDIRECT /committee replace')
    expect(refresh).toHaveBeenCalledTimes(2)
  })
  it('lets a student whose answers are already saved go on, and counts the sign-up once', async () => {
    rpc.mockResolvedValue(saved)
    viewer = { role: 'student', onboarded: true, grade: 10, isStudentMember: true }
    expect(await completeOnboarding(student)).toEqual({ ok: true, data: { verified: true, already: { grade: 10 } } })
    expect(refresh).toHaveBeenCalled()
    expect(track).not.toHaveBeenCalled()
  })
  it('sends everybody else who is already saved to their own home', async () => {
    rpc.mockResolvedValue(saved)
    viewer = { role: 'teacher', onboarded: true, grade: null }
    await expect(completeOnboarding(teacher)).rejects.toThrow('REDIRECT /teacher replace')
    await expect(completeOnboarding(student)).rejects.toThrow('REDIRECT /teacher replace')
    viewer = { role: 'committee', onboarded: true, grade: null, isCommittee: true }
    await expect(checkInvite({ code: 'KOM-DEMO-0001' })).rejects.toThrow('REDIRECT /committee replace')
  })
  it('refreshes the page after the interests, which it shows again', async () => {
    expect(await saveInterests({ interests: ['ecology'] })).toMatchObject({ ok: true })
    expect(refresh).toHaveBeenCalled()
  })
})

describe('what is left to ask a saved student', () => {
  const answers: Draft = { v: 1, role: 'student', step: 3, firstName: 'А', joinCode: 'WRONG1', grade: 9 }

  it('goes on with step 4 when the reply to step 3 was lost, without the code', () => {
    const left = leftAfterSave(answers, { grade: 9, verified: false })
    expect(left).toEqual({ v: 1, phase: 'after', remaining: [4, 5, 6], codeWrong: true })
    expect(parseDraft(JSON.stringify(left))).toEqual(left)
    expect(leftAfterSave(answers, { grade: 9, verified: true })).toEqual(afterStep3(9))
    expect(leftAfterSave({ ...answers, joinCode: '' }, { grade: 8, verified: false })).toEqual(afterStep3(8))
  })
  it('keeps the steps that remain and fit the grade', () => {
    const draft: Draft = { v: 1, phase: 'after', remaining: [5, 6], codeWrong: true }
    expect(leftAfterSave(draft, { grade: 9, verified: false })).toEqual(draft)
    expect(leftAfterSave(draft, { grade: 8, verified: false })).toEqual({ ...draft, remaining: [5] })
    expect(leftAfterSave({ v: 1, phase: 'after', remaining: [6] }, { grade: 8, verified: false })).toBeNull()
  })
  it('has nothing to ask without a draft of a student', () => {
    expect(leftAfterSave(null, { grade: 9, verified: false })).toBeNull()
    expect(leftAfterSave({ v: 1, role: 'teacher', step: 2 }, { grade: 9, verified: false })).toBeNull()
    expect([null, answers, afterStep3(9), { v: 1, role: 'teacher', step: 2 } as const].map(hasQuestionsLeft)).toEqual([
      false,
      true,
      true,
      false,
    ])
  })
})

describe('words of a refusal', () => {
  const me = { firstName: 'Аружан', lastName: 'Сейткали' }
  it('tells a wrong pseudonym from a banned word and from the real name', () => {
    expect(pseudonymProblem('ab', me)).toBe('privacy.pseudonymRules')
    expect(pseudonymProblem('Админ Барс', me)).toBe('errors.pseudonym_banned')
    expect(pseudonymProblem('Аружан', me)).toBe('errors.pseudonym_real_name')
  })
  it('proposes the first name and the patronymic as the form of address', () => {
    expect(addressOf(' Гүлнара ', 'Серікқызы')).toBe('Гүлнара Серікқызы')
    expect(addressOf('Гүлнара', ' ')).toBe('Гүлнара')
    expect(addressOf('а'.repeat(60), 'б'.repeat(60))).toHaveLength(60)
  })
})
