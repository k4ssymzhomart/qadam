import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedShell } from '@/components/shell/focused-shell'
import { AttendanceSkeleton } from '@/features/attendance/components/attendance-skeleton'

export default function ScanLoading() {
  const t = useTranslations('scan')
  return (
    <FocusedShell header={<AppHeader variant="focused" title={t('title')} close="/home" />}>
      <AttendanceSkeleton />
    </FocusedShell>
  )
}
