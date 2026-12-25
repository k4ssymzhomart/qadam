import { describe, expect, it } from 'vitest'
import { organiserLine } from '@/features/volunteer/organiser-line'

const input = {
  organizedBySchool: false,
  schoolName: 'BINOM School',
  proposedByStudent: false,
  curatorLabel: 'Гульнара Сериковна',
  organizerLabel: 'Гульнара Сериковна, учитель биологии',
}

describe('organiserLine (docs/03 §6.8)', () => {
  it('names the school', () => {
    expect(organiserLine({ ...input, organizedBySchool: true })).toEqual({ kind: 'school', name: 'BINOM School' })
  })
  it('names the teacher', () => {
    expect(organiserLine(input)).toEqual({ kind: 'person', name: 'Гульнара Сериковна, учитель биологии' })
  })
  it('never names a student organiser, even if a label got into the database', () => {
    expect(organiserLine({ ...input, proposedByStudent: true, organizerLabel: 'Аружан С.' })).toEqual({
      kind: 'student',
      curator: 'Гульнара Сериковна',
    })
    expect(
      organiserLine({ ...input, proposedByStudent: true, organizerLabel: 'Аружан С.', curatorLabel: null }),
    ).toEqual({ kind: 'student', curator: null })
    expect(
      organiserLine({
        ...input,
        organizedBySchool: true,
        schoolName: null,
        proposedByStudent: true,
        curatorLabel: ' ',
      }),
    ).toEqual({ kind: 'student', curator: null })
  })
  it('says nothing when there is nobody to name', () => {
    expect(organiserLine({ ...input, organizerLabel: null })).toEqual({ kind: 'none' })
    expect(organiserLine({ ...input, organizerLabel: '  ' })).toEqual({ kind: 'none' })
  })
})
