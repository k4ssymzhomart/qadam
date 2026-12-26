import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkReview, REVIEW_COMMENT_MAX, reviewSchema, type ReviewValues } from '@/features/reviews/schemas'
import { fieldErrors, formError } from '@/features/works/field-errors'

const TODAY = '2026-12-19'
/** 01:30 in Almaty on 19 December: in London it is still the 18th */
const NOW = new Date('2026-12-18T20:30:00Z')

const work = {
  workId: '50000000-0000-4000-a000-000000000001',
  // `submitted_at` as PostgREST writes it, down to the microsecond
  version: '2026-12-12T21:14:21.472512+00:00',
}
const accepted: ReviewValues = {
  expected: 'submitted',
  decision: 'reviewed',
  grade: 5,
  comment: null,
  defended: false,
  defendedOn: null,
}
const returned: ReviewValues = { ...accepted, decision: 'needs_revision', grade: null, comment: 'Добавь источники' }
const defence: ReviewValues = {
  ...accepted,
  expected: 'reviewed',
  grade: null,
  defended: true,
  defendedOn: TODAY,
}
/** Both the panel and the action: what is wrong, field by field */
const errors = (values: object) => {
  const result = reviewSchema.safeParse({ ...work, ...values })
  const own = checkReview(values as ReviewValues, TODAY)
  const sent = result.success ? {} : fieldErrors(result.error)
  if (!Object.values(sent).some((e) => e!.key === 'errors.invalid_input')) expect(sent).toEqual(own)
  return Object.fromEntries(Object.entries(sent).map(([field, e]) => [field, e!.key]))
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('reviewSchema', () => {
  it('takes a mark, a comment or none, and says exactly which version was read', () => {
    expect(reviewSchema.parse({ ...work, ...accepted })).toEqual({ ...work, ...accepted })
    expect(reviewSchema.parse({ ...work, ...accepted, comment: '  Отличная работа \r\n\n' }).comment).toBe(
      'Отличная работа',
    )
    for (const comment of ['', '  \n ', '\u200B', undefined])
      expect(reviewSchema.parse({ ...work, ...accepted, comment }).comment).toBeNull()
  })

  it('needs a mark from 1 to 5 for «Проверено»', () => {
    for (const grade of [1, 2, 3, 4, 5]) expect(errors({ ...accepted, grade })).toEqual({})
    for (const grade of [null, undefined, 0, 6, -1, 4.5, 100])
      expect(errors({ ...accepted, grade })).toEqual({ grade: 'teacher.review.markRequired' })
    expect(errors({ ...accepted, grade: '5' })).toEqual({ grade: 'errors.invalid_input' })
    expect(errors({ ...accepted, grade: Number.NaN })).toEqual({ grade: 'errors.invalid_input' })
  })

  it('needs a comment for «Нужна доработка», also when a reviewed work goes back', () => {
    for (const expected of ['submitted', 'reviewed'] as const) {
      expect(errors({ ...returned, expected })).toEqual({})
      for (const comment of ['', '   ', '\n', '\u200B\u2060', null, undefined])
        expect(errors({ ...returned, expected, comment })).toEqual({ comment: 'teacher.review.commentRequired' })
    }
  })

  it('says it when a comment is too long, and never cuts it', () => {
    expect(errors({ ...returned, comment: 'я'.repeat(REVIEW_COMMENT_MAX) })).toEqual({})
    expect(errors({ ...accepted, comment: 'я'.repeat(REVIEW_COMMENT_MAX + 1) })).toEqual({
      comment: 'common.report.detailsMax',
    })
    expect(checkReview({ ...returned, comment: 'я'.repeat(6000) }, TODAY)).toEqual({
      comment: { key: 'common.report.detailsMax', values: { n: '5000' } },
    })
  })

  it('records a defence later without asking for the mark again', () => {
    expect(errors(defence)).toEqual({})
    expect(reviewSchema.parse({ ...work, ...defence })).toEqual({ ...work, ...defence })
    // Without the defence there would be nothing to save.
    expect(errors({ ...defence, defended: false })).toEqual({ defended: 'errors.invalid_input' })
  })

  it('knows today in Almaty, not in London', () => {
    expect(errors({ ...accepted, defended: true, defendedOn: '2026-12-18' })).toEqual({})
    expect(errors({ ...accepted, defended: true, defendedOn: '2026-12-19' })).toEqual({})
    for (const defendedOn of ['2026-12-20', '2027-01-01'])
      expect(errors({ ...accepted, defended: true, defendedOn })).toEqual({ defendedOn: 'teacher.review.dateInFuture' })
    vi.setSystemTime(new Date('2026-12-18T18:59:59Z'))
    expect(reviewSchema.safeParse({ ...work, ...accepted, defended: true, defendedOn: '2026-12-19' }).success).toBe(
      false,
    )
  })

  it('needs a day that exists: a certificate never gets a date that nobody has seen', () => {
    for (const defendedOn of [null, '', undefined, '2026-02-30', '19.12.2026', '2026-12-19T10:00:00Z', '0'])
      expect(errors({ ...accepted, defended: true, defendedOn })).toEqual({
        defendedOn: 'teacher.review.dateRequired',
      })
  })

  it('ignores what the screen does not show any more', () => {
    // The switch is off: the date behind it neither stops the teacher nor reaches the database.
    for (const defendedOn of ['2027-01-01', '', 'x'])
      expect(reviewSchema.parse({ ...work, ...accepted, defendedOn }).defendedOn).toBeNull()
    // A mark and a defence that were chosen before «Нужна доработка»
    expect(reviewSchema.parse({ ...work, ...returned, grade: 2, defended: true, defendedOn: '2027-01-01' })).toEqual({
      ...work,
      ...returned,
    })
    expect(errors({ ...returned, grade: 9 })).toEqual({})
  })

  it('names every mistake at once, the topmost first', () => {
    const wrong = { ...accepted, grade: null, comment: 'я'.repeat(5001), defended: true, defendedOn: '2027-01-01' }
    expect(Object.keys(errors(wrong))).toEqual(['grade', 'comment', 'defendedOn'])
    const result = reviewSchema.safeParse({ ...work, ...wrong })
    expect(formError(result.error!)).toMatchObject({ key: 'teacher.review.markRequired', field: 'grade' })
  })

  it('refuses what no screen sends', () => {
    expect(errors({ ...accepted, workId: '1' })).toEqual({ workId: 'errors.invalid_input' })
    expect(errors({ ...accepted, expected: 'draft' })).toHaveProperty('expected')
    expect(errors({ ...accepted, decision: 'rejected' })).toHaveProperty('decision')
    for (const version of [undefined, null, '', 'yesterday', '2026-12-12'])
      expect(errors({ ...accepted, version })).toEqual({ version: 'errors.invalid_input' })
    expect(reviewSchema.safeParse(null).success).toBe(false)
  })
})
