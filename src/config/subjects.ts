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
