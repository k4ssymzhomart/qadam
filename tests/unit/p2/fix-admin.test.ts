import { createClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Walkthrough fixes for the school hub and the admin pages: what is asked of the database and what comes back.
const asked: URL[] = []
let rows: unknown[] = []
const db = createClient('http://db.test', 'key', {
  global: {
    fetch: async (input) => {
      asked.push(new URL(String(input)))
      return new Response(JSON.stringify(rows), { headers: { 'content-range': '0-0/0' } })
    },
  },
})
const rpc = vi.fn<(name: string, args?: unknown) => Promise<{ data?: unknown; error: unknown }>>()
const refresh = vi.fn()
vi.mock('next-intl/server', () => ({ getLocale: async () => 'ru' }))
vi.mock('next/cache', () => ({ refresh }))
vi.mock('next/server', () => ({ after: () => {} }))
vi.mock('@/features/analytics/track', () => ({ track: async () => {} }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram: () => {} }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => ({ id: 'a-1', isAdmin: true, schoolId: null }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ from: db.from.bind(db), rpc }) }))

const { findStudents, getGrants, getStudentQueues, getWaitingCounts } = await import('@/features/admin/queries')
const { approveDeputy, createCommitteeInvite, setUserRole, upsertSchool } = await import('@/features/admin/actions')
const { SchoolInput } = await import('@/features/admin/schemas')
const { suggestEmail } = await import('@/features/auth/email')

const userId = '22222222-2222-4222-8222-222222222222'
const form = {
  nameRu: 'Лицей №5',
  nameKk: '',
  nameEn: '',
  slug: 'lyceum-5',
  city: '',
  emailDomains: '',
  requireGuardianConsent: true,
  isActive: true,
}

beforeEach(() => {
  asked.length = 0
  rows = []
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  rpc.mockResolvedValue({ data: null, error: null })
})

describe('the student search', () => {
  const words = async (query: string) => {
    asked.length = 0
    await findStudents('s-1', query, 0)
    return asked[0]!.searchParams.getAll('full_name')
  }
  it('finds a name in any order, also as the short name of the row', async () => {
    expect(await words('Дана  Омарова')).toEqual(['ilike.%Дана%', 'ilike.%Омарова%'])
    expect(await words('Тимур К.')).toEqual(['ilike.%Тимур%', 'ilike.%К%'])
    expect(await words('')).toEqual([])
  })
  it('takes the signs of a pattern literally, and asks for no contact data', async () => {
    expect(await words('50%_\\')).toEqual(['ilike.%50\\%\\_\\\\%'])
    expect(asked[0]!.searchParams.get('select')).not.toMatch(/\*|email|phone|birth|guardian_(name|contact)/)
  })
})

it('asks for consent only where it helps: our students from grade 9, in the list and in the count', async () => {
  await getStudentQueues('s-1')
  await getWaitingCounts('s-1')
  const queues = asked.filter((url) => url.searchParams.has('consent_requested_at'))
  expect(queues).toHaveLength(2)
  for (const { searchParams } of queues) {
    expect(searchParams.get('membership_declined_at')).toBe('is.null')
    expect(searchParams.get('profiles.grade')).toBe('gte.9')
  }
})

it('says the year in which a coordinator’s status ends', async () => {
  const student = { display_name: 'Дана О.', profile_private: { full_name: 'Омарова Дана' } }
  rows = [{ id: 'g-1', scope: 'school', expires_at: '2027-12-24T07:00:00Z', student, granter: null }]
  expect((await getGrants('s-1'))[0]!.until).toBe('24 декабря 2027 г., 12:00')
})

describe('the domain of a school', () => {
  const problem = (emailDomains: string) => {
    const issue = SchoolInput.safeParse({ ...form, emailDomains }).error?.issues[0]
    return issue && (issue.code === 'custom' ? issue.params?.key : 'format')
  }
  it.each([
    ...['gmail.com', 'googlemail.com', 'mail.ru', 'bk.ru', 'inbox.ru', 'list.ru', 'internet.ru', 'xmail.ru', 'ya.ru'],
    ...['yandex.ru', 'yandex.kz', 'yandex.com', 'yandex.com.tr', 'rambler.ru', 'lenta.ru', 'mail.kz', 'icloud.com'],
    ...['me.com', 'mac.com', 'outlook.com', 'outlook.fr', 'hotmail.com', 'hotmail.co.uk', 'live.com', 'live.ru'],
    ...['msn.com', 'yahoo.com', 'yahoo.co.uk', 'yahoo.de', 'ymail.com', 'proton.me', 'protonmail.com', 'pm.me'],
    ...['gmx.com', 'gmx.at', 'aol.com', 'zoho.com', 'zoho.eu', 'tutanota.com', 'hey.com', 'fastmail.com'],
  ])('is never %s', (domain) => {
    expect(problem(`binom.kz, @${domain.toUpperCase()}`)).toBe('admin.schools.publicDomain')
  })
  it('may be anything that belongs to the school', () => {
    expect(problem('binom.kz, students.binom.kz, nis.edu.kz, live-school.kz, yahoo.edu.kz')).toBeUndefined()
    expect(problem('not a domain')).toBe('format')
  })
  it('does not change what looks like a typo in an address', () => {
    expect(suggestEmail('aru@hotmail.co')).toBe('aru@hotmail.com')
    expect(suggestEmail('aru@outlook.cm')).toBe('aru@outlook.com')
    for (const real of ['aru@xmail.ru', 'aru@bk.ru', 'aru@mail.ua']) expect(suggestEmail(real)).toBeNull()
  })
})

describe('a refused form', () => {
  const wrong = (field: string, key = 'errors.invalid_input') => ({ key, field })
  it('names every wrong field once, the topmost first', async () => {
    const answer = await upsertSchool({ ...form, nameRu: ' ', slug: 'Binom', emailDomains: 'a, b, c' })
    expect(answer).toEqual({
      ok: false,
      error: { ...wrong('nameRu'), more: [wrong('slug'), wrong('emailDomains')] },
    })
    expect(await upsertSchool({ ...form, slug: '', emailDomains: 'bk.ru' })).toEqual({
      ok: false,
      error: { ...wrong('slug'), more: [wrong('emailDomains', 'admin.schools.publicDomain')] },
    })
    expect(await createCommitteeInvite({ institution: 'NU', maxUses: '101', validDays: '366' })).toEqual({
      ok: false,
      error: { ...wrong('maxUses'), more: [wrong('validDays')] },
    })
  })
})

describe('a deputy request that somebody has decided already', () => {
  it('says so and shows the list as it is now', async () => {
    rpc.mockResolvedValue({ error: { code: 'P0001', message: 'role_change_not_supported' } })
    const decided = { ok: false, error: { key: 'admin.alreadyDecided', field: undefined } }
    expect(await setUserRole({ userId, role: 'teacher' })).toEqual(decided)
    expect(refresh).toHaveBeenCalledOnce()
    expect(await approveDeputy({ userId })).toEqual(decided)
    expect(refresh).toHaveBeenCalledTimes(2)
  })
  it('leaves other failures alone', async () => {
    rpc.mockResolvedValue({ error: { code: '42501', message: 'forbidden' } })
    expect(await setUserRole({ userId, role: 'teacher' })).toMatchObject({ error: { key: 'errors.forbidden' } })
    expect(refresh).not.toHaveBeenCalled()
  })
})
