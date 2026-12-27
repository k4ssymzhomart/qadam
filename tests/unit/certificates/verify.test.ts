import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Viewer } from '@/lib/auth/viewer'
import { at } from './views'

// The public check of a certificate (P7-S2): what a stranger learns, and what they do not.
type Reply = { data: object[] | null; error: { code: string; message: string } | null; status: number }
const rpc = vi.fn<(name: string, args: unknown) => Promise<Reply>>()
const track = vi.fn<(event: string, props: unknown, who: unknown) => Promise<void>>()
const storage = {
  from: (bucket: string) => ({
    getPublicUrl: (path: string) => ({ data: { publicUrl: `https://files.test/${bucket}/${path}` } }),
  }),
}
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc, storage }) }))
vi.mock('next-intl/server', () => ({ getLocale: async () => 'kk' }))
const { getVerifyView, trackCheck, verifyUrl } = await import('@/features/certificates/verify')

const code = 'QDM-7F3K-9X2M'
const now = new Date('2026-12-26T20:30:00Z') // 01:30 on the 27th in Almaty
const partner = (name: string, seal_path: string | null, change: object = {}) => ({
  slug: name,
  name_ru: name,
  name_kk: `${name} (kk)`,
  name_en: null,
  seal_path,
  logo_path: 'x/logo.png',
  ...change,
})
const row = {
  code,
  status: 'issued',
  kind: 'volunteer_hours',
  title: 'Чистый двор',
  holder: 'Аружан С.',
  hours: 2.5,
  issued_at: '2026-12-18T20:00:00Z',
  school: { ru: 'Школа BINOM', kk: 'BINOM мектебі', en: null },
  signatory: { name: 'Нурланова Айгуль Сериковна', title: 'завуч' },
  partners: [partner('Школа BINOM', 'binom/seal.png', { name_kk: 'BINOM мектебі' }), partner('BI Group', null)],
  revoked_at: null,
  revoked_reason: null,
}
const answers = (...rows: object[]) => rpc.mockResolvedValue({ data: rows, error: null, status: 200 })

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('getVerifyView', () => {
  it('says what the certificate is about, with the short name', async () => {
    answers(row)
    expect(await getVerifyView(' qdm7f3k-9x2m ', 'kk', now)).toEqual({
      status: 'valid',
      code,
      kind: 'volunteer_hours',
      title: 'Чистый двор',
      holder: 'Аружан С.',
      hoursLabel: '2,5',
      issuedOn: '2026 ж. 19 желтоқсан',
      school: 'BINOM мектебі',
      signatory: 'Нурланова Айгуль Сериковна, завуч',
      partners: [
        { name: 'BINOM мектебі', sealUrl: 'https://files.test/partner-assets/binom/seal.png' },
        { name: 'BI Group (kk)', sealUrl: null },
      ],
      checkedAt: at('01:30'),
    })
    expect(rpc.mock.calls).toEqual([['verify_certificate', { p_code: code }]])
  })

  it('falls back to Russian, names the school once, and does without what an old snapshot does not have', async () => {
    answers({
      ...row,
      partners: [partner('Школа BINOM', null)],
      signatory: { name: 'Айгуль Н.', title: null },
      hours: null,
    })
    expect(await getVerifyView(code, 'en', now)).toMatchObject({
      school: 'Школа BINOM',
      partners: [],
      signatory: 'Айгуль Н.',
      hoursLabel: null,
    })
    answers({ ...row, school: null, partners: null, signatory: null })
    expect(await getVerifyView(code, 'ru', now)).toMatchObject({ school: '', partners: [], signatory: null })
  })

  it('says of a revoked one the day and, if so, that the owner has asked for it: no name, no title', async () => {
    const revoked = { ...row, status: 'revoked', holder: null, revoked_at: '2026-12-20T05:00:00Z' }
    answers({ ...revoked, revoked_reason: 'revoked' })
    const view = await getVerifyView(code, 'ru', now)
    expect(view).toEqual({
      status: 'revoked',
      code,
      revokedOn: '20 декабря 2026 г.',
      byOwner: false,
      checkedAt: at('01:30'),
    })
    answers({ ...revoked, revoked_reason: 'owner_request' })
    expect(await getVerifyView(code, 'ru', now)).toMatchObject({ byOwner: true })
  })

  it('has one answer for an unknown code and for what is no code at all', async () => {
    answers()
    const unknown = await getVerifyView(code, 'ru', now)
    rpc.mockClear()
    for (const typed of ['', 'QDM-UUUU-UUUU', '../admin', 'Аружан', 'x'.repeat(5000)])
      expect(await getVerifyView(typed, 'ru', now)).toEqual(unknown)
    expect(unknown).toEqual({ status: 'not_found', checkedAt: at('01:30') })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('tells «too many checks» from an answer that did not come', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '', message: 'Too many requests' }, status: 429 })
    expect(await getVerifyView(code, 'ru', now)).toEqual({ status: 'rate_limited' })
    expect(console.error).not.toHaveBeenCalled()
    rpc.mockResolvedValue({ data: null, error: { code: '57014', message: `timeout ${code}` }, status: 500 })
    expect(await getVerifyView(code, 'ru', now)).toEqual({ status: 'error' })
    expect(vi.mocked(console.error).mock.calls).toEqual([[{ scope: 'certificates.verify', code: '57014' }]])
  })
})

describe('trackCheck', () => {
  const person = { id: 'v', role: 'student', schoolId: 's', grade: 9, locale: 'ru', isCommittee: false } as Viewer

  it.each([
    ['a guest', null, 'public_external'],
    ['the school', person, 'school'],
    ['a committee', { ...person, role: 'committee', schoolId: null, isCommittee: true } as Viewer, 'committee'],
    ['the admin', { ...person, role: 'admin', schoolId: null } as Viewer, 'public_external'],
  ])('says who has asked: %s', async (_name, viewer, source) => {
    await trackCheck({ status: 'not_found', checkedAt: at('01:30') }, viewer)
    const [event, props, who] = track.mock.calls[0]!
    expect([event, props]).toEqual(['certificate_verified', { result: 'not_found', source }])
    // Of a stranger only the language of the page is known, never who it was
    if (viewer) expect(who).toMatchObject({ userId: 'v', locale: 'ru' })
    else expect(who).toEqual({ locale: 'kk' })
  })
})

it('verifyUrl is the address that a QR leads to', () => {
  expect(verifyUrl(code)).toBe('http://localhost:3000/verify/QDM-7F3K-9X2M')
})
