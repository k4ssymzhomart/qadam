// «9 класс» · «9-сынып» · "Grade 9" (`common.gradeLabel`). Server only: the message files must not reach the browser.
// Client components call useTranslations('common') with the same key.
import 'server-only'
import { createTranslator } from 'next-intl'
import type { Locale } from '@/i18n/locales'
import en from '../../messages/en.json'
import kk from '../../messages/kk.json'
import ru from '../../messages/ru.json'

const labels = { ru: ru.common.gradeLabel, kk: kk.common.gradeLabel, en: en.common.gradeLabel }

export const formatGrade = (grade: number, locale: Locale): string =>
  createTranslator({ locale, messages: { common: { gradeLabel: labels[locale] } } })('common.gradeLabel', { grade })
