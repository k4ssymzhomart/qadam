import { describe, expect, it } from 'vitest'
import { emptyCommitteeQuery } from '@/features/committee/filters'
import {
  countStudentsSchema,
  moreStudentsSchema,
  shortlistNoteSchema,
  shortlistSchema,
} from '@/features/committee/schemas'
import { fieldErrors } from '@/features/works/field-errors'

const studentId = '10000000-0000-4000-a000-000000000005'
const errors = (schema: typeof shortlistNoteSchema | typeof moreStudentsSchema, input: unknown) => {
  const result = schema.safeParse(input)
  return result.success ? {} : fieldErrors(result.error)
}

describe('the shortlist', () => {
  it('is told what it shall hold', () => {
    expect(shortlistSchema.parse({ studentId, on: true })).toEqual({ studentId, on: true })
    for (const input of [{ studentId }, { studentId, on: 'false' }, { studentId: 'aru', on: true }, null])
      expect(shortlistSchema.safeParse(input).success).toBe(false)
  })

  it('takes a note of 200 characters, several lines too, and an empty one is none', () => {
    const note = (text: string | null) => shortlistNoteSchema.parse({ studentId, note: text }).note
    expect(note('  Грант \r\n спросить школу ')).toBe('Грант \n спросить школу')
    for (const empty of ['', ' \n ', '\u200B', null]) expect(note(empty)).toBeNull()
    expect(note('я'.repeat(200))).toHaveLength(200)
    expect(errors(shortlistNoteSchema, { studentId, note: 'я'.repeat(201) })).toEqual({
      note: { key: 'common.report.detailsMax', values: { n: '200' } },
    })
    // A forgotten note must not delete the one that is there.
    expect(errors(shortlistNoteSchema, { studentId })).toEqual({ note: { key: 'errors.invalid_input' } })
  })
})

describe('the calls of the search', () => {
  it('take the filters of the sheet; what is left out is not chosen', () => {
    expect(countStudentsSchema.parse({ query: {} }).query).toEqual(emptyCommitteeQuery)
    expect(moreStudentsSchema.parse({ query: { q: 'python', hours: 25 }, offset: 20 })).toEqual({
      query: { ...emptyCommitteeQuery, q: 'python', hours: 25 },
      offset: 20,
    })
  })

  it('count what the page is going to show', () => {
    expect(
      countStudentsSchema.parse({
        query: {
          q: ' вода ',
          skills: ['Python, C#', 'python'],
          directions: ['it', 'ecology'],
          gradeMin: 11,
          gradeMax: 9,
        },
      }).query,
    ).toEqual({
      ...emptyCommitteeQuery,
      q: 'вода',
      skills: ['python', 'c#'],
      directions: ['ecology', 'it'],
      gradeMin: 9,
      gradeMax: 11,
    })
  })

  it.each([
    { hours: 11 },
    { gradeMin: 8 },
    { gradeMax: '11' },
    { directions: ['politics'] },
    { achievements: ['diploma'] },
    { school: 'binom' },
    { skills: 'python' },
    { skills: Array(101).fill('python') },
    { page: 0 },
    null,
  ])('refuse the filters %j, which no sheet has', (query) => {
    expect(countStudentsSchema.safeParse({ query }).success).toBe(false)
  })

  it('refuse an offset that no list has reached', () => {
    for (const offset of [-1, 1.5, '20', null, Infinity, 10_001])
      expect(errors(moreStudentsSchema, { query: {}, offset })).toEqual({ offset: { key: 'errors.invalid_input' } })
  })
})
