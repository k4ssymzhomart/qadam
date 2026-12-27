// @vitest-environment node
import { randomBytes } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { BarcodeDetector, prepareZXingModule, ZXING_WASM_VERSION } from 'barcode-detector/ponyfill'
import sharp from 'sharp'
import { afterEach, beforeAll, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { locales, type Locale } from '@/i18n/locales'
import { renderCertificatePdf, type CertificatePdfInput } from '@/lib/pdf/certificate'
import { certificateWords } from '@/lib/pdf/certificate-words'
import { Constants } from '@/lib/supabase/types'
import { wordsIn } from '../export/people'
import { readPdf } from '../export/read-pdf'
import { certificateRow } from './certificates'
import { boxesOf, pixelsOf, touching } from './read-page'

const KINDS = Constants.public.Enums.certificate_kind
const KAZAKH = 'Әлем · Қадам · Ұстаз · Үміт · Іскер — Ә Ғ Қ Ң Ө Ұ Ү Һ І ә ғ қ ң ө ұ ү һ і'

const drawing = (width: number, height: number) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><ellipse cx="50%" cy="50%" rx="46%" ry="46%" fill="none" stroke="#2B3FB5" stroke-width="9"/></svg>`,
    ),
  )
const seals: Record<'round' | 'wide' | 'tall' | 'photo', Uint8Array> = {} as never
beforeAll(async () => {
  seals.round = new Uint8Array(await drawing(400, 400).png().toBuffer())
  seals.wide = new Uint8Array(await drawing(900, 200).png().toBuffer())
  seals.tall = new Uint8Array(await drawing(100, 700).png().toBuffer())
  seals.photo = new Uint8Array(await drawing(400, 400).flatten({ background: '#fff' }).jpeg().toBuffer())
})
const four = () => [seals.round, seals.wide, seals.photo, seals.round]

function inputOf(row: unknown, { lang = 'ru' as Locale, files = [] as Uint8Array[] } = {}): CertificatePdfInput {
  const words = certificateWords(row, { lang, siteUrl: 'https://qadam.example', t: wordsIn(lang).t })
  return { ...words, seals: files }
}

describe('a certificate as a PDF', () => {
  it.each(KINDS.flatMap((kind) => locales.map((lang) => [kind, lang] as const)))(
    '%s in %s: one A4 page across under 300 KB, with every Kazakh letter',
    async (kind, lang) => {
      const input = inputOf(certificateRow({ kind, title: KAZAKH }, { place: 2 }), { lang, files: four() })
      const bytes = await renderCertificatePdf(input)
      expect(Buffer.from(bytes.subarray(0, 5)).toString()).toBe('%PDF-')
      expect(bytes.length).toBeLessThan(300_000)

      const { doc, pages, count, pagesWith, links } = await readPdf(bytes)
      expect(doc.getPages().map((page) => page.getSize())).toEqual([{ width: 841.89, height: 595.28 }])
      for (const { glyphs } of pages[0]!) expect(glyphs.match(/.{4}/g)).not.toContain('0000')
      for (const word of [...KAZAKH.split(' '), input.code]) expect(pagesWith(word, { part: true })).toEqual([0])
      for (const line of [input.kind, input.lead, input.recipientName, input.date, input.confirmedBy, input.code])
        expect(count(line), line).toBe(1)
      expect(count(input.place ?? 'none')).toBe(kind === 'award' ? 1 : 0)
      expect(links).toEqual([input.verifyUrl, input.verifyUrl])
      expect(touching(Object.values(await boxesOf(bytes)).flat())).toEqual([])
    },
  )

  it('says about itself which certificate it is and in which language, and not whose', async () => {
    const { doc } = await readPdf(await renderCertificatePdf(inputOf(certificateRow(), { lang: 'kk' })))
    expect(doc.getTitle()).toBe('Qadam QDM-7F3K-9X2M')
    expect(doc.getCreator()).toBe('Qadam')
    expect(String(doc.catalog)).toContain('/Lang (kk-KZ)')
    expect([doc.getAuthor(), doc.getSubject(), doc.getKeywords()]).toEqual([undefined, undefined, undefined])
  })

  it('has a QR that the scanner of the app reads', async () => {
    vi.stubGlobal('DOMRectReadOnly', class {})
    const wasm = await readFile(`public/vendor/zxing/${ZXING_WASM_VERSION}/zxing_reader.wasm`)
    await prepareZXingModule({ overrides: { wasmBinary: new Uint8Array(wasm).buffer }, fireImmediately: true })
    const pixels = await pixelsOf(await renderCertificatePdf(inputOf(certificateRow())), 440)
    // About as large as on a page of 100 dpi
    const picture = await sharp(pixels, { raw: { width: 440, height: 440, channels: 3 } })
      .resize(144)
      .extend({ top: 20, bottom: 20, left: 20, right: 20, background: '#fff' })
      .png()
      .toBuffer()
    const codes = await new BarcodeDetector({ formats: ['qr_code'] }).detect(new Blob([new Uint8Array(picture)]))
    expect(codes.map((code) => code.rawValue)).toEqual(['https://qadam.example/verify/QDM-7F3K-9X2M'])
    vi.unstubAllGlobals()
  })
})

describe('the longest words', () => {
  const NAME =
    'Нурмагамбетова-Абдрахманова-Сейткалиева Айгерим-Жансая-Гульнара Мухаметкалиевна-Ерланқызы Абдрахман-Нурмагамбет қызы Әли'
  const TITLE =
    'Исследование качества питьевой воды в реке Есиль и её притоках в черте города Астаны: сравнение результатов весенних и осенних замеров 2025–2026 годов и предложения для городской службы водоснабжения'
  const SCHOOL =
    'Коммунальное государственное учреждение «Специализированная школа-лицей-интернат «Білім-инновация» № 148 имени Каныша Сатпаева» акимата города Астана, Есильский'
  const longest = {
    school: { ru: SCHOOL, kk: SCHOOL, en: SCHOOL },
    signatory: { name: `${NAME} ${NAME}`.slice(0, 182), title: `Заместитель директора ${NAME}`.slice(0, 80) },
    place: 3,
  }

  it.each<[string, Record<string, unknown>, Record<string, unknown>]>([
    ['everything at once', { kind: 'award', recipient_name: NAME, title: TITLE.toUpperCase() }, longest],
    ['a hackathon', { kind: 'hackathon', recipient_name: NAME, title: TITLE.toUpperCase() }, longest],
    ['no spaces', { kind: 'award', recipient_name: 'Ш'.repeat(120), title: 'Щ'.repeat(200) }, longest],
    ['a long title', { kind: 'volunteer_hours', hours: 100.5, title: TITLE }, {}],
    ['a long name', { recipient_name: NAME }, {}],
    ['a long school', {}, { school: longest.school }],
    ['a long school without a signatory', {}, { school: longest.school, signatory: null }],
    ['a long signatory', {}, { signatory: longest.signatory }],
    ['next to nothing', { kind: 'award', recipient_name: 'Ян Ли', title: 'ИИ' }, { school: null, signatory: null }],
  ])('%s: nothing touches anything or leaves the margins, in any language', async (_what, over, snapshot) => {
    for (const lang of locales) {
      const bytes = await renderCertificatePdf(inputOf(certificateRow(over, snapshot), { lang, files: four() }))
      const { texts, pictures } = await boxesOf(bytes)
      expect(pictures).toHaveLength(6)
      expect(touching([...texts, ...pictures])).toEqual([])
      for (const { what, left, right, bottom } of [...texts, ...pictures]) {
        expect(left, what).toBeGreaterThanOrEqual(47.9)
        expect(right, what).toBeLessThanOrEqual(794)
        expect(bottom, what).toBeGreaterThanOrEqual(47.9)
      }
      expect(bytes.length).toBeLessThan(300_000)
    }
  })

  it('cuts neither a name nor a title of real words', async () => {
    const row = certificateRow({ kind: 'award', recipient_name: NAME, title: TITLE }, { school: longest.school })
    const { pagesWith } = await readPdf(await renderCertificatePdf(inputOf(row)))
    for (const word of `${NAME} ${TITLE} ${SCHOOL}`.split(' '))
      expect(pagesWith(word, { part: true }), word).toEqual([0])
    expect(pagesWith('…', { part: true })).toEqual([])
  })

  it('prints an address that is too long for a line whole', async () => {
    const site = 'https://qadam-git-p7-certificates-telegram-hardening-somebodys-projects.vercel.app'
    const input = certificateWords(certificateRow(), { lang: 'ru', siteUrl: site, t: wordsIn('ru').t })
    const bytes = await renderCertificatePdf({ ...input, seals: four() })
    const { pagesWith } = await readPdf(bytes)
    expect(pagesWith('…', { part: true })).toEqual([])
    expect(pagesWith('/verify/QDM-7F3K-9X2M', { part: true })).toEqual([0])
    expect(touching(Object.values(await boxesOf(bytes)).flat())).toEqual([])
  })
})

describe('seals', () => {
  const picturesWith = async (files: Uint8Array[]) =>
    // Without the logo and the QR
    (await boxesOf(await renderCertificatePdf(inputOf(certificateRow(), { files })))).pictures.slice(2)

  it('stand in the middle, at most 56 points high and 90 wide', async () => {
    const boxes = await picturesWith([seals.round, seals.wide, seals.tall])
    const size = ({ left, right, bottom, top }: (typeof boxes)[number]) => [right - left, top - bottom]
    expect(boxes.map(size)).toEqual([
      [expect.closeTo(56), expect.closeTo(56)],
      [expect.closeTo(90), expect.closeTo(20)],
      [expect.closeTo(8), expect.closeTo(56)],
    ])
    expect((boxes[0]!.left + boxes[2]!.right) / 2).toBeCloseTo(420.945)
    expect(boxes[1]!.left - boxes[0]!.right).toBeCloseTo(16)
  })

  it('are four at most, and none is needed', async () => {
    expect(await picturesWith([...four(), seals.wide])).toHaveLength(4)
    expect(await picturesWith([])).toEqual([])
  })

  it('are left out one by one when they cannot be read', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const cutOff = seals.round.slice(0, seals.round.length / 2)
    const boxes = await picturesWith([cutOff, seals.wide, new Uint8Array([1, 2, 3]), seals.photo])
    expect(boxes.map(({ left, right }) => Math.round(right - left))).toEqual([90, 56])
    expect(log.mock.calls).toEqual([[{ scope: 'certificates.seals', code: 'not_readable' }], [expect.anything()]])
    log.mockRestore()
  })

  it('are left out from the last one on while the file is too heavy to be sent', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const noise = sharp(randomBytes(700 * 700 * 3), { raw: { width: 700, height: 700, channels: 3 } })
    const heavy = new Uint8Array(await noise.png({ compressionLevel: 0 }).toBuffer())
    const files = [seals.wide, heavy, heavy, heavy]
    const bytes = await renderCertificatePdf(inputOf(certificateRow(), { files }))
    expect(bytes.length).toBeLessThan(4_000_000)
    expect((await boxesOf(bytes)).pictures.slice(2)).toHaveLength(3)
    expect(log.mock.calls).toEqual([[{ scope: 'certificates.seals', code: 'too_heavy' }]])
    log.mockRestore()
  })
})

describe('what is not there', () => {
  afterEach(() => vi.restoreAllMocks())

  it.each([
    ['the logo', 'fonts'],
    ['the fonts', 'pdf'],
  ])('without %s there is no document, and the caller can tell', async (_what, there) => {
    const root = await mkdtemp(path.join(tmpdir(), 'certificate-'))
    await mkdir(path.join(root, 'assets'))
    await symlink(path.join(process.cwd(), 'assets', there), path.join(root, 'assets', there))
    vi.spyOn(process, 'cwd').mockReturnValue(root)
    vi.resetModules()
    const [{ renderCertificatePdf: render }, { PdfFontsMissing }] = [
      await import('@/lib/pdf/certificate'),
      await import('@/lib/pdf/fonts'),
    ]
    await expect(render(inputOf(certificateRow()))).rejects.toBeInstanceOf(PdfFontsMissing)
    await rm(root, { recursive: true })
  })

  it('there is no field for a mark, and no way to add one (R6)', () => {
    expectTypeOf<keyof CertificatePdfInput>().toEqualTypeOf<
      | 'lang'
      | 'code'
      | 'verifyUrl'
      | 'school'
      | 'kind'
      | 'lead'
      | 'recipientName'
      | 'place'
      | 'body'
      | 'date'
      | 'confirmedBy'
      | 'signatory'
      | 'verify'
      | 'seals'
    >()
    expectTypeOf<keyof CertificatePdfInput['signatory']>().toEqualTypeOf<'name' | 'title'>()
    // @ts-expect-error a certificate has no mark
    const input: CertificatePdfInput = { ...inputOf(certificateRow()), grade: 5 }
    expect(input).toBeDefined()
  })
})
