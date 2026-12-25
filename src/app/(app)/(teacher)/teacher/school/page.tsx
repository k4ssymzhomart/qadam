import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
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
import { requireOnboarded, staffGate } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('school')} · ${brand.name}` }
}

// «Жалобы» and «Статистика» arrive with P4 and P5
const VIEWS = ['teachers', 'students', 'coordinators'] as const
type View = (typeof VIEWS)[number]

/** /teacher/school (docs/02 §7.34): the desk of the school's deputy head [ROLE3, ROLE5, N9]. */
export default async function SchoolPage({ searchParams }: PageProps<'/teacher/school'>) {
  const viewer = await requireOnboarded({ roleHint: 'teacher' })
  const gate = staffGate(viewer)
  if (gate) return <NoAccess viewer={viewer} reason={gate} />
  if (!viewer.isSchoolAdmin || !viewer.schoolId) return <NoAccess viewer={viewer} reason="schoolAdminOnly" />

  const [{ view: asked }, waiting, t, tNav] = await Promise.all([
    searchParams,
    getWaitingCounts(viewer.schoolId),
    getTranslations('teacher.school'),
    getTranslations('nav'),
  ])
  const students = waiting.students + waiting.consent
  const first: View = students === 0 && waiting.teachers > 0 ? 'teachers' : 'students'
  const view = VIEWS.find((v) => v === asked) ?? first
  const count = { teachers: waiting.teachers, students, coordinators: 0 }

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
        <Panel view={view} schoolId={viewer.schoolId} selfId={viewer.id} />
      </div>
    </div>
  )
}

async function Panel({ view, schoolId, selfId }: { view: View; schoolId: string; selfId: string }) {
  if (view === 'teachers') return <TeachersView teachers={await getTeachers(schoolId)} selfId={selfId} />
  if (view === 'coordinators') {
    const [grants, options] = await Promise.all([getGrants(schoolId), getGrantOptions(schoolId)])
    return <CoordinatorsView grants={grants} options={options} />
  }
  const [queues, all] = await Promise.all([getStudentQueues(schoolId), findStudents(schoolId, '', 0)])
  return <StudentsView {...queues} all={all} />
}
