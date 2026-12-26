import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { DetailLayout } from '@/components/shell/detail-layout'
import { HeroBlock } from '@/components/ui/hero-block'
import { ListRow } from '@/components/ui/list-row'
import { SectionHeader } from '@/components/ui/section-header'
import { TextLink } from '@/components/ui/text-link'
import { brand } from '@/config/brand'
import { ConfirmSchoolCard } from '@/features/onboarding/components/confirm-school'
import { BackButton, TeamHeader, TeamMenu } from '@/features/teams/components/team-header'
import { TeamMembers } from '@/features/teams/components/team-members'
import { TeamPanel } from '@/features/teams/components/team-panel'
import { TeamRoles } from '@/features/teams/components/team-roles'
import { getTeamPage } from '@/features/teams/queries'
import { teamIdSchema } from '@/features/teams/schemas'
import { teamState } from '@/features/teams/view'
import { RefreshOnReturn } from '@/features/volunteer/components/refresh-on-return'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

const ART = 'blocks'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('projects'))('team')} · ${brand.name}` }
}

/** `/teams/[id]` (docs/02 §7.12): who is in the team, who is missing, and the way in [F5.1, F5.2]. */
export default async function TeamScreen({ params }: PageProps<'/teams/[id]'>) {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  const [{ id }, locale, t] = await Promise.all([params, getLocale() as Promise<Locale>, getTranslations('teams')])
  // Anything else in the address would reach the database as an error instead of «not found»
  if (!teamIdSchema.safeParse({ teamId: id }).success) notFound()
  const team = await getTeamPage(viewer, id, locale)
  if (!team) notFound()

  // An owner still sees the team when the school does not confirm the account any more, but nothing could be done here
  const state = viewer.isStudentMember ? teamState(team) : null
  const leads = state === 'owner' || state === 'lead'
  const { hackathon } = team
  const overline = (tone: 'violet' | 'white') =>
    hackathon ? (
      <TextLink href={`/hackathons/${hackathon.id}`} tone={tone} className="max-w-full wrap-anywhere">
        {t('forHackathon', { title: hackathon.title })}
      </TextLink>
    ) : (
      <p className={tone === 'white' ? 'text-body' : 'text-small text-muted'}>{t('projectTeam')}</p>
    )
  // Nobody reports their own team
  const menu = (align: 'start' | 'end') =>
    team.me === 'none' ? <TeamMenu teamId={team.id} align={align} /> : undefined

  return (
    <div data-testid="team-page" data-id={team.id}>
      <DetailLayout
        art={ART}
        hero={
          <div className="md:px-5 md:pt-6">
            <HeroBlock
              art={ART}
              size="hero"
              header={<TeamHeader actions={menu('end')} />}
              className="md:mx-auto md:max-w-reading"
            />
          </div>
        }
        heroContent={
          <>
            <div className="-ml-2.5 flex gap-1">
              <BackButton />
              {menu('start')}
            </div>
            {overline('white')}
            <h1 className="text-title-xl wrap-anywhere">{team.name}</h1>
          </>
        }
        aside={
          <>
            {/* 16rem: only large text on a phone is that narrow; at its normal size words go to the next line whole */}
            <div className="@container flex flex-col gap-2 lg:hidden">
              {overline('violet')}
              <h1 className="text-title wrap-anywhere @max-[16rem]:hyphens-auto">{team.name}</h1>
            </div>
            <TeamPanel
              team={{
                id: team.id,
                members: team.members,
                max: team.max,
                roles: team.roles,
                acceptsApplications: team.acceptsApplications,
                frozen: team.frozen,
                application: team.application,
                applications: team.applications,
              }}
              state={state}
            />
            {state === null && <ConfirmSchoolCard declined={viewer.membershipDeclined} />}
          </>
        }
      >
        <TeamRoles
          team={{
            id: team.id,
            roles: team.roles,
            isRecruiting: team.isRecruiting,
            acceptsApplications: team.acceptsApplications,
          }}
          editable={leads && !team.frozen}
        />
        {team.about && (
          <section>
            <SectionHeader title={t('aboutProject')} className="mt-0" />
            <p className="text-body whitespace-pre-line wrap-anywhere">{team.about}</p>
          </section>
        )}
        <TeamMembers teamId={team.id} members={team.members} state={state} frozen={team.frozen} />
        {team.works.length > 0 && (
          <section data-testid="team-works">
            <SectionHeader title={t('works')} className="mt-0" />
            <ul>
              {team.works.map((work) => (
                <ListRow key={work.id} as="li" label={work.title} href={`/projects/${work.id}`} trailing="chevron" />
              ))}
            </ul>
          </section>
        )}
      </DetailLayout>
      <RefreshOnReturn />
    </div>
  )
}
