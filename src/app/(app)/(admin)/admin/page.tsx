import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense, type ReactNode } from 'react'
import { HealthCard, HealthCardLoading } from '@/components/admin/health-card'
import { AppHeader } from '@/components/shell/app-header'
import { BentoCard, BentoGrid } from '@/components/shell/bento-grid'
import { NoAccess } from '@/components/shell/no-access-screen'
import { Art } from '@/components/ui/art'
import { ListRow } from '@/components/ui/list-row'
import { StatTile } from '@/components/ui/stat-tile'
import { brand } from '@/config/brand'
import { confirmUserEmail, setUserRole } from '@/features/admin/actions'
import { ActionButton } from '@/features/admin/components/action-button'
import { PromoteButton, TeacherItem } from '@/features/admin/components/teachers-view'
import { getAdminTeacherQueues, getSchoolCount, getUnconfirmedEmails } from '@/features/admin/queries'
import { AdminStats } from '@/features/stats/components/admin-stats'
import { STAT_GRID } from '@/features/stats/components/stat-grid'
import { getAdminStats, getUsersByRole } from '@/features/stats/queries'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'
import { cn } from '@/lib/cn'
import { formatNumber } from '@/lib/dates'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('overview')} · ${brand.name}` }
}

const ROLES = ['student', 'teacher', 'school_admin', 'committee', 'admin'] as const

/** /admin (docs/02 §6.6, §7.34): people, what waits here, the numbers of every school [ROLE3, CAP-A7, F5.3]. */
export default async function AdminPage() {
  const viewer = await requireOnboarded()
  if (!viewer.isAdmin) return <NoAccess viewer={viewer} reason="wrongRole" />
  const locale = (await getLocale()) as Locale
  const [users, schoolCount, schools, { pending, deputies }, unconfirmed, t, tNav, tSchool, tStats, tUi] =
    await Promise.all([
      getUsersByRole(),
      getSchoolCount(),
      getAdminStats(locale),
      getAdminTeacherQueues(),
      getUnconfirmedEmails(),
      getTranslations('admin'),
      getTranslations('nav'),
      getTranslations('teacher.school'),
      getTranslations('stats'),
      getTranslations('ui'),
    ])
  const queue = (rows: ReactNode[]) =>
    rows.length === 0 ? <p className="text-label text-muted">{tSchool('queueEmpty')}</p> : <ul>{rows}</ul>

  return (
    <div className="lg:min-h-dvh lg:bg-mist">
      <AppHeader variant="root" title={tNav('overview')} />
      <BentoGrid className="lg:pt-6">
        <BentoCard
          span={8}
          title={<span className="@max-[16rem]:hyphens-auto">{tStats('usersByRole')}</span>}
          className="@container md:col-span-2"
        >
          {/* one row as soon as there is room; no column narrower than its number or its longest word */}
          <div
            className={cn(STAT_GRID, '@min-[36rem]:grid-cols-[repeat(5,auto)] @min-[36rem]:*:min-w-auto')}
            data-testid="admin-users-by-role"
          >
            {ROLES.map((role) => (
              <StatTile key={role} value={formatNumber(users[role], locale)} label={t(`byRole.${role}`)} />
            ))}
          </div>
        </BentoCard>
        <BentoCard span={4} className="justify-center md:col-span-2">
          <div>
            <ListRow
              leading={<Art name="book" size={28} />}
              label={tNav('schools')}
              value={schoolCount}
              href="/admin/schools"
              data-testid="admin-to-schools"
            />
            <ListRow
              leading={<Art name="badge" size={28} />}
              label={tNav('partners')}
              href="/admin/partners"
              data-testid="admin-to-partners"
            />
            <ListRow
              leading={<Art name="key" size={28} />}
              label={tNav('invites')}
              href="/admin/invites"
              data-testid="admin-to-invites"
            />
            <ListRow
              leading={<Art name="megaphone" size={28} />}
              label={tNav('campaigns')}
              href="/admin/campaigns"
              data-testid="admin-to-campaigns"
            />
          </div>
        </BentoCard>
        {/* Asks Telegram, which may take a while */}
        <Suspense fallback={<HealthCardLoading />}>
          <HealthCard />
        </Suspense>
        <BentoCard
          span={6}
          title={`${t('queue.teachers')} · ${pending.length}`}
          className="md:col-span-2"
          data-testid="admin-teachers-pending"
        >
          {queue(pending.map((x) => <TeacherItem key={x.id} teacher={x} locked={x.id === viewer.id} />))}
        </BentoCard>
        <BentoCard
          span={6}
          title={`${t('queue.deputies')} · ${deputies.length}`}
          className="md:col-span-2"
          data-testid="admin-deputies"
        >
          {queue(
            deputies.map((x) => (
              <TeacherItem
                key={x.id}
                teacher={x}
                actions={
                  <>
                    <PromoteButton userId={x.id} />
                    <ActionButton
                      label={tSchool('reject')}
                      action={setUserRole.bind(null, { userId: x.id, role: 'teacher' })}
                      done={tUi('done')}
                      data-testid="admin-deputy-decline"
                    />
                  </>
                }
              />
            )),
          )}
        </BentoCard>
        <BentoCard
          span={12}
          title={`${t('queue.unconfirmed')} · ${unconfirmed.length}`}
          className="md:col-span-2"
          data-testid="admin-unconfirmed"
        >
          {queue(
            unconfirmed.map((u) => (
              <ListRow
                as="li"
                key={u.id}
                data-id={u.id}
                label={<span className="break-all">{u.email}</span>}
                sublabel={u.created}
                trailing="button"
                trailingContent={
                  <ActionButton
                    variant="soft"
                    label={t('confirmEmail')}
                    action={confirmUserEmail.bind(null, { userId: u.id })}
                    done={t('emailConfirmed')}
                    data-testid="admin-confirm-email"
                  />
                }
              />
            )),
          )}
          <p className="text-small text-muted">{t('queue.unconfirmedNote')}</p>
        </BentoCard>
        {schools.length > 0 && (
          <BentoCard span={12} title={tStats('title')} className="md:col-span-2" data-testid="admin-stats">
            <AdminStats schools={schools} />
          </BentoCard>
        )}
      </BentoGrid>
    </div>
  )
}
