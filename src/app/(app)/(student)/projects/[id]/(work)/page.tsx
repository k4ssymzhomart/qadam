import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import { DetailLayout } from '@/components/shell/detail-layout'
import { Button } from '@/components/ui/button'
import { HeroBlock } from '@/components/ui/hero-block'
import { Notice } from '@/components/ui/notice'
import { SectionHeader } from '@/components/ui/section-header'
import { StatusTimeline } from '@/components/ui/status-timeline'
import type { StatusTone } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { TextLink } from '@/components/ui/text-link'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { brand } from '@/config/brand'
import { RefreshOnReturn } from '@/features/volunteer/components/refresh-on-return'
import { FeedbackCard } from '@/features/works/components/feedback-card'
import { WorkActions } from '@/features/works/components/work-actions'
import { WorkAttachments } from '@/features/works/components/work-attachments'
import { WorkAuthor } from '@/features/works/components/work-author'
import { BackButton, WorkHeader } from '@/features/works/components/work-header'
import { WorkMenu } from '@/features/works/components/work-menu'
import { WorkPrivacy } from '@/features/works/components/work-privacy'
import { CallTeam, WantedRole, WorkTeam } from '@/features/works/components/work-team'
import { checkDraft } from '@/features/works/draft-check'
import { getWorkForm } from '@/features/works/queries'
import type { OwnWork, WorkStatus, WorkTimelineKind } from '@/features/works/types'
import { readWork } from './read-work'

const ART = { project: 'rocket', research: 'search-speech' } as const
const TONE: Record<WorkTimelineKind, StatusTone> = {
  created: 'neutral',
  submitted: 'info',
  needs_revision: 'warning',
  reviewed: 'success',
  defended: 'success',
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('projects'))('page')} · ${brand.name}` }
}

/**
 * A project or a research work (docs/02 §7.11) as its reader may see it: the author and the team with everything around
 * it, a schoolmate without marks and words of the teacher [F3.1, F3.4, F4.1, N5, N6].
 */
export default async function WorkScreen({ params }: PageProps<'/projects/[id]'>) {
  const [{ viewer, locale, work }, t] = await Promise.all([
    params.then(({ id }) => readWork(id)),
    getTranslations('projects'),
  ])
  if (!work) notFound()

  const { id, type, title, subject, tags, own, status } = work
  // What the sheets of the author and the team start from
  const form = own && (await getWorkForm(viewer, { id }, locale))
  const art = ART[type]
  const typeLabel = type === 'project' ? t('type.project') : t('type.research')
  const onShowcase = status === 'reviewed' && work.visibility === 'public' && !own?.hidden && !work.held
  const shareHref = onShowcase ? `/explore/works/${id}` : `/projects/${id}`
  // What the team collects for a hackathon now belongs to all of them, whoever has opened it first
  const collecting = own?.team && own.hackathon?.open
  const menu = (align: 'start' | 'end') => (
    <WorkMenu
      viewerId={viewer.id}
      work={{ id, title, shareHref }}
      own={own && { canEdit: own.canEdit, canDelete: own.isAuthor && status === 'draft' && !collecting }}
      align={align}
    />
  )

  return (
    <div data-testid="work-page" data-id={id}>
      <DetailLayout
        art={art}
        hero={
          <div className="md:px-5 md:pt-6">
            <HeroBlock
              art={art}
              size="hero"
              header={<WorkHeader actions={menu('end')} />}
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
            <p className="flex flex-wrap gap-1.5">
              <Tag tone="onViolet" label={typeLabel} />
              {subject && <Tag tone="onViolet" label={subject} />}
            </p>
            <h1 className="text-title-xl wrap-anywhere">{title}</h1>
          </>
        }
        aside={
          <>
            {/* 16rem: only large text on a phone is that narrow; at its normal size words go to the next line whole */}
            <div className="@container flex flex-col gap-2 lg:hidden">
              <p className="flex flex-wrap gap-1.5">
                <Tag label={typeLabel} />
                {subject && <Tag tone="quiet" label={subject} />}
              </p>
              <h1 className="text-title wrap-anywhere @max-[16rem]:hyphens-auto">{title}</h1>
            </div>
            {own ? (
              <>
                {own.hackathon && (
                  <TextLink href={`/hackathons/${own.hackathon.id}`} className="max-w-full self-start wrap-anywhere">
                    {t('forHackathon', { title: own.hackathon.title })}
                  </TextLink>
                )}
                <WorkActions
                  work={{
                    id,
                    title,
                    shareHref,
                    status,
                    defended: work.defended,
                    round: own.round,
                    final: own.final,
                    hidden: own.hidden !== null,
                    hasCertificate: own.hasCertificate,
                    handInAt: own.hackathon?.open && own.team ? own.hackathon.id : null,
                  }}
                  draft={form && status === 'draft' ? checkDraft(form) : null}
                >
                  {own.hidden && <HiddenNotice id={id} hidden={own.hidden} canEdit={own.canEdit} status={status} />}
                  {own.feedback && <FeedbackCard feedback={own.feedback} />}
                </WorkActions>
                {form && (
                  <WorkPrivacy
                    work={{
                      id,
                      status,
                      visibility: work.visibility,
                      authorDisplay: work.authorDisplay,
                      author: work.author,
                    }}
                    signature={form.signature}
                    young={form.young}
                    hasTeam={own.team !== null}
                    hasFiles={work.files.length > 0}
                  />
                )}
              </>
            ) : (
              <>
                <WorkAuthor work={{ author: work.author, authorCard: work.authorCard, school: work.school }} />
                {(work.reviewedOn || work.defended) && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    {work.reviewedOn && (
                      <p className="flex min-w-0 items-center gap-2 text-body">
                        <VerifiedBadge by={{ school: work.school, date: work.reviewedOn }} />
                        <span className="min-w-0">{t('verifiedOn', { date: work.reviewedOn })}</span>
                      </p>
                    )}
                    {work.defended && <Tag label={t('defended')} data-testid="work-defended" />}
                  </div>
                )}
              </>
            )}
          </>
        }
      >
        {(work.files.length > 0 || work.links.length > 0) && (
          <section data-testid="work-attachments">
            <SectionHeader title={work.links.length > 0 ? t('files.list') : t('files.title')} className="mt-0" />
            <WorkAttachments work={{ id, title, files: work.files, links: work.links }} />
          </section>
        )}
        {(work.description || tags.length > 0) && (
          <section>
            <SectionHeader title={t('about')} className="mt-0" />
            {work.description && <p className="text-body whitespace-pre-line wrap-anywhere">{work.description}</p>}
            {tags.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2 first:mt-0">
                {tags.map((tag) => (
                  <li key={tag} className="max-w-full">
                    <Tag tone="quiet" label={tag} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {own?.team ? (
          <section>
            <SectionHeader title={t('team')} className="mt-0" />
            <WorkTeam team={own.team} />
          </section>
        ) : (
          own?.canEdit &&
          viewer.isStudentMember && (
            <section>
              <SectionHeader title={t('team')} className="mt-0" />
              <CallTeam workId={id} anonymous={work.authorDisplay === 'anonymous'} />
            </section>
          )
        )}
        {work.wanted && (
          <section>
            <SectionHeader title={t('team')} className="mt-0" />
            <WantedRole wanted={work.wanted} />
          </section>
        )}
        {own && (
          <section>
            <SectionHeader title={t('history')} className="mt-0" />
            <StatusTimeline
              items={own.timeline.map(({ kind, date }, i) => ({
                key: `${own.timeline.length - i}-${kind}`,
                title: t(`timeline.${kind}`),
                date,
                tone: TONE[kind],
              }))}
              data-testid="work-timeline"
            />
          </section>
        )}
      </DetailLayout>
      <RefreshOnReturn />
    </div>
  )
}

type HiddenNoticeProps = {
  id: string
  hidden: NonNullable<OwnWork['hidden']>
  canEdit: boolean
  status: WorkStatus
}

/**
 * Why nobody sees the work: it was reported, and the school has not decided yet (§6.2.15); or the school has hidden it
 * and says why (P4-S4). A checked one can only be changed after a teacher has returned it.
 */
function HiddenNotice({ id, hidden, canEdit, status }: HiddenNoticeProps) {
  const t = useTranslations('projects')
  if (hidden === 'reports') {
    return (
      <Notice tone="warning" data-testid="work-hidden">
        {t('hidden.reports')}
      </Notice>
    )
  }
  // The sentence brings its own full stop
  const reason = hidden.reason?.replace(/[\s.]+$/, '')
  return (
    <Notice
      tone="warning"
      title={t('hiddenTitle')}
      action={
        canEdit && (
          <Button variant="white" size="sm" href={`/projects/${id}/edit`} data-testid="work-hidden-fix">
            {t('hiddenFix')}
          </Button>
        )
      }
      data-testid="work-hidden"
    >
      <p>{reason ? t('hiddenBody', { reason }) : t('hiddenBodyNoReason')}</p>
      {status === 'reviewed' && <p className="mt-1.5">{t('lockedReviewed')}</p>}
    </Notice>
  )
}
