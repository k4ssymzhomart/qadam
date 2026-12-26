import { describe, expect, it } from 'vitest'
import { REPORT_REASONS, reportSchema } from '@/features/reports/schemas'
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
