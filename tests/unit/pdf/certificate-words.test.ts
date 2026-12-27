// @vitest-environment node
import { createTranslator } from 'next-intl'
import { describe, expect, it } from 'vitest'
import { locales, type Locale } from '@/i18n/locales'
import { certificateWords } from '@/lib/pdf/certificate-words'
import { Constants } from '@/lib/supabase/types'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'
import { certificateRow, MARK, SECRETS } from './certificates'

const KINDS = Constants.public.Enums.certificate_kind
const messages = { ru, kk: kk as unknown as typeof ru, en: en as unknown as typeof ru }
/** As the route has it: a text that is missing or lacks a value stops the document. */
const strict = (locale: Locale) =>
  createTranslator({
    locale,
    messages: messages[locale],
    onError: (error) => {
      throw error
    },
  })
const wordsOf = (row: unknown, lang: Locale = 'ru') =>
  certificateWords(row, { lang, siteUrl: 'https://qadam.example', t: strict(lang) })

describe('the words of a certificate', () => {
  it.each(KINDS.flatMap((kind) => locales.map((lang) => [kind, lang] as const)))(
    '%s in %s: all there',
    (kind, lang) => {
      const words = wordsOf(certificateRow({ kind }), lang)
      expect(words.kind).toBe((messages[lang].certificates.pdf.kind as Record<string, string>)[kind])
      expect(words.body).toContain('Сбор макулатуры')
      for (const text of [words.lead, words.date, words.confirmedBy, words.verify]) expect(text).toMatch(/\S/)
    },
  )

  it.each<[Locale, number, string]>([
    ['ru', 1, '1 час '],
    ['ru', 2, '2 часа '],
    ['ru', 5, '5 часов '],
    ['ru', 2.5, '2,5 часа '],
    ['ru', 21, '21 час '],
    ['kk', 2.5, ' 2,5 сағат '],
    ['kk', 1, ' 1 сағат '],
    ['en', 1, '1 hour '],
    ['en', 2.5, '2.5 hours '],
  ])('%s: %d hours', (lang, hours, text) => {
    expect(wordsOf(certificateRow({ kind: 'volunteer_hours', hours }), lang).body).toContain(text)
  })

  it('has the day of Almaty, also shortly after midnight there', () => {
    const row = certificateRow({ issued_at: '2026-12-26T19:00:00+00:00' })
    expect(wordsOf(row, 'ru').date).toContain('27 декабря 2026 г.')
    expect(wordsOf(row, 'kk').date).toContain('2026 ж. 27 желтоқсан')
    expect(wordsOf(row, 'en').date).toContain('27 December 2026')
  })

  it('has the day of the defence only on the certificate of one', () => {
    const defended = { defended_on: '2026-12-12' }
    expect(wordsOf(certificateRow({ kind: 'project_defense' }, defended)).date).toBe('Дата защиты: 12 декабря 2026 г.')
    expect(wordsOf(certificateRow({ kind: 'project_defense' })).date).toBe('Дата выдачи: 27 декабря 2026 г.')
    expect(wordsOf(certificateRow({ kind: 'award' }, defended)).date).toBe('Дата выдачи: 27 декабря 2026 г.')
  })

  it('names a place only on an award', () => {
    const place = (lang: Locale) => wordsOf(certificateRow({ kind: 'award' }, { place: 1 }), lang).place
    expect(locales.map(place)).toEqual(['1 место', '1-орын', 'Place 1'])
    expect(wordsOf(certificateRow({ kind: 'award' })).place).toBeNull()
    expect(wordsOf(certificateRow({ kind: 'hackathon' }, { place: 1 })).place).toBeNull()
  })

  it('names the school in the language, else as it is called in Russian', () => {
    const named = (school: unknown) => wordsOf(certificateRow({}, { school }), 'kk')
    expect(named({ ru: 'Школа BINOM', kk: 'BINOM мектебі', en: null }).school).toBe('BINOM мектебі')
    for (const kk of [null, '', undefined]) {
      const { school, confirmedBy } = named({ ru: 'Школа BINOM', kk })
      expect(school).toBe('Школа BINOM')
      expect(confirmedBy).toContain('Школа BINOM')
    }
  })

  it('does without a school, a signatory or partners', () => {
    const empty = { school: null, signatory: null, partners: null }
    expect(wordsOf(certificateRow({}, empty))).toMatchObject({
      school: '',
      confirmedBy: '',
      signatory: { name: '', title: '' },
      sealPaths: [],
    })
    expect(wordsOf({ ...certificateRow(), snapshot: {} })).toMatchObject({ school: '', sealPaths: [] })
    expect(wordsOf(certificateRow({}, { signatory: { name: 'Маратов А.', title: null } })).signatory).toEqual({
      name: 'Маратов А.',
      title: '',
    })
  })

  it('takes the first four seals, the school first', () => {
    const partners = ['binom', 'none', 'bi-group', 'fc-astana', 'barys', 'fifth'].map((slug) => ({
      slug,
      seal_path: slug === 'none' ? null : `${slug}/seal.png`,
    }))
    expect(wordsOf(certificateRow({}, { partners })).sealPaths).toEqual([
      'binom/seal.png',
      'bi-group/seal.png',
      'fc-astana/seal.png',
      'barys/seal.png',
    ])
  })

  it('opens the public page of the code, and prints its address as people type it', () => {
    const { verifyUrl, verify } = wordsOf(certificateRow())
    expect(verifyUrl).toBe('https://qadam.example/verify/QDM-7F3K-9X2M')
    expect(verify).toMatch(/ qadam\.example\/verify\/QDM-7F3K-9X2M$/)
  })

  it('lets no mark, id or contact through, wherever it lies in the row', () => {
    const row = certificateRow({ kind: 'project_defense' }, { defended_on: '2026-12-12' })
    for (const secret of [MARK, ...SECRETS]) expect(JSON.stringify(row)).toContain(secret)
    const words = JSON.stringify(locales.map((lang) => wordsOf(row, lang)))
    for (const secret of [MARK, ...SECRETS]) expect(words).not.toContain(secret)
  })

  it('stops at a row that is no certificate', () => {
    expect(() => wordsOf(certificateRow({ kind: 'diploma' }))).toThrow()
    expect(() => wordsOf({ ...certificateRow(), recipient_name: null })).toThrow()
  })
})
