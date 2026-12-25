import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { AttendanceSkeleton } from '@/features/attendance/components/attendance-skeleton'

export default function InitiativeLoading() {
  const t = useTranslations('attendance')
  return (
    <>
      <AppHeader variant="pushed" title={t('mark')} hideTitle back="/teacher/initiatives" />
      <AttendanceSkeleton />
    </>
  )
}
