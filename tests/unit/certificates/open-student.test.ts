import { beforeEach, expect, it, vi } from 'vitest'

// `openStudent`: what the sheet of a student reads, the certificates among it (P7-S6). The rest of the action has its tests
// in p2/staff-actions.test.ts.
const other = '22222222-2222-4222-8222-222222222222'
const zavuch = { id: 'me', schoolId: 'school', isStaff: true, isSchoolAdmin: true, isAdmin: false }
let viewer = zavuch
let details: object | null
const getStudentCertificates = vi.fn(async () => [{ code: 'QDM-7K4M-2F9X' }])
vi.mock('next/server', () => ({ after: vi.fn() }))
vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('next-intl/server', () => ({ getLocale: async () => 'kk' }))
vi.mock('@/features/analytics/track', () => ({ track: vi.fn() }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram: vi.fn() }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))
vi.mock('@/features/admin/queries', () => ({ findStudents: vi.fn(), getStudentDetails: async () => details }))
vi.mock('@/features/certificates/awards', () => ({ getStudentCertificates }))
const { openStudent } = await import('@/features/admin/actions')

beforeEach(() => {
  vi.clearAllMocks()
  viewer = zavuch
  details = { grants: [] }
})

it('brings the certificates with the rest, in the language of the reader', async () => {
  expect(await openStudent({ userId: other })).toEqual({
    ok: true,
    data: { grants: [], certificates: [{ code: 'QDM-7K4M-2F9X' }] },
  })
  expect(getStudentCertificates.mock.calls).toEqual([[zavuch, other, 'kk']])
})

it('says nothing about a student whom the reader may not see', async () => {
  details = null
  expect(await openStudent({ userId: other })).toMatchObject({ ok: false, error: { key: 'errors.forbidden' } })
})

it('a teacher does not even ask the database', async () => {
  viewer = { ...zavuch, isSchoolAdmin: false }
  expect(await openStudent({ userId: other })).toMatchObject({ ok: false, error: { key: 'errors.forbidden' } })
  expect(getStudentCertificates).not.toHaveBeenCalled()
})
