import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { NoAccess } from '@/components/shell/no-access-screen'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { brand } from '@/config/brand'
import { CoordinatorsView } from '@/features/admin/components/coordinators-view'
import { StudentsView } from '@/features/admin/components/students-view'
import { TeachersView } from '@/features/admin/components/teachers-view'
import {
  findStudents,
  getGrantOptions,
  getGrants,
  getStudentQueues,
  getTeachers,
  getWaitingCounts,
} from '@/features/admin/queries'
import { SchoolCampaigns } from '@/features/launch/components/admin/school-campaigns'
import { getCampaignList } from '@/features/launch/queries'
import { ReportsView } from '@/features/reports/components/reports-view'
import { countReported, getReportQueue } from '@/features/reports/queries'
import { StatsView } from '@/features/stats/components/stats-view'
import { getSchoolStats } from '@/features/stats/queries'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded, staffGate, type Viewer } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('school')} · ${brand.name}` }
}

const VIEWS = ['teachers', 'students', 'coordinators', 'reports', 'stats', 'campaigns'] as const
type View = (typeof VIEWS)[number]
/** Without `?view=`: the first of these with somebody or something that waits */
const WAITING_FIRST = ['students', 'teachers', 'reports'] as const satisfies View[]

/** /teacher/school (docs/02 §7.34): the desk of the school's deputy head [ROLE3, ROLE5, N9, F5.3]. */
export default async function SchoolPage({ searchParams }: PageProps<'/teacher/school'>) {
  const viewer = await requireOnboarded({ roleHint: 'teacher' })
  const gate = staffGate(viewer)
  if (gate) return <NoAccess viewer={viewer} reason={gate} />
  if (!viewer.isSchoolAdmin || !viewer.schoolId) return <NoAccess viewer={viewer} reason="schoolAdminOnly" />

  const [{ view: asked }, waiting, reports, t, tNav] = await Promise.all([
    searchParams,
    getWaitingCounts(viewer.schoolId),
    countReported(viewer),
    getTranslations('teacher.school'),
    getTranslations('nav'),
  ])
  const count: Partial<Record<View, number>> = {
    teachers: waiting.teachers,
    students: waiting.students + waiting.consent,
    reports,
  }
  const view = VIEWS.find((v) => v === asked)
  // From here on the address names the list: a decision reads the page again, and must not lead to another one
  if (!view) redirect(`/teacher/school?view=${WAITING_FIRST.find((v) => count[v]) ?? 'students'}`)

  return (
    <div className="lg:min-h-dvh lg:bg-mist" data-testid="school-hub">
      <AppHeader variant="root" title={tNav('school')} />
      <ChipGroup selection="none" layout="scroll" legend={tNav('school')} className="mt-2 lg:px-6">
        {VIEWS.map((v) => (
          <Chip
            key={v}
            as="link"
            href={`/teacher/school?view=${v}`}
            label={t(v)}
            count={count[v] || undefined}
            selected={v === view}
            className={v === view ? undefined : 'lg:bg-white'}
            data-testid={`school-view-${v}`}
          />
        ))}
      </ChipGroup>
      <div className="px-page pb-10 lg:max-w-app lg:px-page-lg lg:pt-6">
        <Panel view={view} viewer={viewer} schoolId={viewer.schoolId} />
      </div>
    </div>
  )
}

async function Panel({ view, viewer, schoolId }: { view: View; viewer: Viewer; schoolId: string }) {
  if (view === 'reports') return <ReportsView groups={await getReportQueue(viewer, (await getLocale()) as Locale)} />
  if (view === 'stats') return <StatsView stats={await getSchoolStats(schoolId)} />
  if (view === 'campaigns')
    return <SchoolCampaigns campaigns={await getCampaignList(viewer, (await getLocale()) as Locale)} />
  if (view === 'teachers') return <TeachersView teachers={await getTeachers(schoolId)} selfId={viewer.id} />
  if (view === 'coordinators') {
    const [grants, options] = await Promise.all([getGrants(schoolId), getGrantOptions(schoolId)])
    return <CoordinatorsView grants={grants} options={options} />
  }
  const [queues, all] = await Promise.all([getStudentQueues(schoolId), findStudents(schoolId, '', 0)])
  return <StudentsView {...queues} all={all} />
}
