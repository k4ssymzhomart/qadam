import { describe, expect, it } from 'vitest'
import { hideWorkSchema, isReason, keepItemSchema, REPORT_REASONS, reportSchema } from '@/features/reports/schemas'
import { fieldErrors } from '@/features/works/field-errors'

const target = { targetType: 'work', targetId: '50000000-0000-4000-a000-000000000001' } as const
const errors = (input: unknown) => {
  const result = reportSchema.safeParse(input)
  if (result.success) return {}
  return Object.fromEntries(Object.entries(fieldErrors(result.error)).map(([field, e]) => [field, e!.key]))
}

describe('reportSchema', () => {
  it('takes one of six reasons and a few words', () => {
    expect(REPORT_REASONS).toHaveLength(6)
    for (const reason of REPORT_REASONS)
      expect(reportSchema.parse({ ...target, reason, details: ' В файле есть телефон. \n' })).toEqual({
        ...target,
        reason,
        details: 'В файле есть телефон.',
      })
    expect(reportSchema.parse({ ...target, reason: 'spam' }).details).toBeNull()
    expect(reportSchema.parse({ ...target, reason: 'spam', details: '  ' }).details).toBeNull()
  })

  it('says what is missing', () => {
    expect(errors({ ...target, reason: null })).toEqual({ reason: 'common.report.reasonMissing' })
    expect(errors(target)).toEqual({ reason: 'common.report.reasonMissing' })
    expect(errors({ ...target, reason: 'boring' })).toEqual({ reason: 'common.report.reasonMissing' })
    expect(errors({ ...target, reason: 'spam', details: 'я'.repeat(300) })).toEqual({})
    expect(errors({ ...target, reason: 'spam', details: 'я'.repeat(301) })).toEqual({
      details: 'common.report.detailsMax',
    })
  })

  it('knows four targets, and no profile: nobody reports a person here', () => {
    const type = (targetType: string) => reportSchema.safeParse({ ...target, targetType, reason: 'spam' }).success
    expect(['work', 'team', 'initiative', 'hackathon'].map(type)).toEqual([true, true, true, true])
    expect(type('profile')).toBe(false)
    expect(errors({ ...target, targetId: '1', reason: 'spam' })).toEqual({ targetId: 'errors.invalid_input' })
  })
})

describe('what the school decides (P5 §5.6)', () => {
  const workId = target.targetId
  const wrong = (input: unknown) => {
    const result = hideWorkSchema.safeParse(input)
    if (result.success) return {}
    return Object.fromEntries(Object.entries(fieldErrors(result.error)).map(([field, e]) => [field, e!.key]))
  }

  it('hides a work with a reason of 3 to 300 characters, in one line', () => {
    expect(hideWorkSchema.parse({ workId, reason: ' В файле \n виден  телефон. ' })).toEqual({
      workId,
      reason: 'В файле виден телефон.',
    })
    for (const reason of ['', '  ', 'ой', ' ой ', '\u200B\u200B\u200B', 'о\u00AD\u00ADй', 'я'.repeat(301)])
      expect(wrong({ workId, reason })).toEqual({ reason: 'teacher.school.reasonHint' })
    for (const reason of ['нет', 'я'.repeat(300)]) expect(wrong({ workId, reason })).toEqual({})
    expect(wrong({ workId })).toEqual({ reason: 'errors.invalid_input' })
    expect(wrong({ workId: '1', reason: 'нет темы' })).toEqual({ workId: 'errors.invalid_input' })
  })

  it('keeps whatever can be in the queue, a person too', () => {
    for (const targetType of ['work', 'team', 'initiative', 'hackathon', 'profile'])
      expect(keepItemSchema.parse({ targetType, targetId: workId })).toEqual({ targetType, targetId: workId })
    for (const input of [{ targetType: 'school', targetId: workId }, { targetType: 'work', targetId: '1' }, null])
      expect(keepItemSchema.safeParse(input).success).toBe(false)
  })

  it('knows the reasons that have words', () => {
    expect(REPORT_REASONS.every(isReason)).toBe(true)
    for (const reason of ['', 'toString', 'Спам', null, 3, ['spam']]) expect(isReason(reason)).toBe(false)
  })
})
