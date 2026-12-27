import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  checkPicture,
  NewPartner,
  partnerAssetPath,
  PartnerChange,
  pictureType,
  typeOfAssetPath,
} from '@/features/admin/partner-rules'
import { refused, type Asked } from '../export/mock-db'
import { database, type Row } from '../certificates/tables'
import { jpeg, png } from './pictures'

// Partners of the certificates (P7-S3): the rules of the form, and what counts as a picture.
const PNG = png()
const JPEG = jpeg()
const id = '60000000-0000-4000-a000-000000000001'
const other = '60000000-0000-4000-a000-000000000002'
const school = '44444444-4444-4444-8444-444444444444'
const file = '11111111-1111-4111-8111-111111111111'

let viewer = { id: 'me', isAdmin: true }
let partners: Row[] = []
let schools: Row[] = []
const refresh = vi.fn()
const db = database(
  new Proxy({} as Record<string, Row[]>, { get: (_, table) => ({ partners, schools })[table as string] }),
  {},
  // The unique address of a partner
  ({ from, calls }) => {
    const [, change] = calls.find(([name]) => name === 'insert' || name === 'update') ?? []
    const { slug } = (change ?? {}) as Row
    return from === 'partners' && partners.some((row) => row.slug === slug) ? refused('duplicate key', '23505') : null
  },
)
const bucket = {
  download: vi.fn<(path: string) => Promise<{ data: Blob | null; error: Error | null }>>(),
  remove: vi.fn<(paths: string[]) => Promise<{ error: Error | null }>>(),
  getPublicUrl: (path: string) => ({ data: { publicUrl: `https://files.test/${path}` } }),
}
vi.mock('next/cache', () => ({ refresh }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    ...db.client,
    storage: { from: (name: string) => (name === 'partner-assets' ? bucket : null) },
  }),
}))
const a = await import('@/features/admin/partner-actions')
const { getPartners } = await import('@/features/admin/partners')

const errorOf = (result: unknown) => {
  const { key, field } = (result as { error?: { key: string; field?: string } }).error ?? {}
  return [key, field]
}
const WRITES = ['insert', 'update', 'delete', 'upsert']
/** `[table, operation, values]` of every write */
const written = () =>
  db.asked.flatMap(({ from, calls }: Asked) =>
    calls.filter(([name]) => WRITES.includes(name)).map(([name, values]) => [from, name, values]),
  )
const partner = (change: Row = {}): Row => ({
  id,
  slug: 'bi-group',
  name_ru: 'BI Group',
  name_kk: null,
  name_en: null,
  kind: 'company',
  website_url: null,
  sort_order: 2,
  is_active: true,
  seal_path: 'bi-group/seal.png',
  logo_path: null,
  updated_at: '2026-12-01T00:00:00Z',
  school_partners: [],
  ...change,
})
const form = { slug: 'fc-astana', nameRu: ' ФК  «Астана» ', kind: 'sports_club', order: '3', isActive: true }

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db.asked.length = 0
  viewer = { id: 'me', isAdmin: true }
  partners = [partner()]
  schools = []
  bucket.remove.mockResolvedValue({ error: null })
})

describe('the form of a partner', () => {
  const fieldsOf = (change: object) =>
    (NewPartner.safeParse({ ...form, ...change }).error?.issues ?? []).map(({ path }) => path[0])

  it('tidies names, takes an empty one away and reads the order as a number', () => {
    expect(NewPartner.parse({ ...form, nameKk: ' ', nameEn: 'FC Astana', website: '' })).toEqual({
      slug: 'fc-astana',
      nameRu: 'ФК «Астана»',
      nameKk: null,
      nameEn: 'FC Astana',
      kind: 'sports_club',
      website: null,
      order: 3,
      isActive: true,
    })
  })

  it.each([
    ['slug', ['a', 'FC', 'фк', 'a b', 'a/b', '../x', 'x'.repeat(41)]],
    ['nameRu', ['', 'x', 'x'.repeat(161)]],
    ['nameKk', ['x'.repeat(161)]],
    ['kind', ['bank', '']],
    ['order', ['', '-1', '1.5', 1000, 'two', null]],
    ['website', ['fcastana.kz', 'http://fcastana.kz', 'javascript:alert(1)', 'https://localhost', 'https:///x']],
  ])('refuses a wrong %s', (field, values) => {
    for (const value of values) expect([value, fieldsOf({ [field]: value })]).toEqual([value, [field]])
  })

  it('keeps an https address and nothing secret in it', () => {
    expect(NewPartner.parse({ ...form, website: ' https://user:pass@fcastana.kz/ru ' }).website).toBe(
      'https://fcastana.kz/ru',
    )
  })

  it('leaves out what a change does not name', () => {
    expect(PartnerChange.parse({ partnerId: id, isActive: false })).toEqual({ partnerId: id, isActive: false })
  })
})

describe('a picture', () => {
  it('is what its first bytes say', () => {
    const typeOf = (bytes: number[]) => pictureType(new Uint8Array(bytes))
    expect([PNG, JPEG].map(typeOf)).toEqual(['png', 'jpg'])
    const text = [...new TextEncoder().encode('<svg onload=alert(1)>')]
    expect([[], PNG.slice(0, 7), [0x47, 0x49, 0x46, 0x38], text].map(typeOf)).toEqual(Array(4).fill(null))
  })

  // A browser draws what has arrived of a picture, so nobody would see that the rest is missing.
  describe('has to be there to its end', () => {
    const typeOf = async (bytes: number[]) => (await checkPicture(new Blob([Uint8Array.from(bytes)])))?.type ?? null
    const half = (bytes: number[]) => bytes.slice(0, bytes.length / 2)
    const many = Array.from({ length: 5_000 }, (_, i) => i % 251)

    it('takes a whole one, also with something behind its end', async () => {
      for (const more of [[], [0], many]) {
        expect(await typeOf([...png(many), ...more])).toBe('png')
        expect(await typeOf([...jpeg(many), ...more])).toBe('jpg')
      }
    })

    it('refuses one that has broken off, wherever that was', async () => {
      const cut = (bytes: number[], end: number) => bytes.slice(0, end)
      for (const bytes of [half(png(many)), cut(png(many), -12), cut(png(), 8), cut(png(), 40)])
        expect(await typeOf(bytes)).toBeNull()
      for (const bytes of [half(jpeg(many)), cut(jpeg(many), -2), cut(jpeg(), -1), cut(jpeg(), 3), cut(jpeg(), 8)])
        expect(await typeOf(bytes)).toBeNull()
    })

    it('is not taken in by the end of the small picture that a photo carries in its header', async () => {
      const photo = jpeg(many, jpeg())
      expect(await typeOf(photo)).toBe('jpg')
      expect(await typeOf(half(photo))).toBeNull()
    })

    it('finds the end behind bytes that belong to nothing, as a browser does', async () => {
      const [start, rest] = [JPEG.slice(0, 2), JPEG.slice(2)]
      expect(await typeOf([...start, 0xff, 0xff, ...rest])).toBe('jpg') // filling, which the format allows
      expect(await typeOf([...start, 0xff, 0x00, 7, ...rest])).toBe('jpg')
    })
  })

  it('gets a name of its own every time', () => {
    const [one, two] = [partnerAssetPath('bi-group', 'seal', 'png'), partnerAssetPath('bi-group', 'seal', 'png')]
    expect(one).not.toBe(two)
    expect(typeOfAssetPath(one, 'bi-group', 'seal')).toBe('png')
    expect(typeOfAssetPath(partnerAssetPath('x1', 'logo', 'jpg'), 'x1', 'logo')).toBe('jpg')
  })

  it.each([
    ['another partner', `binom/seal-${file}.png`],
    ['the other picture', `bi-group/logo-${file}.png`],
    ['the one file that issued certificates point to', 'bi-group/seal.png'],
    ['another type', `bi-group/seal-${file}.svg`],
    ['a deeper folder', `bi-group/x/seal-${file}.png`],
    ['a line break at the end', `bi-group/seal-${file}.png\n`],
    ['no folder', `seal-${file}.png`],
  ])('has no place at the path of %s', (_name, path) => {
    expect(typeOfAssetPath(path, 'bi-group', 'seal')).toBeNull()
  })
})

describe('partner actions', () => {
  it('are for the admin alone', async () => {
    viewer = { id: 'zavuch', isAdmin: false }
    const picture = { partnerId: id, asset: 'seal', path: `bi-group/seal-${file}.png` }
    for (const answer of [
      a.createPartner(form),
      a.updatePartner({ partnerId: id, isActive: false }),
      a.setPartnerAsset(picture),
      a.setSchoolPartner({ partnerId: id, schoolId: school, on: true }),
    ])
      expect(errorOf(await answer)[0]).toBe('errors.forbidden')
    expect(db.asked).toEqual([])
    expect(bucket.download).not.toHaveBeenCalled()
  })

  it('adds a partner, and refuses a number that another one has', async () => {
    await a.createPartner(form)
    expect(written()).toEqual([
      [
        'partners',
        'insert',
        {
          slug: 'fc-astana',
          name_ru: 'ФК «Астана»',
          name_kk: null,
          name_en: null,
          kind: 'sports_club',
          website_url: null,
          sort_order: 3,
          is_active: true,
        },
      ],
    ])
    db.asked.length = 0
    expect(errorOf(await a.createPartner({ ...form, order: 2 }))).toEqual(['admin.partners.orderTaken', 'order'])
    expect(written()).toEqual([])
  })

  it('adds one partner for two taps, and does not take somebody else for it', async () => {
    const twin = { slug: 'fc-astana', name_ru: 'ФК «Астана»', kind: 'sports_club', sort_order: 3 }
    partners = [partner(), partner({ id: other, ...twin })]
    expect(await a.createPartner(form)).toEqual({ ok: true, data: { id: other } })
    partners = [partner(), partner({ id: other, ...twin, name_ru: 'Другой клуб' })]
    expect(errorOf(await a.createPartner(form))).toEqual(['admin.partners.slugTaken', 'slug'])
    expect(errorOf(await a.updatePartner({ partnerId: id, slug: 'fc-astana' }))).toEqual([
      'admin.partners.slugTaken',
      'slug',
    ])
  })

  it('names every wrong field at once', async () => {
    const result = (await a.createPartner({ ...form, slug: 'ФК', website: 'x.kz' })) as unknown as {
      error: { more: { field: string }[] }
    }
    expect(errorOf(result)).toEqual(['errors.invalid_input', 'slug'])
    expect(result.error.more).toEqual([{ key: 'volunteer.form.errors.url', field: 'website' }])
  })

  it('writes only what has changed, and the order also for the schools', async () => {
    expect(await a.updatePartner({ partnerId: id, isActive: false })).toEqual({ ok: true, data: undefined })
    expect(written()).toEqual([['partners', 'update', { is_active: false }]])
    db.asked.length = 0
    await a.updatePartner({ partnerId: id, nameKk: '', order: 7 })
    expect(written()).toEqual([
      ['partners', 'update', { name_kk: null, sort_order: 7 }],
      ['school_partners', 'update', { sort_order: 7 }],
    ])
  })

  it('lets a partner keep its own number', async () => {
    expect((await a.updatePartner({ partnerId: id, order: 2 })).ok).toBe(true)
    partners.push(partner({ id: other, slug: 'x', sort_order: 9 }))
    expect(errorOf(await a.updatePartner({ partnerId: id, order: 9 }))).toEqual(['admin.partners.orderTaken', 'order'])
  })

  it('puts a partner on the certificates of a school in its order, and takes it off again', async () => {
    const link = { partnerId: id, schoolId: school }
    await a.setSchoolPartner({ ...link, on: true })
    await a.setSchoolPartner({ ...link, on: false })
    expect(written()).toEqual([
      ['school_partners', 'upsert', { partner_id: id, school_id: school, on_certificates: true, sort_order: 2 }],
      ['school_partners', 'delete', undefined],
    ])
  })
})

describe('setPartnerAsset', () => {
  const path = `bi-group/seal-${file}.png`
  const upload = { partnerId: id, asset: 'seal', path }
  const holds = (...bytes: number[]) =>
    bucket.download.mockResolvedValue({ data: new Blob([new Uint8Array(bytes)]), error: null })

  it('takes a picture and leaves the old one where the issued certificates look for it', async () => {
    holds(...PNG)
    expect(await a.setPartnerAsset(upload)).toEqual({ ok: true, data: undefined })
    expect(written()).toEqual([['partners', 'update', { seal_path: path }]])
    expect(bucket.remove).not.toHaveBeenCalled()
  })

  it.each([
    ['is no picture', [0x3c, 0x73, 0x76, 0x67]],
    ['is another type than it says', JPEG],
    ['has broken off', PNG.slice(0, -12)],
    ['is empty', []],
  ])('takes a file away again that %s', async (_name, bytes) => {
    holds(...bytes)
    expect(errorOf(await a.setPartnerAsset(upload))).toEqual(['admin.partners.badFile', 'seal'])
    expect(bucket.remove).toHaveBeenCalledWith([path])
    expect(written()).toEqual([])
  })

  it('does not look at a file of somebody else, nor write over the one that certificates point to', async () => {
    for (const wrong of ['binom/seal.png', 'bi-group/seal.png', `binom/seal-${file}.png`])
      expect(errorOf(await a.setPartnerAsset({ ...upload, path: wrong }))[0]).toBe('errors.invalid_input')
    expect(bucket.download).not.toHaveBeenCalled()
  })

  it('says that the file has not arrived', async () => {
    bucket.download.mockResolvedValue({ data: null, error: new Error('Object not found') })
    expect(errorOf(await a.setPartnerAsset(upload))).toEqual(['admin.partners.uploadFailed', 'seal'])
    expect(bucket.remove).not.toHaveBeenCalled()
  })
})

describe('getPartners', () => {
  it('has the rows for the form, the active schools and the next free number', async () => {
    schools = [
      { id: school, name_ru: 'Школа BINOM', name_kk: 'BINOM мектебі', name_en: null, is_active: true },
      { id: 'closed', name_ru: 'Старая школа', name_kk: null, name_en: null, is_active: false },
    ]
    partners = [
      partner({
        school_partners: [
          { school_id: school, on_certificates: true },
          { school_id: 'x', on_certificates: false },
        ],
      }),
    ]
    expect(await getPartners('kk')).toEqual({
      partners: [
        {
          id,
          slug: 'bi-group',
          name: 'BI Group',
          nameRu: 'BI Group',
          nameKk: '',
          nameEn: '',
          kind: 'company',
          website: '',
          order: 2,
          isActive: true,
          sealUrl: `https://files.test/bi-group/seal.png?v=${Date.parse('2026-12-01T00:00:00Z')}`,
          logoUrl: null,
          onCertificatesOf: [school],
        },
      ],
      schools: [{ id: school, name: 'BINOM мектебі' }],
      nextOrder: 3,
    })
  })

  it('finds a gap when the last number is in use', async () => {
    partners = [0, 1, 3, 999].map((sort_order, i) => partner({ id: `${i}`, sort_order }))
    expect((await getPartners('ru')).nextOrder).toBe(2)
    partners = []
    expect((await getPartners('ru')).nextOrder).toBe(0)
  })
})
