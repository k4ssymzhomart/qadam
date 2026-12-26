import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Viewer } from '@/lib/auth/viewer'
import { mockDb, refused } from '../teams/mock-db'

// My certificates (P5 §6.2.12): the segments, the words of the day of issue, and nothing of whoever has signed.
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
    expect(await getMyCertificates(me, 'all', 'ru')).toEqual([])
    expect(db.queries).toMatchObject([{ table: 'certificates', filters: { recipient_id: 'me' } }])
    expect(db.queries[0]!.columns).not.toMatch(/recipient_name|grade|\*/)
  })

  it('puts every kind under its segment, and an award only under «Все»', async () => {
    holds(...['award', 'volunteer_hours', 'project_defense', 'participation', 'hackathon'].map((kind) => row(kind)))
    const kinds = async (segment: 'all' | 'volunteering' | 'projects' | 'hackathons') =>
      (await getMyCertificates(me, segment, 'ru')).map((certificate) => certificate.kind)
    expect(await kinds('all')).toHaveLength(5)
    expect(await kinds('volunteering')).toEqual(['volunteer_hours', 'participation'])
    expect(await kinds('projects')).toEqual(['project_defense'])
    expect(await kinds('hackathons')).toEqual(['hackathon'])
  })

  it('says what the card and the sheet show, and never who has signed', async () => {
    holds(row('volunteer_hours', { hours: 2.5, status: 'revoked' }))
    const items = await getMyCertificates(me, 'all', 'kk')
    expect(items).toEqual([
      {
        id: 'volunteer_hours',
        code: 'QDM-AAAA-1111',
        kind: 'volunteer_hours',
        revoked: true,
        title: '«volunteer_hours»',
        hours: 2.5,
        issuedOn: '2026 ж. 19 желтоқсан',
        school: 'BINOM мектебі',
        partners: ['Серіктес 1', 'Серіктес 2'],
      },
    ])
    expect(JSON.stringify(items)).not.toMatch(/Нурланова|signatory|seal|logo|Аружан/)
  })

  it('falls back to Russian for a name that was not translated, and survives a snapshot without one', async () => {
    holds(row('award'), row('hackathon', { snapshot: {} }), row('participation', { snapshot: null }))
    expect((await getMyCertificates(me, 'all', 'en')).map(({ school, partners }) => [school, partners])).toEqual([
      ['BINOM School', ['Партнёр 1', 'Партнёр 2']],
      ['', []],
      ['', []],
    ])
  })

  it('still answers the page of phase 3', async () => {
    holds(row('volunteer_hours', { hours: 2.5 }), row('award'))
    expect(await getMyCertificates(me, 'ru')).toEqual([
      {
        id: 'volunteer_hours',
        code: 'QDM-AAAA-1111',
        kind: 'volunteer_hours',
        title: '«volunteer_hours»',
        dateLabel: '19 декабря 2026 г.',
        hoursLabel: '2,5',
        revoked: false,
      },
      expect.objectContaining({ id: 'award', hoursLabel: null }),
    ])
  })

  it('is an error screen when the list cannot be read, not an empty list', async () => {
    db.answer.mockReturnValue(refused('permission denied', '42501'))
    await expect(getMyCertificates(me, 'all', 'ru')).rejects.toThrow('certificates: 42501')
  })
})
