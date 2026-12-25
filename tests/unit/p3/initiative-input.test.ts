import { describe, expect, it } from 'vitest'
import {
  actionInput,
  FIELD_ERRORS,
  proposalInput,
  summarise,
  type ActionFormValues,
  type InitiativeRules,
} from '@/features/volunteer/schemas'
import ru from '../../../messages/ru.json'

// Both forms (US-VOL-04, US-VOL-07). Almaty is UTC+5: 10:00 there is 05:00Z.
const id = '11111111-1111-4111-8111-111111111111'
const rules: InitiativeRules = { published: false, registered: 0, now: new Date('2026-12-10T05:00:00Z') }
const values: ActionFormValues = {
  title: '  Clean   garden ',
  description: 'Bring gloves and a good mood.\n\nWe start at the gate.',
  category: 'ecology',
  format: 'offline',
  date: '2026-12-19',
  startTime: '10:00',
  durationHours: 2.5,
  location: 'Main gate',
  onlineUrl: '',
  offCampus: false,
  adultOnSite: false,
  capacity: 20,
  waitlistEnabled: true,
  gradeMin: null,
  gradeMax: null,
  visibility: 'school',
  partnerId: null,
  coordinatorIds: [],
  organizedBySchool: false,
}

/** Wrong fields with the key of their rule, or null for a rule without copy of its own */
const problems = (change: Partial<ActionFormValues>, more: Partial<InitiativeRules> = {}) => {
  const result = actionInput({ ...rules, ...more }).safeParse({ ...values, ...change })
  if (result.success) return {}
  return Object.fromEntries(
    result.error.issues.map((i) => [i.path[0], i.code === 'custom' ? (i.params as { key: string }).key : null]),
  )
}
const parsed = (change: Partial<ActionFormValues> = {}, more: Partial<InitiativeRules> = {}) =>
  actionInput({ ...rules, ...more }).parse({ ...values, ...change })

describe('what the database gets', () => {
  it('derives the end, the summary and tidy texts', () => {
    expect(parsed()).toMatchObject({
      title: 'Clean garden',
      startsAt: '2026-12-19T05:00:00.000Z',
      endsAt: '2026-12-19T07:30:00.000Z',
      summary: 'Bring gloves and a good mood. We start at the gate.',
      description: 'Bring gloves and a good mood.\n\nWe start at the gate.',
      location: 'Main gate',
      onlineUrl: null,
    })
  })

  it('empties what the format hides', () => {
    const hidden = { location: 'Main gate', onlineUrl: 'https://meet.example/x', offCampus: true, adultOnSite: true }
    expect(parsed({ ...hidden, format: 'online' })).toMatchObject({
      location: null,
      onlineUrl: 'https://meet.example/x',
      offCampus: false,
      adultOnSite: false,
    })
    expect(parsed({ ...hidden, format: 'offline' })).toMatchObject({
      onlineUrl: null,
      offCampus: true,
      adultOnSite: true,
    })
  })

  it('keeps the promise of an adult only for an action off campus', () => {
    expect(parsed({ adultOnSite: true }).adultOnSite).toBe(false)
  })

  it('cuts the summary between two words', () => {
    const long = 'word '.repeat(80)
    expect(summarise(long)).toHaveLength(279)
    expect(summarise(long).endsWith('word')).toBe(true)
    expect(summarise('a'.repeat(300))).toHaveLength(280)
    expect(summarise('Short\n text')).toBe('Short text')
  })

  it('drops the fields a proposal does not have', () => {
    const proposal = proposalInput(rules).parse({
      ...values,
      preferredCuratorId: id,
      adultOnSite: true,
      visibility: 'public',
      partnerId: id,
      coordinatorIds: [id],
      organizedBySchool: true,
      hoursAwarded: 24,
    })
    expect(proposal.preferredCuratorId).toBe(id)
    for (const field of [
      'adultOnSite',
      'visibility',
      'partnerId',
      'coordinatorIds',
      'organizedBySchool',
      'hoursAwarded',
    ])
      expect(proposal).not.toHaveProperty(field)
  })
})

describe('rules', () => {
  const errors = 'volunteer.form.errors'

  it('wants a start at least 15 minutes ahead', () => {
    const at = (startTime: string) => problems({ date: '2026-12-10', startTime })
    expect(at('10:14')).toEqual({ date: `${errors}.future` })
    expect(at('10:15')).toEqual({})
    expect(problems({ date: '2026-12-09' })).toEqual({ date: `${errors}.future` })
    expect(problems({ date: '2026-02-30' })).toEqual({ date: `${errors}.date` })
    expect(problems({ date: '' })).toEqual({ date: `${errors}.date` })
  })

  it('lets a published action keep a start that has passed', () => {
    expect(problems({ date: '2026-12-09' }, { published: true })).toEqual({})
  })

  it('wants a place, a link, or both', () => {
    expect(problems({ location: ' ' })).toEqual({ location: `${errors}.location` })
    expect(problems({ format: 'online' })).toEqual({ onlineUrl: `${errors}.url` })
    expect(problems({ format: 'hybrid', location: '' })).toEqual({
      location: `${errors}.location`,
      onlineUrl: `${errors}.url`,
    })
  })

  it('takes https links only', () => {
    for (const onlineUrl of ['http://meet.example/x', 'javascript:alert(1)', 'meet.example', 'https://'])
      expect(problems({ format: 'online', onlineUrl }), onlineUrl).toEqual({ onlineUrl: `${errors}.url` })
    expect(problems({ format: 'online', onlineUrl: 'https://meet.example/x' })).toEqual({})
  })

  it('keeps the capacity above the people who have joined', () => {
    expect(problems({ capacity: 4 }, { registered: 5 })).toEqual({ capacity: `${errors}.capacity` })
    expect(problems({ capacity: 5 }, { registered: 5 })).toEqual({})
    expect(problems({ capacity: null }, { registered: 5 })).toEqual({})
    expect(problems({ capacity: 0 })).toEqual({ capacity: null })
  })

  it('wants the lower grade first', () => {
    expect(problems({ gradeMin: 9, gradeMax: 7 })).toEqual({ gradeMax: `${errors}.grades` })
    expect(problems({ gradeMin: 9, gradeMax: 9 })).toEqual({})
    expect(problems({ gradeMin: 9 })).toEqual({})
    expect(problems({ gradeMin: 4 })).toEqual({ gradeMin: null })
  })

  it('wants an adult off campus once the action is published', () => {
    const away = { offCampus: true, adultOnSite: false }
    expect(problems(away, { published: true })).toEqual({ adultOnSite: 'errors.adult_on_site_required' })
    expect(problems({ ...away, adultOnSite: true }, { published: true })).toEqual({})
    // Approving keeps no draft, so it asks before anything is written
    expect(problems(away, { approving: true })).toEqual({ adultOnSite: 'errors.adult_on_site_required' })
    expect(problems({ ...away, format: 'online', onlineUrl: 'https://meet.test/a' }, { approving: true })).toEqual({})
    // While publishing the database answers, so that the draft is kept.
    expect(problems(away)).toEqual({})
  })

  it('checks lengths, steps and lists', () => {
    expect(problems({ title: ' ab ' })).toEqual({ title: null })
    expect(problems({ description: 'Too short' })).toEqual({ description: null })
    expect(problems({ durationHours: 0.75 })).toEqual({ durationHours: null })
    expect(problems({ durationHours: 12.5 })).toEqual({ durationHours: null })
    expect(problems({ coordinatorIds: [id, id, id, id] })).toEqual({ coordinatorIds: null })
    expect(problems({ category: 'cars' as never })).toEqual({ category: null })
  })

  it('names all mistakes at once, also when a field is wrong by itself', () => {
    expect(problems({ title: '', location: '', gradeMin: 9, gradeMax: 7 })).toEqual({
      title: null,
      location: `${errors}.location`,
      gradeMax: `${errors}.grades`,
    })
  })

  it('has copy for every message', () => {
    const keys = [
      ...Object.values(FIELD_ERRORS),
      ...['date', 'future', 'location', 'url', 'capacity', 'grades'].map((key) => `${errors}.${key}`),
      'errors.adult_on_site_required',
    ]
    for (const key of keys) {
      const text = key.split('.').reduce<unknown>((at, part) => (at as Record<string, unknown> | undefined)?.[part], ru)
      expect(text, key).toBeTypeOf('string')
    }
  })
})
