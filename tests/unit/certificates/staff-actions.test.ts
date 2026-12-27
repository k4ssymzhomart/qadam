import { beforeEach, describe, expect, it, vi } from 'vitest'
import { refused, type Answer } from '../export/mock-db'
import { columnsOf, database, type Row } from './tables'

// What the staff does with certificates (P7 §5.5): who may do it, what a second tap finds, and that a Storage which does not
// work changes nothing about what is done.
const school = '44444444-4444-4444-8444-444444444444'
const me = '22222222-2222-4222-8222-222222222222'
const colleague = '33333333-3333-4333-8333-333333333333'
const aru = '11111111-1111-4111-8111-111111111111'
const code = 'QDM-7F3K-9X2M'
const now = '2026-12-10T05:00:00.000Z'

const base = {
  id: me,
  role: 'teacher',
  schoolId: school as string | null,
  grade: null as number | null,
  locale: 'ru',
  isStaff: false,
  isSchoolAdmin: false,
  isAdmin: false,
  isCommittee: false,
}
const teacher = { ...base, isStaff: true }
const manager = { ...teacher, role: 'school_admin', isSchoolAdmin: true }
const admin = { ...base, role: 'admin', schoolId: null, isAdmin: true }
const student = { ...base, role: 'student', grade: 9 }
let viewer: typeof base

let certificates: Row[] = []
let profiles: Row[] = []
let names: Row[] = []
const rpcs: Record<string, (args: Row) => Answer> = {}
const rpc = vi.fn<(name: string, args: Row) => void>()
const db = database(
  new Proxy({} as Record<string, Row[]>, {
    get: (_, table) => ({ certificates, profiles, profile_private: names })[table as string],
  }),
  new Proxy(rpcs, {
    get: (all, name: string) => (args: Row) => {
      rpc(name, args)
      return all[name]?.(args) ?? {}
    },
  }),
)
const kept = {
  list: vi.fn<(folder: string) => Promise<{ data: { name: string }[] | null; error: Error | null }>>(),
  remove: vi.fn<(paths: string[]) => Promise<{ error: Error | null }>>(),
}
const service = vi.fn()
const track = vi.fn<(event: string, props: unknown, who: unknown) => Promise<void>>()
const flushTelegram = vi.fn()
const refresh = vi.fn()
const getVerifyView = vi.fn<(typed: string, locale: string) => Promise<unknown>>()
const later: unknown[] = []

vi.mock('next/server', () => ({ after: (fn: () => unknown) => later.push(fn()) }))
vi.mock('next/cache', () => ({ refresh }))
vi.mock('next/navigation', () => ({
  redirect: () => {
    throw new Error('an action of the staff never leads anywhere')
  },
}))
vi.mock('next-intl/server', () => ({ getLocale: async () => 'ru' }))
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer }))
vi.mock('@/lib/qr', () => ({ renderQrSvg: async (text: string) => `<svg>${text}</svg>` }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: service }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
vi.mock('@/features/certificates/verify', async (original) => ({ ...(await original()), getVerifyView }))

const a = await import('@/features/certificates/actions')

const certificate = (change: Row = {}): Row => ({
  code,
  kind: 'volunteer_hours',
  status: 'issued',
  title: 'Чистый двор',
  hours: 3,
  recipient_id: aru,
  issued_by: me,
  issued_at: '2026-12-08T05:00:00.123456+00:00',
  hackathon_id: null,
  revoked_at: null,
  revoked_by: null,
  revoke_reason: null,
  updated_at: '2026-12-08T05:00:00.123456+00:00',
  ...change,
})
const called = () => rpc.mock.calls.map(([name]) => name)
const keyOf = (result: unknown) => (result as { error?: { key: string } }).error?.key
const fieldOf = (result: unknown) => (result as { error?: { field?: string } }).error?.field

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ now: new Date(now), toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db.asked.length = 0
  later.length = 0
  for (const name of Object.keys(rpcs)) delete rpcs[name]
  viewer = teacher
  certificates = [certificate()]
  profiles = [{ id: aru, role: 'student', school_id: school, school_verified_at: '2026-09-01' }]
  names = []
  kept.list.mockResolvedValue({ data: [{ name: 'ru.pdf' }, { name: 'kk.pdf' }], error: null })
  kept.remove.mockResolvedValue({ error: null })
  service.mockReturnValue({ storage: { from: (bucket: string) => (bucket === 'certificates' ? kept : null) } })
})

describe('getVerifyQrSvg', () => {
  it('is the address of the check, for whoever may read the certificate', async () => {
    viewer = student
    expect(await a.getVerifyQrSvg({ code: 'qdm 7f3k 9x2m' })).toEqual({
      ok: true,
      data: { svg: `<svg>http://localhost:3000/verify/${code}</svg>` },
    })
    certificates = []
    expect(keyOf(await a.getVerifyQrSvg({ code }))).toBe('errors.certificate_not_found')
    expect(keyOf(await a.getVerifyQrSvg({ code: 'QDM-1' }))).toBe('errors.invalid_input')
  })
})

describe('verifyCode', () => {
  it('counts what the answer was and who has asked, never the code', async () => {
    viewer = { ...base, role: 'committee', schoolId: null, isCommittee: true }
    getVerifyView.mockResolvedValue({ status: 'valid', code })
    expect(await a.verifyCode({ code })).toEqual({ ok: true, data: { status: 'valid', code } })
    expect(track.mock.calls.map(([event, props]) => [event, props])).toEqual([
      ['certificate_verified', { result: 'valid', source: 'committee' }],
    ])
    expect(JSON.stringify(track.mock.calls)).not.toContain('7F3K')
  })

  it.each(['rate_limited', 'error'])('does not count a check without an answer: %s', async (status) => {
    getVerifyView.mockResolvedValue({ status })
    expect(await a.verifyCode({ code: 'anything' })).toEqual({ ok: true, data: { status } })
    expect(track).not.toHaveBeenCalled()
  })
})

describe('issueAward', () => {
  const award = { userId: aru, title: '  За лучший   доклад ' }
  /** Issues as the database does: a row with today's date */
  const issues = () => {
    let n = 0
    rpcs.issue_award_certificate = ({ p_user_id, p_title }) => {
      n += 1
      const issued = { code: `QDM-AAAA-000${n}`, kind: 'award', title: p_title, recipient_id: p_user_id }
      certificates.push(certificate({ ...issued, issued_at: new Date().toISOString(), hours: null }))
      return { data: issued.code }
    }
  }

  it('gives the certificate, tells the student and counts it once', async () => {
    issues()
    expect(await a.issueAward(award)).toEqual({ ok: true, data: { code: 'QDM-AAAA-0001' } })
    expect(rpc.mock.calls).toEqual([['issue_award_certificate', { p_user_id: aru, p_title: 'За лучший доклад' }]])
    expect(track.mock.calls.map(([event, props]) => [event, props])).toEqual([
      ['certificate_issued', { kind: 'award' }],
    ])
    expect(flushTelegram).toHaveBeenCalledOnce()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('gives one certificate for two taps, at the same moment and one after the other', async () => {
    issues()
    const both = await Promise.all([a.issueAward(award), a.issueAward(award)])
    const later = await a.issueAward(award)
    expect([...both, later].map((result) => result.ok && result.data.code)).toEqual(Array(3).fill('QDM-AAAA-0001'))
    expect(called()).toHaveLength(1)
    expect(track).toHaveBeenCalledOnce()
    expect(flushTelegram).toHaveBeenCalledOnce()
  })

  it('takes a later one, one after a revocation, one for something else and a prize of a hackathon for another award', async () => {
    issues()
    const codeOf = async (input: object) => {
      const result = await a.issueAward(input)
      return result.ok && result.data.code
    }
    expect(await codeOf(award)).toBe('QDM-AAAA-0001')
    expect(await codeOf({ ...award, title: 'За волю к победе' })).toBe('QDM-AAAA-0002')
    certificates[1]!.status = 'revoked'
    expect(await codeOf(award)).toBe('QDM-AAAA-0003')
    certificates[3]!.hackathon_id = 'h'
    expect(await codeOf(award)).toBe('QDM-AAAA-0004')
    vi.setSystemTime(new Date('2026-12-10T05:02:01Z'))
    expect(await codeOf(award)).toBe('QDM-AAAA-0005')
  })

  it('says the same about somebody of another school, not confirmed, not a student, or not there', async () => {
    issues()
    const [one] = profiles
    for (const change of [
      { school_id: 'other' },
      { school_verified_at: null },
      { role: 'teacher' },
      { id: 'nobody' },
    ]) {
      profiles = [{ ...one, ...change }]
      expect(await a.issueAward(award)).toEqual({ ok: false, error: { key: 'errors.recipient_not_found' } })
    }
    expect(called()).toEqual([])
    viewer = admin
    profiles = [{ ...one, school_id: 'other' }]
    expect((await a.issueAward(award)).ok).toBe(true)
  })

  it('is not for students, and a refusal does not stand in the way of the next try', async () => {
    viewer = student
    expect(keyOf(await a.issueAward(award))).toBe('errors.forbidden')
    expect(db.asked).toEqual([])
    viewer = teacher
    rpcs.issue_award_certificate = () => refused('forbidden', '42501')
    expect(keyOf(await a.issueAward(award))).toBe('errors.forbidden')
    issues()
    expect((await a.issueAward(award)).ok).toBe(true)
  })

  it('names the field that is wrong', async () => {
    const short = await a.issueAward({ userId: aru, title: ' а ' })
    expect([keyOf(short), fieldOf(short)]).toEqual(['errors.title_required', 'title'])
    expect(fieldOf(await a.issueAward({ userId: 'x', title: 'За доклад' }))).toBe('userId')
  })
})

describe('revokeCertificate', () => {
  const revocation = { code, reason: ' Выдана не тому ученику ' }

  it('goes by the database, and the kept files go', async () => {
    expect(await a.revokeCertificate(revocation)).toEqual({ ok: true, data: undefined })
    expect(rpc.mock.calls).toEqual([['revoke_certificate', { p_code: code, p_reason: 'Выдана не тому ученику' }]])
    await Promise.all(later)
    expect(kept.list).toHaveBeenCalledWith(`${aru}/${code}`)
    expect(kept.remove).toHaveBeenCalledWith([`${aru}/${code}/ru.pdf`, `${aru}/${code}/kk.pdf`])
    expect(flushTelegram).toHaveBeenCalledOnce()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it.each([
    ['does not answer', () => kept.list.mockRejectedValue(new Error(`no answer for ${aru}`))],
    ['refuses', () => kept.remove.mockResolvedValue({ error: new Error(`${aru}/${code}/ru.pdf`) })],
    [
      'has no key',
      () =>
        service.mockImplementation(() => {
          throw new Error('supabaseKey is required.')
        }),
    ],
  ])('is done although the Storage %s, and the log names nobody', async (_name, breaks) => {
    breaks()
    expect(await a.revokeCertificate(revocation)).toEqual({ ok: true, data: undefined })
    await Promise.all(later)
    expect(vi.mocked(console.error).mock.calls).toEqual([[{ scope: 'certificates.pdfs', code: 'not_removed' }]])
  })

  it('is for whoever has issued it and for the school_admin', async () => {
    certificates = [certificate({ issued_by: colleague })]
    expect(keyOf(await a.revokeCertificate(revocation))).toBe('errors.forbidden')
    expect(called()).toEqual([])
    viewer = manager
    expect((await a.revokeCertificate(revocation)).ok).toBe(true)
    viewer = student
    expect(keyOf(await a.revokeCertificate(revocation))).toBe('errors.forbidden')
  })

  it('does not say whether a certificate that this person may not see exists', async () => {
    certificates = []
    expect(keyOf(await a.revokeCertificate(revocation))).toBe('errors.certificate_not_found')
    expect(called()).toEqual([])
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('leaves the first reason and tells the student once', async () => {
    certificates = [certificate({ status: 'revoked', revoke_reason: 'Ошибка', revoked_by: colleague })]
    expect(await a.revokeCertificate(revocation)).toEqual({ ok: true, data: undefined })
    expect(called()).toEqual([])
    expect(flushTelegram).not.toHaveBeenCalled()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('tells the student once when two people press at the same moment', async () => {
    rpcs.revoke_certificate = () => {
      Object.assign(certificates[0]!, { status: 'revoked', revoke_reason: 'Выдана не тому ученику', revoked_by: me })
      return { data: 'revoked' }
    }
    expect(await Promise.all([a.revokeCertificate(revocation), a.revokeCertificate(revocation)])).toEqual([
      { ok: true, data: undefined },
      { ok: true, data: undefined },
    ])
    expect(called()).toHaveLength(1)
    expect(flushTelegram).toHaveBeenCalledOnce()
  })

  it('does not write over a correction that was made at the same moment', async () => {
    viewer = manager
    rpcs.reissue_certificate = () => {
      Object.assign(certificates[0]!, { status: 'revoked', revoke_reason: 'reissued: Другие часы', revoked_by: me })
      return { data: 'QDM-BBBB-0001' }
    }
    const [corrected, revoked] = await Promise.all([
      a.reissueCertificate({ code, reason: 'Другие часы', hours: 2 }),
      a.revokeCertificate(revocation),
    ])
    expect(corrected.ok).toBe(true)
    expect(keyOf(revoked)).toBe('errors.invalid_transition')
    expect(called()).toEqual(['reissue_certificate'])
  })

  it.each([
    ['revoked it', 'Ошибка', undefined],
    ['replaced it', 'reissued: Другие часы', 'errors.invalid_transition'],
  ])('looks again when somebody on another server has just %s', async (_what, reason, key) => {
    rpcs.revoke_certificate = () => {
      Object.assign(certificates[0]!, { status: 'revoked', revoke_reason: reason, revoked_by: colleague })
      return refused('invalid_transition')
    }
    expect(keyOf(await a.revokeCertificate(revocation))).toBe(key)
    expect(certificates[0]!.revoke_reason).toBe(reason)
    expect(flushTelegram).not.toHaveBeenCalled()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('does not wait for ever behind one that has failed', async () => {
    rpcs.revoke_certificate = () => {
      delete rpcs.revoke_certificate
      throw new Error('no answer')
    }
    const [first, second] = await Promise.allSettled([a.revokeCertificate(revocation), a.revokeCertificate(revocation)])
    expect([first.status, second.status]).toEqual(['rejected', 'fulfilled'])
  })

  it('does not say «отозвана» about one that a colleague has just replaced', async () => {
    certificates = [certificate({ status: 'revoked', revoke_reason: 'reissued: Другие часы', revoked_by: colleague })]
    expect(keyOf(await a.revokeCertificate(revocation))).toBe('errors.invalid_transition')
    expect(called()).toEqual([])
  })

  it('wants a reason', async () => {
    const result = await a.revokeCertificate({ code, reason: '  ' })
    expect([keyOf(result), fieldOf(result)]).toEqual(['errors.reason_required', 'reason'])
  })
})

describe('reinstateCertificate', () => {
  beforeEach(() => {
    viewer = manager
    certificates = [certificate({ status: 'revoked', revoke_reason: 'Ошибка' })]
  })

  it('makes it valid again, for a school_admin', async () => {
    expect(await a.reinstateCertificate({ code })).toEqual({ ok: true, data: undefined })
    expect(rpc.mock.calls).toEqual([['revoke_certificate', { p_code: code, p_reinstate: true }]])
    viewer = teacher
    expect(keyOf(await a.reinstateCertificate({ code }))).toBe('errors.forbidden')
  })

  it('refuses one that was replaced', async () => {
    certificates = [certificate({ status: 'revoked', revoke_reason: 'reissued: Другие часы' })]
    expect(keyOf(await a.reinstateCertificate({ code }))).toBe('errors.forbidden')
    expect(called()).toEqual([])
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('finds it valid when somebody on another server was a moment faster', async () => {
    rpcs.revoke_certificate = () => {
      Object.assign(certificates[0]!, { status: 'issued', revoke_reason: null })
      return refused('invalid_transition')
    }
    expect(await a.reinstateCertificate({ code })).toEqual({ ok: true, data: undefined })
    rpcs.revoke_certificate = () => refused('invalid_transition')
    certificates = [certificate({ status: 'revoked', revoke_reason: 'Ошибка' })]
    expect(keyOf(await a.reinstateCertificate({ code }))).toBe('errors.invalid_transition')
  })

  it('has words for an account that was deleted, and nothing to do for one that is valid', async () => {
    rpcs.revoke_certificate = () => refused('recipient_deleted')
    expect(keyOf(await a.reinstateCertificate({ code }))).toBe('errors.recipient_deleted')
    rpc.mockClear()
    certificates = [certificate()]
    expect((await a.reinstateCertificate({ code })).ok).toBe(true)
    expect(called()).toEqual([])
  })
})

describe('reissueCertificate', () => {
  const correction = { code, reason: 'Ушли раньше' }
  const next = 'QDM-BBBB-0001'
  /** Replaces as the database does: both rows get the same moment. */
  const replaces = (by = me) => {
    rpcs.reissue_certificate = ({ p_reason, p_hours, p_title }) => {
      const [old] = certificates
      const moment = '2026-12-10T05:00:00.654321+00:00'
      certificates.push({
        ...old,
        code: next,
        issued_by: by,
        issued_at: moment,
        title: p_title ?? old!.title,
        hours: p_hours === undefined ? old!.hours : p_hours || null,
      })
      // The day of an earlier revocation stays
      Object.assign(old!, { status: 'revoked', revoked_by: by, revoked_at: old!.revoked_at ?? moment })
      Object.assign(old!, { revoke_reason: `reissued: ${p_reason as string}`, updated_at: moment })
      return { data: next }
    }
  }
  beforeEach(() => {
    viewer = manager
    replaces()
  })

  it('sends hours and title only when somebody has changed them', async () => {
    expect(await a.reissueCertificate(correction)).toEqual({ ok: true, data: { code: next } })
    expect(rpc.mock.calls).toEqual([['reissue_certificate', { p_code: code, p_reason: 'Ушли раньше' }]])
    rpc.mockClear()
    certificates = [certificate()]
    await a.reissueCertificate({ ...correction, hours: 0, title: ' Чистый  парк ' })
    expect(rpc.mock.calls[0]![1]).toEqual({
      p_code: code,
      p_reason: 'Ушли раньше',
      p_hours: 0,
      p_title: 'Чистый парк',
    })
    await Promise.all(later)
    expect(kept.remove).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['nothing else', {}],
    ['other hours', { hours: 1.5 }],
    ['no hours at all', { hours: 0 }],
    ['another title', { title: 'Чистый парк' }],
  ])('gives the second tap the same new certificate: %s', async (_name, change) => {
    const first = await a.reissueCertificate({ ...correction, ...change })
    const second = await a.reissueCertificate({ ...correction, ...change })
    expect(second).toEqual(first)
    expect(called()).toEqual(['reissue_certificate'])
    expect(flushTelegram).toHaveBeenCalledOnce()
  })

  it('gives a corrected one for a certificate that is revoked already, also for two taps', async () => {
    const earlier = '2026-12-09T05:00:00+00:00'
    certificates = [
      certificate({ status: 'revoked', revoke_reason: 'Ошибка', revoked_by: colleague, revoked_at: earlier }),
    ]
    const taps = await Promise.all([1, 2].map(() => a.reissueCertificate({ ...correction, hours: 1 })))
    expect(taps).toEqual(Array.from({ length: 2 }, () => ({ ok: true, data: { code: next } })))
    expect(rpc.mock.calls).toEqual([['reissue_certificate', { p_code: code, p_reason: 'Ушли раньше', p_hours: 1 }]])
    expect(certificates[0]).toMatchObject({ status: 'revoked', revoked_at: earlier })
  })

  it('without hours the new one says what is booked, so a second tap does not compare them', async () => {
    const write = rpcs.reissue_certificate!
    rpcs.reissue_certificate = (args) => write({ ...args, p_hours: 1 })
    const first = await a.reissueCertificate(correction)
    expect(first).toEqual({ ok: true, data: { code: next } })
    expect(await a.reissueCertificate(correction)).toEqual(first)
  })

  it.each([
    ['with other hours', { hours: 2 }, me],
    ['for another reason', { reason: 'Другое имя' }, me],
    ['of a colleague', {}, colleague],
  ])('does not take another correction for this one: %s', async (_name, change, by) => {
    replaces(by)
    await a.reissueCertificate({ ...correction, hours: 1.5 })
    expect(keyOf(await a.reissueCertificate({ ...correction, hours: 1.5, ...change }))).toBe(
      'errors.invalid_transition',
    )
    expect(called()).toEqual(['reissue_certificate'])
  })

  it('finds its own work when the first tap was only a moment faster', async () => {
    const write = rpcs.reissue_certificate!
    rpcs.reissue_certificate = (args) => {
      write(args)
      return refused('invalid_transition')
    }
    expect(await a.reissueCertificate(correction)).toEqual({ ok: true, data: { code: next } })
  })

  it('has words of its own for a week that is over', async () => {
    rpcs.reissue_certificate = () => refused('correction_window_closed')
    expect(await a.reissueCertificate(correction)).toEqual({
      ok: false,
      error: { key: 'errors.correction_window_closed' },
    })
    expect(refresh).toHaveBeenCalledOnce()
    await Promise.all(later)
    expect(kept.remove).not.toHaveBeenCalled()
  })

  it('is not for the teacher who has issued it, and takes half hours only', async () => {
    viewer = teacher
    expect(keyOf(await a.reissueCertificate(correction))).toBe('errors.forbidden')
    viewer = manager
    for (const hours of [2.25, -1, 24.5, Number.NaN])
      expect(fieldOf(await a.reissueCertificate({ ...correction, hours }))).toBe('hours')
    expect(called()).toEqual([])
  })
})

describe('searchSchoolStudents', () => {
  const pupil = (full_name: string, change: Row = {}): Row => ({
    user_id: full_name,
    full_name,
    profiles: {
      display_name: 'Имя Ф.',
      avatar_preset: 'fox',
      grade: 9,
      role: 'student',
      school_id: school,
      school_verified_at: '2026-09-01',
      ...change,
    },
  })
  const found = async (q: string) => {
    const result = await a.searchSchoolStudents({ q })
    return result.ok ? result.data.map(({ name }) => name) : keyOf(result)
  }

  it('finds confirmed students of the school, whose name begins like that first', async () => {
    names = [
      pupil('Акимова Дана'),
      pupil('Ким Аружан Сериковна'),
      pupil('Ким Дана', { school_verified_at: null }),
      pupil('Ким Олег', { school_id: 'other' }),
      pupil('Ким Тимур', { role: 'teacher' }),
    ]
    expect(await found(' КИМ ')).toEqual(['Ким Аружан Сериковна', 'Акимова Дана'])
    expect(await found('аружан ким')).toEqual(['Ким Аружан Сериковна'])
    expect(columnsOf(db.asked)).not.toMatch(/email|phone|birth|guardian|\*/)
  })

  it('shows ten at most, with the grade in words and nothing more', async () => {
    names = Array.from({ length: 12 }, (_, i) => pupil(`Омаров ${i}`))
    const result = await a.searchSchoolStudents({ q: 'омаров' })
    expect(result.ok && result.data).toHaveLength(10)
    expect(result.ok && result.data[0]).toEqual({
      id: 'Омаров 0',
      name: 'Омаров 0',
      gradeLabel: '9 класс',
      avatarPreset: 'fox',
    })
  })

  it('takes a sign of a pattern for a sign', async () => {
    await a.searchSchoolStudents({ q: '100%_' })
    const pattern = db.asked[0]!.calls.find(([name]) => name === 'ilike')!
    expect(pattern.slice(1)).toEqual(['full_name', String.raw`%100\%\_%`])
  })

  it('is for the staff of a school, from two letters on', async () => {
    expect(await found('к')).toBe('errors.invalid_input')
    expect(await found('. ,')).toEqual([])
    viewer = student
    expect(await found('ким')).toBe('errors.forbidden')
    viewer = admin
    expect(await found('ким')).toBe('errors.forbidden')
    expect(db.asked).toEqual([])
  })
})
