'use client'
import { useTranslations } from 'next-intl'
import type { ComponentProps } from 'react'
import { RequiredCheck } from '@/features/volunteer/components/form-fields'
import { FIELD_ID } from './work-fields'

type SurnameBoxProps = Omit<ComponentProps<typeof RequiredCheck>, 'label'> & { isAuthor: boolean }

/** «В файлах нет моей фамилии» (P4-S3, N5), asked anew each time. A teammate confirms it about the author. */
export function SurnameBox({ isAuthor, ...rest }: SurnameBoxProps) {
  const t = useTranslations('projects')
  return (
    <RequiredCheck
      {...rest}
      label={isAuthor ? t('noSurname') : t('noSurnameAuthor')}
      data-testid={FIELD_ID.noSurname}
    />
  )
}
