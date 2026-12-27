'use client'
import { useLocale, useTranslations } from 'next-intl'
import { DataTable } from '@/components/ui/data-table'
import { Spinner } from '@/components/ui/spinner'
import {
  AttendanceAvatar,
  AttendanceDispute,
  AttendanceMark,
  AttendanceMenu,
  hoursText,
  RevokedCertificate,
  type AttendanceRowProps,
} from '@/components/volunteer/attendance-row'

const markIdOf = ({ row }: AttendanceRowProps) => `attendance-mark-${row.signupId}`

/** The same list from 1200 px, in columns: the hours of everybody who is marked, not only the changed ones (docs/02 §7.20) */
export function AttendanceTable({ rows }: { rows: AttendanceRowProps[] }) {
  const t = useTranslations('attendance')
  const tExport = useTranslations('export.columns')
  const tVolunteer = useTranslations('volunteer')
  const tSchool = useTranslations('teacher.school')
  const tAdmin = useTranslations('admin')
  const locale = useLocale()
  const withMenu = rows.some(({ onChangeHours, onUnmark, certificate }) => onChangeHours ?? onUnmark ?? certificate)
  return (
    <DataTable
      flush
      // The table scrolls, so it cuts off a menu that opens under its last rows: while one is open, there is room for it
      className="[&:has([role=menu])>[role=region]]:pb-44"
      caption={t('table.caption')}
      rows={rows}
      rowKey={({ row }) => row.signupId}
      rowTestId="attendance-row"
      empty={null}
      columns={[
        {
          key: 'student',
          header: t('board.student'),
          rowHeader: true,
          className: 'min-w-60',
          cell: ({ row, certificate }) => (
            <div className="flex flex-col gap-2 text-body">
              <div className="flex items-center gap-3.5">
                <AttendanceAvatar row={row} />
                <div className="min-w-0">
                  <span className="wrap-break-word">{row.name}</span>
                  <RevokedCertificate certificate={certificate} />
                </div>
              </div>
              {row.dispute && <AttendanceDispute message={row.dispute} />}
            </div>
          ),
        },
        { key: 'grade', header: tExport('grade'), className: 'whitespace-nowrap', cell: ({ row }) => row.gradeLabel },
        {
          key: 'mark',
          header: tExport('attendance'),
          cell: (one) => <AttendanceMark {...one} markId={markIdOf(one)} />,
        },
        {
          key: 'hours',
          header: t('hoursSheet.hours'),
          numeric: true,
          className: 'whitespace-nowrap',
          cell: ({ row }) => row.status === 'attended' && tVolunteer('hours', { n: hoursText(row.hours, locale) }),
        },
        {
          key: 'time',
          header: tSchool('time'),
          numeric: true,
          cell: ({ row, pending }) =>
            pending ? (
              <Spinner size={20} decorative className="ml-auto" />
            ) : (
              row.status === 'attended' && row.markedAtLabel
            ),
        },
        ...(withMenu
          ? [
              {
                key: 'menu',
                header: tAdmin('actions'),
                actions: true,
                className: 'w-14',
                cell: (one: AttendanceRowProps) => <AttendanceMenu {...one} markId={markIdOf(one)} />,
              },
            ]
          : []),
      ]}
    />
  )
}
