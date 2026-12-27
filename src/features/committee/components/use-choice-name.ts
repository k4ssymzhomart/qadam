'use client'
import { useTranslations } from 'next-intl'
import type { CertificateKind } from '@/features/certificates/types'
import type { Choice } from '../choices'

/** «Защищённый проект» is what a committee looks for; the others are called as on the certificates. */
export function useAchievementName() {
  const t = useTranslations('committee')
  const tKind = useTranslations('certificates.kind')
  return (kind: CertificateKind) => (kind === 'project_defense' ? t('filter.defendedProject') : tKind(kind))
}

/** The words on the chip of a filter that is set */
export function useChoiceName(schools: { id: string; name: string }[]) {
  const t = useTranslations('committee')
  const tCategory = useTranslations('categories')
  const tCommon = useTranslations('common')
  const achievementName = useAchievementName()
  return (choice: Choice): string => {
    switch (choice.kind) {
      case 'direction':
        return tCategory(choice.value)
      case 'skill':
      case 'topic':
        return choice.value
      case 'achievement':
        return achievementName(choice.value)
      case 'hours':
        return t('filter.hoursFrom', { n: choice.value })
      case 'grade':
        return choice.from === choice.to
          ? tCommon('gradeLabel', { grade: choice.from })
          : t('filter.gradeRange', { from: choice.from, to: choice.to })
      case 'school':
        // Of an old address: a school that is not active any more
        return schools.find(({ id }) => id === choice.value)?.name ?? t('filter.school')
    }
  }
}
