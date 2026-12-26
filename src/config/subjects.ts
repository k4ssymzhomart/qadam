// What a teacher teaches: keys of profiles.subjects (docs/03 Δ2). Copy: `common.subjects.<key>`.
export const subjects = [
  'math',
  'physics',
  'chemistry',
  'biology',
  'geography',
  'history',
  'kazakh',
  'russian',
  'english',
  'informatics',
  'art',
  'pe',
  'homeroom',
  'upbringing',
  'other',
] as const
export type Subject = (typeof subjects)[number]

/** What a student writes a work about (P4 §5.6): `works.subject` holds the key. Without the two entries only teachers have. */
export const WORK_SUBJECTS = subjects.filter(
  (s): s is Exclude<Subject, 'homeroom' | 'upbringing'> => s !== 'homeroom' && s !== 'upbringing',
)
export type WorkSubject = (typeof WORK_SUBJECTS)[number]
