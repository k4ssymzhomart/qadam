import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { NoAccess } from '@/components/shell/no-access-screen'
import { DataTable } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { Tag } from '@/components/ui/tag'
import { brand } from '@/config/brand'
import { revokeCommitteeInvite, revokeCommitteeMember } from '@/features/admin/actions'
import { ActionButton } from '@/features/admin/components/action-button'
import { InviteButton } from '@/features/admin/components/invite-dialog'
import { getInvites } from '@/features/admin/queries'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('invites')} · ${brand.name}` }
}

/** /admin/invites (docs/02 §7.34, CAP-A4): codes for admissions committees and the people who used them [ROLE4]. */
export default async function InvitesPage() {
  const viewer = await requireOnboarded()
  if (!viewer.isAdmin) return <NoAccess viewer={viewer} reason="wrongRole" />
  const [{ invites, members }, t, tAdmin, tNav, tUi] = await Promise.all([
    getInvites(),
    getTranslations('admin.invites'),
    getTranslations('admin'),
    getTranslations('nav'),
    getTranslations('ui'),
  ])
  return (
    <div className="min-h-[calc(100dvh-var(--tabbar-h))] bg-mist md:min-h-dvh" data-testid="admin-invites">
      <div className="bg-white lg:bg-transparent">
        <AppHeader variant="root" title={tNav('invites')} />
      </div>
      <div className="flex flex-col items-start gap-6 px-page py-6 lg:max-w-app lg:px-page-lg">
        <InviteButton />
        <section className="flex w-full flex-col gap-6">
          <h2 className="text-heading">{t('codes')}</h2>
          <DataTable
            caption={t('codes')}
            className="w-full"
            rows={invites}
            rowKey={(i) => i.id}
            rowTestId="admin-invite-row"
            empty={<EmptyState size="section" art="envelope" title={t('empty')} />}
            columns={[
              { key: 'institution', header: t('fields.institution'), rowHeader: true, cell: (i) => i.institution },
              {
                key: 'code',
                header: t('code'),
                // Only the last four characters are stored readable; the code itself is a hash
                cell: (i) => <span className="tracking-code whitespace-nowrap">…{i.hint}</span>,
              },
              { key: 'uses', header: t('uses'), cell: (i) => t('usesLeft', { left: i.left, max: i.max }) },
              { key: 'expires', header: t('expires'), cell: (i) => i.expires },
              {
                key: 'state',
                header: t('state'),
                cell: (i) => <Tag tone={i.status === 'active' ? 'skill' : 'quiet'} label={t(`status.${i.status}`)} />,
              },
              {
                key: 'actions',
                header: tAdmin('actions'),
                actions: true,
                cell: (i) =>
                  i.status === 'active' && (
                    <ActionButton
                      label={t('revoke')}
                      action={revokeCommitteeInvite.bind(null, { inviteId: i.id })}
                      done={tUi('done')}
                      confirm={{
                        art: 'envelope',
                        title: t('revokeTitle'),
                        body: t('revokeBody', { institution: i.institution, hint: i.hint }),
                      }}
                      data-testid="admin-invite-revoke"
                    />
                  ),
              },
            ]}
          />
        </section>
        <section className="flex w-full flex-col gap-6">
          <h2 className="text-heading">{t('members')}</h2>
          <DataTable
            caption={t('members')}
            className="w-full"
            rows={members}
            rowKey={(m) => m.id}
            rowTestId="admin-member-row"
            empty={<EmptyState size="section" art="search-speech" title={t('membersEmpty')} />}
            columns={[
              { key: 'name', header: t('memberName'), rowHeader: true, cell: (m) => m.name },
              { key: 'institution', header: t('fields.institution'), cell: (m) => m.institution },
              { key: 'joined', header: t('joined'), cell: (m) => m.joined },
              {
                key: 'actions',
                header: tAdmin('actions'),
                actions: true,
                cell: (m) =>
                  m.revoked ? (
                    <Tag tone="quiet" label={t('status.revoked')} />
                  ) : (
                    <ActionButton
                      label={t('revokeAccess')}
                      action={revokeCommitteeMember.bind(null, { userId: m.id })}
                      done={tUi('done')}
                      confirm={{
                        art: 'search-speech',
                        title: t('revokeAccessTitle'),
                        body: t('revokeAccessBody', { name: m.name, institution: m.institution }),
                      }}
                      data-testid="admin-member-revoke"
                    />
                  ),
              },
            ]}
          />
        </section>
      </div>
    </div>
  )
}
