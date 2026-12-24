import { useTranslations } from 'next-intl'
import type { StudentRow } from '../types'

/** «Аружан С. · 9 класс · 12 дек»: display name, grade, sign-up day. Works on the server and in the browser. */
export function useStudentMeta() {
  const t = useTranslations('common')
  return (s: Pick<StudentRow, 'displayName' | 'grade' | 'joined'>) =>
    [s.displayName, s.grade && t('gradeLabel', { grade: s.grade }), s.joined].filter(Boolean).join(' · ')
}
