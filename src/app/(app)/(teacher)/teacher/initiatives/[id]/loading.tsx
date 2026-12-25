import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { AttendanceSkeleton } from '@/features/attendance/components/attendance-skeleton'

export default function InitiativeLoading() {
  const t = useTranslations('nav')
  return (
    <>
      <AppHeader variant="pushed" title={t('events')} hideTitle back="/teacher/initiatives" />
      <AttendanceSkeleton />
    </>
  )
}
