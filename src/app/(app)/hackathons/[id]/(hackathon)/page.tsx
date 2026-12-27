import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { ResultsPanel } from '@/components/hackathons/results-panel'
import { DetailLayout } from '@/components/shell/detail-layout'
import { HeroBlock } from '@/components/ui/hero-block'
import { PartnerSeals } from '@/components/ui/partner-seals'
import { SectionHeader } from '@/components/ui/section-header'
import { StatusPill } from '@/components/ui/status-pill'
import { StatusTimeline } from '@/components/ui/status-timeline'
import { brand } from '@/config/brand'
import { Disclosure } from '@/features/hackathons/components/disclosure'
import { HackathonActions } from '@/features/hackathons/components/hackathon-actions'
import { BackButton, HackathonHeader, HackathonMenu } from '@/features/hackathons/components/hackathon-header'
import { HackathonTeam } from '@/features/hackathons/components/hackathon-team'
import { OrganiserActions } from '@/features/hackathons/components/organiser-actions'
import { OrganiserPanel } from '@/features/hackathons/components/organiser-panel'
import { leftOutOf } from '@/features/hackathons/places'
import { hackathonsList } from '@/features/hackathons/view'
import { ConfirmSchoolCard } from '@/features/onboarding/components/confirm-school'
import { RefreshOnReturn } from '@/features/volunteer/components/refresh-on-return'
import { readHackathon } from './read-hackathon'

const ART = 'trophy'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('hackathons'))('page')} · ${brand.name}` }
}

/**
 * `/hackathons/[id]` (docs/02 §7.13): the announcement for everybody, the way in for students of the school, and the
 * organiser's panel for its verified staff and the admin [F5.3, F5.4].
 */
export default async function HackathonScreen({ params }: PageProps<'/hackathons/[id]'>) {
  const { id } = await params
  const [{ viewer, hackathon }, t] = await Promise.all([readHackathon(id), getTranslations('hackathons')])
  if (!hackathon) notFound()

  const { title, teamSize, shownStatus, state, myTeam, organiser, partners, stages, maxTeams } = hackathon
  const { min, max } = teamSize
  const list = hackathonsList(viewer)
  const isStudent = viewer.role === 'student'
  const overline = t('overline', { dates: hackathon.dates })
  const menu = (align: 'start' | 'end') => <HackathonMenu id={id} title={title} reportable={isStudent} align={align} />
  // «Участвуют только команды школы-организатора» is an answer to a student, and nobody else asks
  const readsOnly = isStudent && state === 'readOnly'
  // Only while the confirmation would still open something here: after that the state is another one.
  const unconfirmed = readsOnly && !viewer.isStudentMember && hackathon.ownSchool
  const small = organiser?.teams.filter((team) => team.belowMin) ?? []
  const STAGE = {
    registration: t('stage.registration'),
    start: t('stage.start'),
    deadline: t('stage.deadline'),
    results: t('stage.results'),
  }

  return (
    <div data-testid="hackathon-detail" data-id={id} data-state={state}>
      <DetailLayout
        art={ART}
        hero={
          <div className="md:px-5 md:pt-6">
            <HeroBlock
              art={ART}
              size="hero"
              header={<HackathonHeader list={list} actions={menu('end')} />}
              className="md:mx-auto md:max-w-reading"
            />
          </div>
        }
        heroContent={
          <>
            <div className="-ml-2.5 flex gap-1">
              <BackButton list={list} />
              {menu('start')}
            </div>
            <p className="text-body">{overline}</p>
            <h1 className="text-title-xl wrap-anywhere">{title}</h1>
          </>
        }
        aside={
          <>
            {/* 16rem: only large text on a phone is that narrow; at its normal size words go to the next line whole */}
            <div className="@container flex flex-col gap-2 lg:hidden">
              <p className="text-small text-muted">{overline}</p>
              <h1 className="text-title wrap-anywhere @max-[16rem]:hyphens-auto">{title}</h1>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              {/* Always there, so that a screen reader says what changes in it */}
              <div role="status">
                <StatusPill
                  kind="hackathon_status"
                  status={shownStatus}
                  size="md"
                  label={t(`status.${shownStatus}`)}
                  data-testid="hackathon-status"
                />
              </div>
              <p className="text-body text-muted">
                {min === max ? t('teamSizeExact', { n: min }) : t('teamSize', { min, max })}
              </p>
            </div>
            {readsOnly && (
              <p className="text-body" data-testid="hackathon-read-only">
                {t(unconfirmed ? 'unconfirmed' : 'readOnly')}
              </p>
            )}
            {unconfirmed && <ConfirmSchoolCard declined={viewer.membershipDeclined} />}
            {state !== 'readOnly' && (
              <HackathonActions
                hackathon={{
                  id,
                  title,
                  state,
                  teamSize,
                  ledTeams: hackathon.ledTeams,
                  registrationFrom: hackathon.registrationFrom,
                  registrationUntil: hackathon.registrationUntil,
                  submitUntil: hackathon.submitUntil,
                  timeLeft: hackathon.timeLeft,
                  results: hackathon.results,
                }}
                team={
                  myTeam && {
                    id: myTeam.id,
                    name: myTeam.name,
                    isLead: myTeam.isLead,
                    submittedAt: myTeam.submittedAt,
                  }
                }
                full={shownStatus === 'registration_open' && maxTeams !== null && hackathon.teams >= maxTeams}
              />
            )}
            {myTeam && <HackathonTeam team={myTeam} />}
            {organiser && (
              <OrganiserActions
                hackathonId={id}
                next={organiser.next}
                opensAt={hackathon.registrationFrom}
                teams={organiser.teams.length}
                small={small.map(({ name, size }) => ({ name, size }))}
                minTeamSize={min}
                editable={viewer.isStaff}
              />
            )}
          </>
        }
      >
        {organiser && (
          <OrganiserPanel view={organiser} status={hackathon.status} minTeamSize={min}>
            {(hackathon.status === 'judging' || hackathon.status === 'finished') && (
              <ResultsPanel
                hackathonId={id}
                finished={hackathon.status === 'finished'}
                teams={organiser.teams.map((team) => ({
                  id: team.id,
                  name: team.name,
                  submitted: team.submittedAt !== null,
                }))}
                leftOut={leftOutOf(organiser.teams)}
                results={hackathon.results}
              />
            )}
          </OrganiserPanel>
        )}
        {hackathon.summary && <p className="text-body wrap-anywhere">{hackathon.summary}</p>}
        <section>
          <SectionHeader title={t('stages')} className="mt-0" />
          <StatusTimeline
            items={stages.map(({ key, date, state: stage }) => ({
              key,
              title: STAGE[key],
              // The start is a moment, the other two go on until then
              date: date && key !== 'start' ? t('until', { date }) : date,
              state: stage,
            }))}
            data-testid="hackathon-stages"
          />
        </section>
        {partners.length > 0 && (
          <section>
            <SectionHeader title={t('partners')} className="mt-0" />
            <PartnerSeals partners={partners} size={48} data-testid="hackathon-partners" />
          </section>
        )}
        {hackathon.description && (
          <Disclosure summary={<h2 className="text-heading">{t('rules')}</h2>} data-testid="hackathon-rules">
            <p className="text-body whitespace-pre-line wrap-anywhere">{hackathon.description}</p>
          </Disclosure>
        )}
      </DetailLayout>
      <RefreshOnReturn />
    </div>
  )
}
