/** The mark of the review, which the table of certificates holds as well: R6 keeps it off everything that leaves the app. */
export const MARK = '4711'
/** What else no certificate may say */
export const SECRETS = [
  'secret@example.test',
  '77019998877',
  'id-of-the-holder',
  'id-of-the-teacher',
  'СЕКРЕТНЫЙ ОТЗЫВ',
]

/** A row as the route reads it, and what a mistake in the select or in the snapshot could add one day */
export const certificateRow = (over: Record<string, unknown> = {}, snapshot: Record<string, unknown> = {}) => ({
  id: 'id-of-the-certificate',
  code: 'QDM-7F3K-9X2M',
  kind: 'participation',
  status: 'issued',
  recipient_id: 'id-of-the-holder' as string | null,
  title: 'Сбор макулатуры',
  recipient_name: 'Сейткали Аружан Ерланқызы',
  hours: 2.5 as number | null,
  issued_at: '2026-12-26T22:32:38.55+00:00',
  pdf_path: null as string | null,
  grade: Number(MARK),
  last_grade: Number(MARK),
  email: 'secret@example.test',
  ...over,
  snapshot: {
    recipient_short: 'Аружан С.',
    school: { ru: 'Школа BINOM', kk: 'BINOM мектебі', en: 'BINOM School', phone: '+77019998877' },
    partners: [{ slug: 'binom', name_ru: 'Школа BINOM', seal_path: 'binom/seal.png', logo_path: null, grade: 4711 }],
    signatory: { name: 'Маратов Айдос Серикович', title: 'Завуч', id: 'id-of-the-teacher', grade: 4711 },
    grade: Number(MARK),
    review: { grade: Number(MARK), comment: 'СЕКРЕТНЫЙ ОТЗЫВ' },
    ...snapshot,
  },
})
