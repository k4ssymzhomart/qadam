import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Viewer } from '@/lib/auth/viewer'
import { mockDb, refused } from '../teams/mock-db'

// My certificates (P5 §6.2.12, P7 §6): the words, the seals and the place of the day of issue, and nothing of whoever has
// signed.
const db = mockDb()
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
const { getMyCertificates } = await import('@/features/certificates/queries')

const me = { id: 'me' } as Viewer
const partner = (n: number, change: object = {}) => ({
  slug: `p${n}`,
  name_ru: `Партнёр ${n}`,
  name_kk: `Серіктес ${n}`,
  name_en: null,
  logo_path: 'partners/logo.png',
  seal_path: 'partners/seal.png',
  ...change,
})
const snapshot = {
  school: { ru: 'Школа BINOM', kk: 'BINOM мектебі', en: 'BINOM School' },
  // A school that has a seal is a partner of its own certificates
  partners: [
    partner(0, { name_ru: 'Школа BINOM', name_kk: 'BINOM мектебі', name_en: 'BINOM School' }),
    partner(1),
    partner(2),
  ],
  signatory: { name: 'Нурланова Айгуль Сериковна', title: 'Завуч' },
  recipient_short: 'Аружан С.',
}
const seal = 'https://files.test/partner-assets/partners/seal.png'
const row = (kind: string, change: object = {}) => ({
  id: kind,
  code: 'QDM-AAAA-1111',
  kind,
  status: 'issued',
  title: `«${kind}»`,
  hours: null,
  issued_at: '2026-12-18T20:00:00Z', // 01:00 on the 19th in Almaty
  snapshot,
  ...change,
})
const holds = (...rows: object[]) => db.answer.mockReturnValue({ data: rows })

beforeEach(() => {
  vi.resetAllMocks()
  db.queries.length = 0
})

describe('getMyCertificates', () => {
  it('are my own, newest first, although the staff may read those of the school', async () => {
    holds()
    expect(await getMyCertificates(me, 'ru')).toEqual([])
    expect(db.queries).toMatchObject([{ table: 'certificates', filters: { recipient_id: 'me' } }])
    expect(db.queries[0]!.columns).not.toMatch(/recipient_name|grade|\*/)
  })

  it('says what the card and the sheet show, and never who has signed', async () => {
    holds(row('volunteer_hours', { hours: 2.5, status: 'revoked' }))
    const items = await getMyCertificates(me, 'kk')
    expect(items).toEqual([
      {
        id: 'volunteer_hours',
        code: 'QDM-AAAA-1111',
        kind: 'volunteer_hours',
        revoked: true,
        title: '«volunteer_hours»',
        hours: 2.5,
        place: null,
        issuedOn: '2026 ж. 19 желтоқсан',
        school: 'BINOM мектебі',
        partners: [
          { name: 'BINOM мектебі', sealUrl: seal },
          { name: 'Серіктес 1', sealUrl: seal },
          { name: 'Серіктес 2', sealUrl: seal },
        ],
      },
    ])
    expect(JSON.stringify(items)).not.toMatch(/Нурланова|signatory|logo|Аружан/)
  })

  it('the school stands first, also without a seal; a partner without one keeps its name', async () => {
    const partners = [partner(1, { seal_path: null }), partner(2)]
    holds(row('hackathon', { snapshot: { ...snapshot, partners } }))
    expect((await getMyCertificates(me, 'ru'))[0]!.partners).toEqual([
      { name: 'Школа BINOM', sealUrl: null },
      { name: 'Партнёр 1', sealUrl: null },
      { name: 'Партнёр 2', sealUrl: seal },
    ])
  })

  it('an award says the place it was given for', async () => {
    holds(
      row('award', { snapshot: { ...snapshot, place: 1 } }),
      row('award', { snapshot: { ...snapshot, place: '1' } }),
    )
    expect((await getMyCertificates(me, 'ru')).map(({ place }) => place)).toEqual([1, null])
  })

  it('falls back to Russian for a name that was not translated, and survives a snapshot without one', async () => {
    holds(row('award'), row('hackathon', { snapshot: {} }), row('participation', { snapshot: null }))
    const items = await getMyCertificates(me, 'en')
    expect(items.map(({ school, partners }) => [school, partners.map(({ name }) => name)])).toEqual([
      ['BINOM School', ['BINOM School', 'Партнёр 1', 'Партнёр 2']],
      ['', []],
      ['', []],
    ])
  })

  it('is an error screen when the list cannot be read, not an empty list', async () => {
    db.answer.mockReturnValue(refused('permission denied', '42501'))
    await expect(getMyCertificates(me, 'ru')).rejects.toThrow('certificates: 42501')
  })
})
