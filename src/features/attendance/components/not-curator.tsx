import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { Notice } from '@/components/ui/notice'
import { StatusPill } from '@/components/ui/status-pill'
import type { AttendanceHeader } from '../queries'

/** Another teacher's action: when it is and how many signed up, no people (P3-S17). */
export function NotCurator({ action }: { action: AttendanceHeader }) {
  const t = useTranslations('attendance')
  const tTeacher = useTranslations('teacher.initiatives')
  const tStatus = useTranslations('volunteer.initiativeStatus')
  return (
    <div data-testid="attendance-board">
      <AppHeader variant="pushed" title={action.title} back="/teacher/initiatives" />
      <div className="flex max-w-reading flex-col gap-4 px-page pb-6 lg:px-page-lg max-[359px]:px-page-sm">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-body text-muted">{action.dateLabel}</p>
          <StatusPill kind="initiative_status" status={action.status} label={tStatus(action.status)} />
        </div>
        <p className="text-body-strong tabular-nums" data-testid="attendance-counts">
          {tTeacher('signedUp', { n: action.registered })}
        </p>
        <Notice data-testid="attendance-not-curator">{t('notCurator')}</Notice>
      </div>
    </div>
  )
}
