import { describe, expect, it, vi } from 'vitest'
import { cardDateLabel, cardHoursLabel } from '@/features/volunteer/card-date'
import {
  formSteps,
  isAnnounced,
  NEW_ACTION,
  changedFields,
  payloadOf,
  rebase,
  sameValues,
  type FormValues,
} from '@/features/volunteer/form-values'
import { joinReasons } from '@/features/volunteer/return-reasons'
import { formatCardDateTime, formatNumber } from '@/lib/dates'

vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }))
const { cardWords } = await import('@/features/volunteer/form-queries')

const form = (over: Partial<FormValues> = {}): FormValues => ({
  ...NEW_ACTION,
  title: 'Уборка двора',
  date: '2026-12-19',
  startTime: '10:00',
  location: 'Спортзал',
  ...over,
})

describe('the date and the hours of the preview', () => {
  it.each(['ru', 'kk', 'en'] as const)(
    'say in %s what the cards of the feed say, on every day of the year',
    (locale) => {
      const words = cardWords(locale)
      for (let day = 0; day < 365; day++) {
        const at = new Date(Date.UTC(2026, 0, 1 + day, 4, 30)) // 09:30 in Almaty
        const date = at.toISOString().slice(0, 10)
        expect(cardDateLabel(words, date, '09:30')).toBe(formatCardDateTime(at, locale))
      }
      for (const hours of [0.5, 3, 12]) expect(cardHoursLabel(words, hours)).toBe(formatNumber(hours, locale))
    },
  )

  it('end with the day while there is no time, and wait for a day', () => {
    const words = cardWords('ru')
    expect(cardDateLabel(words, '2026-12-19', '')).toBe(
      formatCardDateTime(Date.UTC(2026, 11, 19, 5), 'ru').slice(0, -7),
    )
    expect(cardDateLabel(words, '', '10:00')).toBeNull()
  })
})

describe('the form of an action', () => {
  it('sends the hidden fields empty', () => {
    const typed = { onlineUrl: 'https://x', offCampus: true, adultOnSite: true }
    expect(payloadOf(form({ format: 'online', ...typed }))).toMatchObject({
      location: '',
      offCampus: false,
      adultOnSite: false,
      onlineUrl: 'https://x',
    })
    expect(payloadOf(form({ format: 'offline', ...typed }))).toMatchObject({ location: 'Спортзал', onlineUrl: '' })
    expect(payloadOf(form({ ...typed, offCampus: false })).adultOnSite).toBe(false)
  })

  it('has unsaved changes only when something that is sent has changed', () => {
    expect(sameValues(form(), form({ onlineUrl: 'https://x' }))).toBe(true)
    expect(sameValues(form(), form({ capacity: null }))).toBe(false)
  })

  it('names what was changed, a place that a format empties included', () => {
    expect(changedFields(form(), form())).toEqual([])
    expect(changedFields(form(), form({ title: 'Иначе', capacity: null }))).toEqual(['title', 'capacity'])
    const online = form({ format: 'online', onlineUrl: 'https://x' })
    expect(changedFields(form(), online)).toEqual(['format', 'location', 'onlineUrl'])
  })

  it('takes a newer version over without losing what was typed', () => {
    const newer = form({ title: 'Иначе', location: 'Парк', gradeMin: 9 })
    expect(rebase(form(), form({ title: 'Моё', gradeMin: null }), newer)).toEqual({ ...newer, title: 'Моё' })
  })

  it('announces a new time or place, and nothing else', () => {
    for (const over of [{ date: '2026-12-20' }, { startTime: '11:00' }, { durationHours: 2 }, { location: 'Парк' }])
      expect(isAnnounced(form(), form(over))).toBe(true)
    for (const over of [{ title: 'Иначе' }, { capacity: 5 }, { location: 'Спортзал ' }, { onlineUrl: 'https://x' }])
      expect(isAnnounced(form(), form(over))).toBe(false)
    expect(isAnnounced(form(), form({ format: 'hybrid', onlineUrl: 'https://x' }))).toBe(true)
  })

  it('offers the steps that the status allows', () => {
    const steps = (...args: Parameters<typeof formSteps>) => Object.values(formSteps(...args))
    expect(steps('student', null)).toEqual(['send', 'draft'])
    expect(steps('student', 'draft')).toEqual(['send', 'draft'])
    expect(steps('student', 'pending_approval')).toEqual(['save', null])
    expect(steps('staff', null)).toEqual(['publish', 'draft'])
    expect(steps('staff', 'draft')).toEqual(['publish', 'draft'])
    expect(steps('staff', 'pending_approval')).toEqual(['approve', 'save'])
    expect(steps('staff', 'published')).toEqual(['save', null])
  })
})

it('makes one reason out of the chips and the comment', () => {
  expect(joinReasons(['Мало деталей', 'Небезопасное место', ' Напиши адрес '])).toBe(
    'Мало деталей. Небезопасное место. Напиши адрес',
  )
  expect(joinReasons(['', '  '])).toBe('')
})
