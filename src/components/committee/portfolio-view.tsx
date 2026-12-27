import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { ActionBar } from '@/components/shell/action-bar'
import { Avatar } from '@/components/ui/avatar'
import { EmptyState } from '@/components/ui/empty-state'
import { Glyph } from '@/components/ui/glyph'
import { RepsPattern } from '@/components/ui/reps-pattern'
import type { Portfolio, PortfolioCertificate } from '@/features/committee/types'
import { cn } from '@/lib/cn'
import type { FileUrlAction } from './portfolio-files'
import { PortfolioBack, PortfolioHeader } from './portfolio-header'
import { AboutSections, CertificateSection, VolunteerSection, WorkSections } from './portfolio-sections'
import { ShortlistToggle, type ShortlistAction } from './shortlist-toggle'
import { StudentCounts } from './student-counts'

/** Text at 200 % on a phone: the longest words fit no line */
const HYPHENS = '@container @max-[16rem]:*:hyphens-auto'

type PortfolioViewProps = {
  portfolio: Portfolio
  /** `getWorkFileUrl` itself */
  getFileUrl: FileUrlAction
} & (
  | {
      /** The whole page /committee/students/[id], below the shell: head, sections and the bar */
      mode: 'committee'
      saved: boolean
      /** `toggleShortlist` itself */
      star: ShortlistAction
      /** «Проверить грамоту»: one `VerifySheet` for each certificate */
      check: (certificate: PortfolioCertificate) => ReactNode
      /** «Скачать PDF»: one ink `Button block` */
      download: ReactNode
    }
  /** What a student sees of it in the sheet on /me */
  | { mode: 'preview' }
)

/**
 * What the school has confirmed about one student (docs/02 §7.22) [F1.3]: the same sections for the committee and for the
 * student. There is no mark in `Portfolio` and none can be passed (R6); no contacts, comments or drafts either [N6, N9].
 */
export function PortfolioView(props: PortfolioViewProps) {
  const { portfolio, getFileUrl } = props
  const t = useTranslations('committee')
  const { fullName, avatar, grade, school, bio, skills, interests, research, projects, certificates, hours } = portfolio
  const place = [grade, school].filter(Boolean).join(' · ')
  const works = research.length + projects.length > 0
  const proven = works || certificates.length > 0 || hours.total > 0
  const counts = {
    projects: projects.length,
    research: research.length,
    hours: hours.total,
    certificates: certificates.length,
  }

  const verified = (
    <p className="flex items-start gap-1.5 text-label">
      <Glyph
        name="check-circle"
        size={20}
        className={cn('shrink-0 text-violet', props.mode === 'committee' && 'lg:text-white')}
      />
      <span className="min-w-0">{t('allVerified')}</span>
    </p>
  )
  const note = <p className="mt-8 text-small text-muted lg:mt-0">{t('contactsNote')}</p>

  if (props.mode === 'preview') {
    return (
      <div className={HYPHENS} data-testid="committee-preview">
        <div className="flex items-center gap-3.5">
          <Avatar name={fullName} preset={avatar ?? undefined} size={56} decorative />
          <div className="flex min-w-0 flex-col gap-0.5 wrap-anywhere">
            <p className="text-heading" data-testid="portfolio-legal-name">
              {fullName}
            </p>
            <p className="text-label text-muted">{place}</p>
          </div>
        </div>
        {proven && (
          <div className="flex flex-col gap-4 pt-4">
            {verified}
            <StudentCounts counts={counts} />
          </div>
        )}
        <AboutSections portfolio={portfolio} card={false} />
        {proven ? (
          <>
            <WorkSections portfolio={portfolio} card={false} getFileUrl={getFileUrl} />
            <CertificateSection portfolio={portfolio} card={false} />
            <VolunteerSection portfolio={portfolio} card={false} />
            {note}
          </>
        ) : (
          <EmptyState
            size="section"
            art="search-speech"
            title={t('preview.empty')}
            body={t('preview.emptyBody')}
            className="mt-8"
          />
        )}
      </div>
    )
  }

  const about = Boolean(bio) || skills.length + interests.length > 0
  const column = 'lg:flex lg:flex-col lg:gap-6'
  return (
    // On a phone the bar stands last and sticks to the bottom; in the DOM it follows the name, as it does on wide screens
    <div className={cn(HYPHENS, 'lg:min-h-dvh lg:bg-mist lg:px-page-lg lg:py-12')} data-testid="portfolio">
      <div className="max-lg:flex max-lg:flex-col lg:mx-auto lg:grid lg:max-w-app lg:grid-cols-[minmax(0,1fr)_auto]">
        {/* The head of /me; on the right the violet card leaves room for the bar */}
        <section
          className="max-md:-order-2 lg:relative lg:isolate lg:col-span-2 lg:col-start-1 lg:row-start-1 lg:flex lg:min-h-68 lg:items-center lg:gap-8 lg:overflow-hidden lg:rounded-card lg:bg-violet lg:p-8 lg:pr-88 lg:text-white"
          data-testid="portfolio-hero"
        >
          <RepsPattern scale="lg" quiet="start" className="hidden lg:block" />
          <div
            data-surface="violet"
            className="relative isolate overflow-clip bg-violet pb-8 lg:static lg:overflow-visible lg:bg-transparent lg:pb-0"
          >
            <RepsPattern scale="md" className="lg:hidden" />
            <div className="contents lg:hidden">
              <PortfolioHeader />
            </div>
            <PortfolioBack className="hidden lg:absolute lg:top-3 lg:left-3 lg:inline-flex" />
            <div className="flex justify-center pt-4 md:pt-8 lg:pt-0">
              <Avatar
                name={fullName}
                preset={avatar ?? undefined}
                size={96}
                decorative
                className="ring-2 ring-white lg:hidden"
              />
              <Avatar
                name={fullName}
                preset={avatar ?? undefined}
                size={160}
                decorative
                className="hidden ring-2 ring-white lg:inline-flex"
              />
            </div>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2 px-page pt-6 wrap-anywhere max-lg:mx-auto max-lg:w-full max-lg:max-w-column max-[359px]:px-page-sm lg:p-0">
            <h1 className="text-title lg:text-title-l" data-testid="portfolio-legal-name">
              {fullName}
            </h1>
            <p className="text-body text-muted lg:text-white">{place}</p>
            {proven && verified}
            <StudentCounts counts={counts} hero className="pt-2" />
          </div>
        </section>

        <ActionBar
          layout="split"
          secondary={
            <ShortlistToggle
              variant="button"
              studentId={portfolio.id}
              name={fullName}
              saved={props.saved}
              action={props.star}
              data-testid="portfolio-shortlist"
            />
          }
          primary={props.download}
          className={cn(
            // On a phone the bar reaches down behind the tab bar
            'max-md:-mb-(--tabbar-h) max-md:pb-[calc(1rem+var(--tabbar-h))] max-[359px]:px-page-sm',
            'md:max-lg:mx-auto md:max-lg:w-full md:max-lg:max-w-column md:max-lg:px-page',
            // From 1200 px a white leaf on the violet card
            'lg:relative lg:z-(--z-sticky) lg:col-start-2 lg:row-start-1 lg:my-8 lg:mr-8 lg:w-72 lg:self-center lg:rounded-option lg:p-4 lg:*:grid-cols-1',
          )}
        />

        <div
          className={cn(
            'px-page pb-10 max-lg:mx-auto max-lg:w-full max-lg:max-w-column max-md:-order-1 max-[359px]:px-page-sm',
            'lg:col-span-2 lg:mt-6 lg:grid lg:items-start lg:gap-6 lg:p-0',
            works ? 'lg:grid-cols-3 lg:grid-rows-[auto_1fr]' : 'lg:grid-cols-2',
          )}
        >
          {about && (
            <div className={cn(column, works && 'lg:col-start-3 lg:row-start-1')}>
              <AboutSections portfolio={portfolio} card />
            </div>
          )}
          {works && (
            <div className={cn(column, 'lg:col-span-2 lg:col-start-1 lg:row-span-2 lg:row-start-1')}>
              <WorkSections portfolio={portfolio} card getFileUrl={getFileUrl} />
            </div>
          )}
          <div className={cn(column, works && 'lg:col-start-3')}>
            <CertificateSection portfolio={portfolio} card check={props.check} />
            <VolunteerSection portfolio={portfolio} card />
            {note}
          </div>
        </div>
      </div>
    </div>
  )
}
