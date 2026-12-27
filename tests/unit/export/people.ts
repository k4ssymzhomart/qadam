import { createTranslator } from 'next-intl'
import type { Words } from '@/features/export/model'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'

const messages = { ru, kk: kk as unknown as typeof ru, en: en as unknown as typeof ru }
export const wordsIn = (locale: Locale, namespace?: string): Words => ({
  locale,
  t: createTranslator({ locale, messages: messages[locale], namespace: namespace as never }) as unknown as Words['t'],
})

export const viewerWith = (over: Partial<Viewer> = {}): Viewer => ({
  id: 'viewer-1',
  role: 'student',
  schoolId: 'school-1',
  onboarded: true,
  teacherStatus: 'none',
  isStudentMember: false,
  isStaff: false,
  isSchoolAdmin: false,
  isCommittee: false,
  isAdmin: false,
  locale: 'ru',
  displayName: 'Аружан С.',
  avatarPreset: null,
  liveGrants: [],
  grade: null,
  schoolVerifiedVia: null,
  membershipDeclined: false,
  deletionRequestedAt: null,
  institution: null,
  committeeSeatRevoked: false,
  ...over,
})
export const student = viewerWith({ isStudentMember: true, grade: 9 })
export const teacher = viewerWith({ role: 'teacher', teacherStatus: 'verified', isStaff: true })
export const schoolAdmin = viewerWith({
  role: 'school_admin',
  teacherStatus: 'verified',
  isStaff: true,
  isSchoolAdmin: true,
})
export const committee = viewerWith({
  role: 'committee',
  schoolId: null,
  isCommittee: true,
  institution: 'Demo University',
})
export const admin = viewerWith({ role: 'admin', schoolId: null, isAdmin: true })

export const FORMULA = '=HYPERLINK("https://evil.test","Открыть")'
/** What may never stand in a file. The rows below carry all of it. */
export const SECRETS = [
  'СЕКРЕТНЫЙ ОТЗЫВ',
  'secret@example.test',
  '77019998877',
  'mother@example.test',
  'id-of-the-student',
  'id-of-the-work',
  'id-of-the-teacher',
  'storage/path.pdf',
  '4711',
]
/** `committee_student_detail` as it is, and what a mistake in it could add one day: a mark, a comment, a contact, ids */
export const detailOf = (over: object = {}) => ({
  id: 'id-of-the-student',
  display_name: 'Аружан С.',
  full_name: 'Сейткали Аружан Ерланқызы',
  grade: 9,
  avatar_preset: null,
  bio: null,
  skills: ['python'],
  interests: ['ecology'],
  email: 'secret@example.test',
  phone: '+77019998877',
  guardian_contact: 'mother@example.test',
  school: { id: 'school-1', ru: 'Школа BINOM', kk: 'BINOM мектебі', en: null, phone: '+77019998877' },
  hours_total: 12.5,
  events_confirmed: 2,
  hours_by_initiative: [
    { title: 'Сбор макулатуры', ends_at: '2026-12-23T23:14:21.472512+00:00', hours: 2.5, id: 'id-of-the-work' },
    { title: FORMULA, ends_at: '2026-05-10T08:00:00Z', hours: 10, note: 'СЕКРЕТНЫЙ ОТЗЫВ' },
  ],
  works: [
    {
      id: 'id-of-the-work',
      type: 'research',
      title: 'Качество воды в реке Есиль',
      summary: 'Пробы воды',
      subject: 'chemistry',
      tags: ['вода'],
      reviewed_at: '2026-12-19T21:14:21Z',
      defended_at: '2026-12-20T07:00:00Z',
      team_work: false,
      reviewer: 'Гульнара Сериковна',
      last_grade: 4711,
      grade: 4711,
      comment: 'СЕКРЕТНЫЙ ОТЗЫВ',
      reviews: [{ grade: 4711, comment: 'СЕКРЕТНЫЙ ОТЗЫВ', reviewer_id: 'id-of-the-teacher' }],
      cover_path: 'storage/path.pdf',
    },
    {
      id: 'id-of-the-work',
      type: 'project',
      title: 'Әлем картасы',
      summary: null,
      subject: ' свой предмет ',
      tags: [],
      reviewed_at: '2026-12-01T10:00:00Z',
      defended_at: null,
      team_work: true,
      reviewer: null,
      last_grade: 4711,
    },
  ],
  certificates: [
    {
      code: 'QDM-EJ85-K3MH',
      kind: 'volunteer_hours',
      title: 'Сбор макулатуры',
      issued_at: '2026-12-26T21:14:21Z',
      hours: 2.5,
      snapshot: { grade: 4711, recipient_email: 'secret@example.test' },
    },
    {
      code: 'QDM-QHZ0-ANWD',
      kind: 'project_defense',
      title: 'Качество воды',
      issued_at: '2026-12-20T10:00:00Z',
      hours: null,
    },
  ],
  ...over,
})
