import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Viewer } from '@/lib/auth/viewer'
import { columnsOf, database, type Row } from './tables'

// The certificates that the staff sees (P7 §6), and what each person may do with them.
let tables: Record<string, Row[]> = {}
const db = database(new Proxy({} as Record<string, Row[]>, { get: (_, table) => tables[table as string] }), {})
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
vi.mock('next-intl/server', () => ({
  getTranslations:
    async ({ locale }: { locale: string }) =>
    (key: string) =>
      `${locale}:${key}`,
}))
const { getInitiativeCertificates, getMyAwards, getStudentCertificates } =
  await import('@/features/certificates/awards')

const now = new Date('2026-12-26T05:00:00Z')
const base = { id: 'me', schoolId: 's', isStaff: false, isSchoolAdmin: false, isAdmin: false }
const teacher = { ...base, isStaff: true } as Viewer
const manager = { ...base, isStaff: true, isSchoolAdmin: true } as Viewer
const admin = { ...base, schoolId: null, isAdmin: true } as Viewer
const student = base as Viewer

const row = (change: Row = {}): Row => ({
  code: 'QDM-7F3K-9X2M',
  kind: 'volunteer_hours',
  status: 'issued',
  title: 'Чистый двор',
  hours: 3,
  recipient_id: 'aru',
  recipient_name: 'Сейткали Аружан Ерлановна',
  issued_by: 'me',
  issued_at: '2026-12-19T09:05:00Z',
  revoke_reason: null,
  initiative_id: 'i',
  signup_id: 'su',
  recipient: { profile_private: { full_name: 'Сейткали Аружан Ерлановна' } },
  ...change,
})
const booked = (hours: number, change: Row = {}): Row => ({ user_id: 'aru', initiative_id: 'i', hours, ...change })
const holds = (certificates: Row[], hours_ledger: Row[] = [booked(3)]) => {
  tables = { certificates, hours_ledger }
}
const first = async (viewer: Viewer, at = now) => (await getStudentCertificates(viewer, 'aru', 'ru', at))[0]!

beforeEach(() => {
  db.asked.length = 0
})

describe('getStudentCertificates', () => {
  it('has the name on the paper, the day and the hours of both sides', async () => {
    holds([row()], [booked(3), booked(-1.1), booked(5, { initiative_id: 'other' })])
    expect(await getStudentCertificates(manager, 'aru', 'ru', now)).toEqual([
      {
        code: 'QDM-7F3K-9X2M',
        kind: 'volunteer_hours',
        title: 'Чистый двор',
        student: 'Сейткали Аружан Ерлановна',
        nameChanged: false,
        nameNow: null,
        issuedOn: '19 декабря 2026 г.',
        revoked: false,
        replaced: false,
        hours: 3,
        bookedHours: 1.9,
        can: { revoke: true, reissue: true, reinstate: false },
        correctUntil: '26 дек., 14:05',
      },
    ])
    expect(columnsOf(db.asked)).not.toMatch(/grade|email|phone|\*/)
  })

  it('knows that the person has another name since, as a corrected one would bear it', async () => {
    const named = async (full_name: string | null, printed = 'Сейткали Аружан Ерлановна') => {
      holds([
        row({ recipient_name: printed, recipient: { profile_private: full_name === null ? null : { full_name } } }),
      ])
      const { nameChanged, nameNow } = await first(manager)
      return [nameChanged, nameNow]
    }
    expect(await named('Сейтқали Аружан Ерлановна')).toEqual([true, 'Сейтқали Аружан Ерлановна'])
    // As much as fits on a certificate is the same name
    expect(await named(`${'я'.repeat(60)} ${'ж'.repeat(60)}`, `${'я'.repeat(60)} ${'ж'.repeat(59)}`)).toEqual([
      false,
      null,
    ])
    // Who has left the school cannot be read any more
    expect(await named(null)).toEqual([false, null])
    holds([row({ recipient: null })])
    expect(await first(manager)).toMatchObject({ nameChanged: false, nameNow: null })
  })

  it('has hours only where they belong', async () => {
    const booking = async (change: Row, ledger?: Row[]) => {
      holds([row(change)], ledger)
      return (await first(manager)).bookedHours
    }
    expect(await booking({ kind: 'participation', hours: null }, [])).toBe(0)
    expect(await booking({ kind: 'project_defense', hours: null })).toBeNull()
    expect(await booking({ kind: 'award', hours: null })).toBeNull()
    // Its place in the list is gone: a correction changes the certificate alone
    expect(await booking({ signup_id: null, hours: 2 })).toBe(2)
  })

  it.each([
    ['the teacher who has issued it', teacher, row(), { revoke: true, reissue: false, reinstate: false }],
    ['another teacher', teacher, row({ issued_by: 'x' }), { revoke: false, reissue: false, reinstate: false }],
    ['a school_admin', manager, row({ issued_by: 'x' }), { revoke: true, reissue: true, reinstate: false }],
    ['the admin', admin, row({ issued_by: 'x' }), { revoke: true, reissue: true, reinstate: false }],
  ])('offers what this person may do: %s', async (_name, viewer, certificate, can) => {
    holds([certificate])
    expect((await first(viewer)).can).toEqual(can)
  })

  it('takes corrections for a week, from the admin at any time', async () => {
    holds([row()])
    const last = new Date('2026-12-26T09:04:59Z')
    const over = new Date('2026-12-26T09:05:00Z')
    expect(await first(manager, last)).toMatchObject({ can: { reissue: true }, correctUntil: '26 дек., 14:05' })
    expect(await first(manager, over)).toMatchObject({ can: { reissue: false }, correctUntil: null })
    expect(await first(admin, over)).toMatchObject({ can: { reissue: true }, correctUntil: null })
  })

  const NOTHING = { revoke: false, reissue: false, reinstate: false }
  const revoked = { status: 'revoked', revoke_reason: 'Ошибка' }

  it('brings one back, or gives a corrected one for it, unless it was replaced or its holder is gone', async () => {
    const state = async (viewer: Viewer, change: Row, at = now) => {
      holds([row({ ...revoked, ...change })])
      const [found] = Object.values(await getInitiativeCertificates(viewer, 'i', 'ru', at))
      return [found!.can, found!.replaced]
    }
    expect(await state(manager, {})).toEqual([{ ...NOTHING, reissue: true, reinstate: true }, false])
    expect(await state(teacher, {})).toEqual([NOTHING, false])
    expect(await state(manager, { revoke_reason: 'reissued: Другие часы' })).toEqual([NOTHING, true])
    expect(await state(manager, { recipient_id: null })).toEqual([NOTHING, false])
    // Deleted by hand, without `prepare_account_deletion`: there is nobody left to give a corrected one to
    expect(await state(manager, { recipient_id: null, status: 'issued', revoke_reason: null })).toEqual([
      { ...NOTHING, revoke: true },
      false,
    ])
    const later = new Date('2026-12-26T09:05:00Z')
    expect(await state(manager, {}, later)).toEqual([{ ...NOTHING, reinstate: true }, false])
    expect(await state(admin, {}, later)).toEqual([{ ...NOTHING, reissue: true, reinstate: true }, false])
  })

  it.each([
    ['fewer hours', {}, [booked(3), booked(-2)], false],
    ['no hours any more', {}, [booked(3), booked(-3)], false],
    ['hours instead of none', { kind: 'participation', hours: null }, [booked(1)], false],
    ['the old hours again', {}, [booked(3), booked(-2), booked(2)], true],
    ['none, as before', { kind: 'participation', hours: null }, [], true],
    ['an award, which knows no hours', { kind: 'award', hours: null, signup_id: null }, [booked(3)], true],
  ])(
    'does not bring back what says something else than the account by now: %s',
    async (_name, change, ledger, back) => {
      holds([row({ ...revoked, ...change })], ledger)
      expect((await first(manager)).can).toEqual({ ...NOTHING, reissue: true, reinstate: back })
    },
  )
})

describe('getMyAwards', () => {
  it('are the last ten that this person has given', async () => {
    const award = (n: number, change: Row = {}) => row({ code: `c${n}`, kind: 'award', hours: null, ...change })
    holds([award(0, { issued_by: 'x' }), row({ code: 'hours' }), ...Array.from({ length: 12 }, (_, i) => award(i + 1))])
    const mine = await getMyAwards(teacher, 'ru', now)
    expect(mine.map(({ code }) => code)).toEqual(Array.from({ length: 10 }, (_, i) => `c${i + 1}`))
  })

  it('says that the account is deleted, where only a dash is left of the name', async () => {
    const gone = {
      recipient_id: null,
      recipient_name: '—',
      recipient: null,
      status: 'revoked',
      revoke_reason: 'owner_request',
    }
    holds([row({ kind: 'award', hours: null, ...gone })])
    expect(await getMyAwards(manager, 'kk', now)).toMatchObject([
      { student: 'kk:accountDeleted', revoked: true, can: { revoke: false, reissue: false, reinstate: false } },
    ])
  })
})

describe('getInitiativeCertificates', () => {
  it('are found by the row of the list', async () => {
    holds(
      [
        row(),
        row({ code: 'old', status: 'revoked', signup_id: null }),
        row({ code: 'dana', signup_id: 'su2', recipient_id: 'dana', hours: 1 }),
        row({ code: 'elsewhere', signup_id: 'su3', initiative_id: 'other' }),
      ],
      [booked(3), booked(1, { user_id: 'dana' })],
    )
    const found = await getInitiativeCertificates(teacher, 'i', 'ru', now)
    expect(Object.entries(found).map(([signup, { code, bookedHours }]) => [signup, code, bookedHours])).toEqual([
      ['su', 'QDM-7F3K-9X2M', 3],
      ['su2', 'dana', 1],
    ])
  })
})

it('nobody but the staff gets any of it', async () => {
  holds([row({ kind: 'award' })])
  expect(await getMyAwards(student, 'ru')).toEqual([])
  expect(await getStudentCertificates(student, 'aru', 'ru')).toEqual([])
  expect(await getInitiativeCertificates(student, 'i', 'ru')).toEqual({})
  expect(db.asked).toEqual([])
})
