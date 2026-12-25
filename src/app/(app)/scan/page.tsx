import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { z } from 'zod'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedShell } from '@/components/shell/focused-shell'
import { brand } from '@/config/brand'
import { AttendanceBoard } from '@/features/attendance/components/attendance-board'
import { NoGrant, NothingToday } from '@/features/attendance/components/no-grant'
import { ScanTargetPicker } from '@/features/attendance/components/scan-target-picker'
import { getAttendanceBoard } from '@/features/attendance/queries'
import { getLiveScanTargets } from '@/features/profile/hours-queries'
import { getSchoolStudents } from '@/features/volunteer/queries'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('scan'))('title')} · ${brand.name}` }
}

/**
 * /scan (docs/01 §4.2): student coordinators mark participants here. `?initiative=` is the action; without it a single
 * open action is taken, several are offered. Curators mark on the action's own page.
 */
export default async function ScanPage({ searchParams }: PageProps<'/scan'>) {
  const viewer = await requireOnboarded()
  const [{ initiative }, locale, t] = await Promise.all([
    searchParams,
    getLocale() as Promise<Locale>,
    getTranslations('scan'),
  ])
  const page = (children: ReactNode) => (
    <FocusedShell header={<AppHeader variant="focused" title={t('title')} close="/home" />}>{children}</FocusedShell>
  )

  if (initiative !== undefined) {
    const id = z.uuid().safeParse(initiative)
    const view = id.success ? await getAttendanceBoard(id.data, viewer, locale) : null
    if (!view || view.notCurator || view.mode !== 'coordinator') return page(<NoGrant />)
    const students = view.status === 'published' ? await getSchoolStudents(viewer, locale) : []
    return page(<AttendanceBoard key={view.initiativeId} data={view} grants={view.grants} students={students} />)
  }

  const targets = await getLiveScanTargets(viewer, locale)
  if (targets.length === 1) redirect(`/scan?initiative=${targets[0]!.id}`)
  if (targets.length > 1)
    return page(
      <div className="mx-auto w-full max-w-column px-page py-6 max-[359px]:px-page-sm">
        <ScanTargetPicker targets={targets} />
      </div>,
    )
  return page(viewer.liveGrants.some((g) => g.scope !== 'campaign') ? <NothingToday /> : <NoGrant />)
}
