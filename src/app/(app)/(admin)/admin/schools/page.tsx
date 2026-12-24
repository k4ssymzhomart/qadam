import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { z } from 'zod'
import { AppHeader } from '@/components/shell/app-header'
import { NoAccess } from '@/components/shell/no-access-screen'
import { DataTable } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { ListRow } from '@/components/ui/list-row'
import { SettingsSection } from '@/components/ui/settings-section'
import { Tag } from '@/components/ui/tag'
import { TextLink } from '@/components/ui/text-link'
import { brand } from '@/config/brand'
import { CoordinatorsView } from '@/features/admin/components/coordinators-view'
import { JoinCodeCard } from '@/features/admin/components/join-code-card'
import { SchoolButton } from '@/features/admin/components/school-dialog'
import { TeachersView } from '@/features/admin/components/teachers-view'
import { getGrantOptions, getGrants, getSchool, getSchools, getTeachers } from '@/features/admin/queries'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('schools')} · ${brand.name}` }
}

/** /admin/schools and, with `?school=<id>`, the page of one school (docs/02 §7.34, CAP-A1, CAP-A2) [ROLE3, ROLE5]. */
export default async function SchoolsPage({ searchParams }: PageProps<'/admin/schools'>) {
  const viewer = await requireOnboarded()
  if (!viewer.isAdmin) return <NoAccess viewer={viewer} reason="wrongRole" />
  const { school } = await searchParams
  if (school === undefined) return <SchoolList />
  const id = z.uuid().safeParse(school)
  if (!id.success) notFound()
  return <SchoolDetail id={id.data} selfId={viewer.id} />
}

async function SchoolList() {
  const [schools, t, tNav, tSchool] = await Promise.all([
    getSchools(),
    getTranslations('admin.schools'),
    getTranslations('nav'),
    getTranslations('teacher.school'),
  ])
  return (
    <div className="min-h-[calc(100dvh-var(--tabbar-h))] bg-mist md:min-h-dvh" data-testid="admin-schools">
      <div className="bg-white lg:bg-transparent">
        <AppHeader variant="root" title={tNav('schools')} />
      </div>
      <div className="flex flex-col items-start gap-6 px-page py-6 lg:max-w-app lg:px-page-lg">
        <SchoolButton />
        <DataTable
          caption={tNav('schools')}
          className="w-full"
          rows={schools}
          rowKey={(s) => s.id}
          rowTestId="admin-school-row"
          empty={<EmptyState size="section" art="gradcap" title={t('empty')} />}
          columns={[
            {
              key: 'name',
              header: t('name'),
              rowHeader: true,
              cell: (s) => <TextLink href={`/admin/schools?school=${s.id}`}>{s.name}</TextLink>,
            },
            { key: 'city', header: t('fields.city'), cell: (s) => s.city },
            { key: 'students', header: tSchool('students'), numeric: true, cell: (s) => s.students },
            { key: 'teachers', header: tSchool('teachers'), numeric: true, cell: (s) => s.teachers },
            { key: 'domains', header: t('fields.emailDomains'), cell: (s) => s.emailDomains.join(', ') },
            {
              key: 'state',
              header: t('state'),
              cell: (s) => <Tag tone={s.isActive ? 'skill' : 'quiet'} label={t(s.isActive ? 'active' : 'inactive')} />,
            },
          ]}
        />
      </div>
    </div>
  )
}

async function SchoolDetail({ id, selfId }: { id: string; selfId: string }) {
  const school = await getSchool(id)
  if (!school) notFound()
  const [teachers, grants, options, t] = await Promise.all([
    getTeachers(id),
    getGrants(id),
    getGrantOptions(id),
    getTranslations('admin.schools'),
  ])
  return (
    <div className="lg:min-h-dvh lg:bg-mist" data-testid="admin-school">
      <AppHeader variant="pushed" onMist title={school.name} back="/admin/schools" />
      <div className="px-page pb-10 lg:grid lg:max-w-app lg:grid-cols-[minmax(0,1fr)_22.5rem] lg:items-start lg:gap-6 lg:px-page-lg lg:pt-6">
        <div className="flex min-w-0 flex-col lg:gap-6">
          <TeachersView teachers={teachers} selfId={selfId} admin />
          <CoordinatorsView grants={grants} options={options} schoolId={id} />
        </div>
        <div className="mt-8 flex flex-col gap-6 lg:mt-0">
          <JoinCodeCard schoolId={id} />
          <SettingsSection card title={t('about')} className="mt-0">
            <ListRow variant="summary" label={t('fields.slug')} value={school.slug} />
            <ListRow variant="summary" label={t('fields.city')} value={school.city || '—'} />
            <ListRow variant="summary" label={t('fields.emailDomains')} value={school.emailDomains.join(', ') || '—'} />
            <ListRow variant="summary" label={t('state')} value={t(school.isActive ? 'active' : 'inactive')} />
            <div className="mt-4">
              <SchoolButton school={school} variant="soft" />
            </div>
          </SettingsSection>
        </div>
      </div>
    </div>
  )
}
