import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Locale } from '@/i18n/locales'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'

// What stands on the share card (P7-S14, docs/02 §5.7.11): the first name, the term, the headline and four numbers.
let locale: Locale = 'ru'
vi.mock('next-intl/server', async () => {
  const { createTranslator } = await import('next-intl')
  return {
    getTranslations: async (namespace: string) =>
      createTranslator({ locale, messages: { ru, kk, en }[locale] as typeof ru, namespace: namespace as 'home.share' }),
  }
})
const { shareWords } = await import('@/features/profile/share-words')

const hours = { schoolYear: 24, lifetime: 61.5, pending: 3, actions: 9, certificates: 2 }
const facts = { firstName: 'Аружан', school: 'Школа BINOM', hours, works: 3 }
const at = (day: string) => new Date(`${day}T12:00:00+05:00`)
const plain = (text: string) => text.replace(/\s/g, ' ')

beforeEach(() => {
  locale = 'ru'
})

describe('the words of the share card', () => {
  it('says the hours of this school year, and the other numbers as the top of the profile does', async () => {
    expect(await shareWords(facts, 'ru', at('2026-12-27'))).toEqual({
      name: 'Аружан',
      school: 'Школа BINOM',
      term: 'Осень 2026',
      headline: '24 часа волонтёрства.',
      numbers: [
        { label: 'Часы', value: '24' },
        { label: 'Акции', value: '9' },
        { label: 'Работы', value: '3' },
        { label: 'Грамоты', value: '2' },
      ],
    })
  })

  it('counts all years as long as the new one has no action, never «first steps» after 61 hours', async () => {
    const words = await shareWords({ ...facts, hours: { ...hours, schoolYear: 0 } }, 'ru', at('2026-09-02'))
    expect([words.headline, words.numbers[0]!.value]).toEqual(['61,5 часа волонтёрства.', '61,5'])
  })

  it('speaks of first steps, not of nought, before the first hour', async () => {
    const none = { schoolYear: 0, lifetime: 0, pending: 5, actions: 0, certificates: 0 }
    const words = await shareWords({ ...facts, hours: none, works: 0 }, 'ru', at('2026-10-01'))
    expect(words.headline).toBe('Мои первые шаги в волонтёрстве.')
    expect(words.numbers.map((one) => one.value)).toEqual(['0', '0', '0', '0'])
  })

  it.each([
    ['2026-09-01', 'Осень 2026'],
    ['2026-12-31', 'Осень 2026'],
    ['2027-01-01', 'Весна 2027'],
    ['2027-05-31', 'Весна 2027'],
    ['2027-06-01', 'Лето 2027'],
    ['2027-08-31', 'Лето 2027'],
  ])('on %s the term is «%s»', async (day, term) => {
    expect((await shareWords(facts, 'ru', at(day))).term).toBe(term)
  })

  it('changes the term at midnight in Almaty, not in Greenwich', async () => {
    expect((await shareWords(facts, 'ru', new Date('2026-08-31T18:59:00Z'))).term).toBe('Лето 2026')
    expect((await shareWords(facts, 'ru', new Date('2026-08-31T19:01:00Z'))).term).toBe('Осень 2026')
    expect((await shareWords(facts, 'ru', new Date('2026-12-31T19:01:00Z'))).term).toBe('Весна 2027')
  })

  it.each([
    [1, '1 час волонтёрства.'],
    [2, '2 часа волонтёрства.'],
    [11, '11 часов волонтёрства.'],
    [21, '21 час волонтёрства.'],
    [21.5, '21,5 часа волонтёрства.'],
    [1240.5, '1 240,5 часа волонтёрства.'],
  ])('%s hours are «%s»', async (schoolYear, headline) => {
    const words = await shareWords({ ...facts, hours: { ...hours, schoolYear } }, 'ru', at('2026-12-27'))
    expect(plain(words.headline)).toBe(headline)
  })

  it('says it in Kazakh and in English', async () => {
    locale = 'kk'
    const inKazakh = await shareWords(facts, 'kk', at('2026-12-27'))
    expect([inKazakh.term, inKazakh.headline]).toEqual(['2026 күзі', '24 сағат волонтерлік.'])
    expect(inKazakh.numbers.map((one) => one.label)).toEqual(['Сағат', 'Акциялар', 'Жұмыстар', 'Мадақтамалар'])
    locale = 'en'
    const inEnglish = await shareWords({ ...facts, hours: { ...hours, schoolYear: 1 } }, 'en', at('2027-02-01'))
    expect([inEnglish.term, inEnglish.headline]).toEqual(['Spring 2027', '1 hour of volunteering.'])
  })
})
