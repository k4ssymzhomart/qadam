import { useTranslations } from 'next-intl'
import { workSubject } from '@/features/works/schemas'
import { REVIEW_ROUNDS, REVIEW_TYPES } from '../queue-filters'
import type { ReviewQueue, ReviewQueueState } from '../types'

type Value = string | number | null
type Option = {
  /** null: this filter is off */
  value: Value
  label: string
  chosen: boolean
}
export type QueueFilter = {
  key: 'type' | 'subject' | 'grade' | 'round'
  legend: string
  /** The first one switches the filter off */
  options: Option[]
  choose: (value: Value) => void
}

type Input = Pick<ReviewQueue, 'subjects' | 'grades'> & {
  state: ReviewQueueState
  go: (next: ReviewQueueState) => void
}

/** The four filters of the queue, once for the chips of a phone and the column of a desktop. */
export function useQueueFilters({ state, subjects, grades, go }: Input): QueueFilter[] {
  const t = useTranslations('teacher.review.filter')
  const tCommon = useTranslations('common')
  const tProjects = useTranslations('projects')

  const filter = <Key extends QueueFilter['key']>(
    key: Key,
    legend: string,
    all: string,
    values: { value: NonNullable<ReviewQueueState[Key]>; label: string }[],
  ): QueueFilter => ({
    key,
    legend,
    options: [{ value: null, label: all }, ...values].map((option) => ({
      ...option,
      chosen: option.value === state[key],
    })),
    choose: (value) => go({ ...state, [key]: value }),
  })

  // From another segment or a link: what is chosen is always there to be switched off, also when no work here has it
  const { subject, grade } = state
  const known = subject && workSubject(subject)
  const missing = subject && !subjects.some(({ value }) => value === subject)
  const allSubjects = missing
    ? [...subjects, { value: subject, label: known ? tCommon(`subjects.${known}`) : subject }]
    : subjects
  const allGrades = grade && !grades.includes(grade) ? [...grades, grade].sort((a, b) => a - b) : grades

  return [
    filter(
      'type',
      t('type'),
      t('allTypes'),
      REVIEW_TYPES.map((value) => ({
        value,
        label: value === 'project' ? tProjects('type.project') : tProjects('type.research'),
      })),
    ),
    filter('subject', t('subject'), t('allSubjects'), allSubjects),
    filter(
      'grade',
      t('grade'),
      t('allGrades'),
      allGrades.map((value) => ({ value, label: tCommon('gradeLabel', { grade: value }) })),
    ),
    filter(
      'round',
      t('round'),
      t('allRounds'),
      REVIEW_ROUNDS.map((value) => ({ value, label: tProjects('round', { n: value === 3 ? '3+' : String(value) }) })),
    ),
  ]
}
