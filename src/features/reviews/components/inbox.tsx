import { useLocale, useTranslations } from 'next-intl'
import { AwardRow } from '@/components/certificates/award-sheet'
import { AppHeader } from '@/components/shell/app-header'
import { BentoCard } from '@/components/shell/bento-grid'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ListRow } from '@/components/ui/list-row'
import { Ring } from '@/components/ui/ring'
import { SectionHeader } from '@/components/ui/section-header'
import { SettingsSection } from '@/components/ui/settings-section'
import { StatTile } from '@/components/ui/stat-tile'
import { Tag } from '@/components/ui/tag'
import type { ArtName } from '@/config/art'
import type { StaffCertificate } from '@/features/certificates/staff-types'
import { STAT_GRID } from '@/features/stats/components/stat-grid'
import type { Locale } from '@/i18n/locales'
import { cn } from '@/lib/cn'
import { formatNumber } from '@/lib/dates'
import { bentoPlaces, type BentoKey } from '../inbox-bento'
import type { InboxRow, InboxSection, InboxSectionKey, TeacherInbox } from '../types'
import { InboxStudents, StudentsSheet } from './inbox-students'

// docs/02 §4.6, 40 px on white
const ART = {
  reviews: 'document',
  confirm: 'clipboard',
  proposals: 'megaphone',
  today: 'alarm',
  teachers: 'nametag',
  reports: 'shield',
} satisfies Partial<Record<InboxSectionKey, ArtName>>
const HUB = '/teacher/school'
/** One row that is a card of its own from 1200 px */
const ROW_CARD = 'mt-8 lg:mt-0 lg:rounded-card lg:bg-white lg:px-6 lg:py-2'

type InboxProps = {
  inbox: TeacherInbox
  /** Students who ask the school to record a parent's consent: a school_admin's matter (P2) */
  consent: number
  isSchoolAdmin: boolean
  /** «Выданные вами награды» (P7-S5) */
  awards?: StaffCertificate[]
}

/**
 * /teacher for the confirmed staff (docs/02 §7.17, §6.6): what waits, the oldest first, and one thing to begin with. Stacked
 * sections on phones and tablets; from 1200 px the same sections are the cards of a bento.
 */
export function Inbox({ inbox, consent, isSchoolAdmin, awards = [] }: InboxProps) {
  const t = useTranslations('teacher')
  const { sections, primary, students, stats, firstRun } = inbox
  const nothing = sections.length === 0 && consent === 0
  const keys = sections.map(({ key }) => key)
  const cards: (BentoKey | false)[] = [
    ...keys,
    keys.includes('reviews') && 'queue',
    consent > 0 && 'consent',
    'award',
    firstRun && 'firstRun',
    stats !== null && 'stats',
  ]
  const places = bentoPlaces(cards.filter((key) => key !== false))
  const begin = {
    href: primary.href,
    children: {
      review: t('review.start'),
      confirm: t('inbox.ctaConfirm'),
      create: t('inbox.ctaCreate'),
    }[primary.kind],
    'data-testid': 'inbox-primary',
  }

  return (
    <StudentsSheet students={students} count={sections.find(({ key }) => key === 'students')?.count ?? 0}>
      <div
        className="flex min-h-[calc(100dvh-var(--tabbar-h))] flex-col md:min-h-dvh lg:bg-mist"
        data-testid="teacher-inbox"
      >
        <AppHeader variant="root" title={t('inbox.title')} hideTitle />
        <div className="flex flex-1 flex-col px-page pb-10 max-[359px]:px-page-sm lg:px-page-lg lg:pb-12">
          <div className="mx-auto flex w-full max-w-app flex-1 flex-col">
            <div className="@container flex flex-col gap-4 pt-2 md:flex-row md:items-center md:justify-between md:pt-8 lg:pt-10">
              <h1 className="min-w-0 text-title @max-[16rem]:hyphens-auto lg:text-title-xl">{t('inbox.title')}</h1>
              {!nothing && <Button {...begin} className="max-md:w-full" />}
            </div>
            {nothing && (
              <EmptyState
                art="party"
                title={t('inboxEmpty')}
                body={t('inboxEmptyBody')}
                action={begin}
                className="flex-1"
                data-testid="inbox-empty"
              />
            )}
            {/* «Все» is 44 px tall: without its margins it would push the titles in a row of cards to different heights */}
            <div className="lg:mt-6 lg:grid lg:grid-cols-12 lg:gap-6 [&_h2+*]:-my-2">
              {sections.map((section) => (
                <Section key={section.key} section={section} places={places} />
              ))}
              {consent > 0 && <ConsentRow count={consent} className={places.consent} />}
              <div className={cn(ROW_CARD, places.award)}>
                <AwardRow awards={awards} />
              </div>
              {firstRun && <FirstRun className={places.firstRun} />}
              {stats && <Numbers stats={stats} isSchoolAdmin={isSchoolAdmin} className={places.stats} />}
            </div>
          </div>
        </div>
      </div>
    </StudentsSheet>
  )
}

type SectionProps = { section: InboxSection; places: ReturnType<typeof bentoPlaces> }

function Section({ section, places }: SectionProps) {
  const t = useTranslations('teacher.inbox')
  const className = places[section.key]
  switch (section.key) {
    case 'reviews':
      return <Reviews section={section} places={places} />
    case 'students':
      return <InboxStudents section={section} className={className} />
    case 'today':
      return (
        <Group section={section} title={t('today')} className={className}>
          {section.rows.map((row) => (
            <TodayRow key={row.id} {...row} />
          ))}
        </Group>
      )
    default: {
      const { key, rows } = section
      const titles = {
        confirm: t('confirm'),
        proposals: t('proposals'),
        teachers: t('newTeachers'),
        reports: t('reports'),
      }
      return (
        <Group section={section} title={titles[key]} className={className}>
          {rows.map((row) => (
            <Row key={row.id} art={ART[key]} {...row} />
          ))}
        </Group>
      )
    }
  }
}

const action = ({ allHref }: InboxSection) => (allHref ? { href: allHref } : undefined)

/** «Дольше всех ждёт: 4 дня», close under the title */
function Longest({ children, className }: { children: string | null; className?: string }) {
  return children && <p className={cn('-mt-2 mb-1 text-small text-muted', className)}>{children}</p>
}

type GroupProps = { section: InboxSection; title: string; className?: string; children: React.ReactNode }
function Group({ section, title, className, children }: GroupProps) {
  return (
    <SettingsSection
      card
      title={`${title} · ${section.count}`}
      action={action(section)}
      className={className}
      data-testid={`inbox-section-${section.key}`}
    >
      <Longest>{section.longest}</Longest>
      <ul>{children}</ul>
    </SettingsSection>
  )
}

function Row({ id, title, meta, href, round, art }: InboxRow & { art: ArtName }) {
  const t = useTranslations('projects')
  return (
    <ListRow
      as="li"
      data-id={id}
      data-testid="inbox-row"
      href={href!}
      leading={<Art name={art} size={40} />}
      label={title}
      sublabel={
        round ? (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0">{meta}</span>
            <Tag label={t('round', { n: round })} />
          </span>
        ) : (
          meta
        )
      }
    />
  )
}

/** From 1200 px the works are two cards: how many wait, in violet, and the oldest of them. */
function Reviews({ section, places }: SectionProps) {
  const t = useTranslations('teacher.inbox')
  const { count, longest, rows, allHref } = section
  return (
    <section className="mt-8 lg:contents" data-testid="inbox-section-reviews">
      <BentoCard span={8} hero title={t('reviews')} className={cn('max-lg:hidden', places.queue)}>
        <div className="flex max-w-3/5 flex-1 flex-col items-start">
          <p className="text-title-xl tabular-nums">{t('worksCount', { n: count })}</p>
          {longest && <p className="mt-1 text-label">{longest}</p>}
          <Button variant="white" size="md" href={allHref!} className="mt-6">
            {t('openQueue')}
          </Button>
        </div>
        <Art name="clipboard" size={124} priority className="absolute right-8 bottom-8" />
      </BentoCard>
      <div className={cn('lg:rounded-card lg:bg-white lg:p-6', places.reviews)}>
        <SectionHeader title={`${t('reviews')} · ${count}`} action={action(section)} className="mt-0 lg:hidden" />
        <SectionHeader title={t('newWorks')} action={action(section)} className="mt-0 max-lg:hidden" />
        <Longest className="lg:hidden">{longest}</Longest>
        <ul>
          {rows.map((row) => (
            <Row key={row.id} art={ART.reviews} {...row} />
          ))}
        </ul>
      </div>
    </section>
  )
}

/** «Отметить» opens the list of the action, where the marks are made. */
function TodayRow({ id, title, meta, href, places }: InboxRow) {
  const t = useTranslations('teacher.inbox')
  const tFeed = useTranslations('volunteer.feed')
  return (
    <ListRow
      as="li"
      data-id={id}
      data-testid="inbox-row"
      leading={
        <>
          <Art name={ART.today} size={40} className={cn(places && 'lg:hidden')} />
          {places && (
            <Ring value={places.taken} max={places.capacity} label={tFeed('spots')} className="max-lg:hidden" />
          )}
        </>
      }
      label={title}
      sublabel={meta}
      trailing="button"
      trailingContent={
        <Button variant="soft" size="sm" href={href!} aria-label={t('markNamed', { title })}>
          {t('mark')}
        </Button>
      }
    />
  )
}

/** «Просят отметить согласие»: the consent itself is recorded in the hub (P2-S19) [N9]. */
function ConsentRow({ count, className }: { count: number; className?: string }) {
  const t = useTranslations('teacher.school')
  return (
    <div className={cn(ROW_CARD, className)}>
      <ListRow
        href={`${HUB}?view=students`}
        leading={<Art name="scales" size={40} />}
        label={`${t('askingConsent')} · ${count}`}
        data-testid="inbox-consent"
      />
    </div>
  )
}

/** Where to start, for a teacher who has not organised anything yet (docs/01 §5.3) */
function FirstRun({ className }: { className?: string }) {
  const t = useTranslations('teacher')
  return (
    <Card
      tone="lilac"
      padding={24}
      interactive
      titleAs="h2"
      title={t('firstRunTitle')}
      href="/teacher/initiatives/new"
      className={cn('mt-8 lg:mt-0', className)}
      data-testid="teacher-first-run"
    >
      <Art name="megaphone" size={64} className="order-first" />
      <p className="text-label text-muted">{t('firstRunBody')}</p>
    </Card>
  )
}

type NumbersProps = { stats: NonNullable<TeacherInbox['stats']>; isSchoolAdmin: boolean; className?: string }

/** What the school has done so far [F5.3]; the page behind the numbers is the school_admin's. */
function Numbers({ stats, isSchoolAdmin, className }: NumbersProps) {
  const t = useTranslations('stats')
  const locale = useLocale() as Locale
  return (
    <section
      className={cn('@container mt-8 rounded-card bg-mist p-6 lg:mt-0 lg:bg-white', className)}
      data-testid="inbox-stats"
    >
      <SectionHeader
        title={t('title')}
        action={isSchoolAdmin ? { href: `${HUB}?view=stats` } : undefined}
        className="mt-0 @max-[16rem]:hyphens-auto"
      />
      <div className={cn(STAT_GRID, 'gap-x-4 gap-y-5')}>
        <StatTile value={formatNumber(stats.participants, locale)} label={t('participants')} />
        <StatTile value={formatNumber(stats.works, locale)} label={t('works')} />
        <StatTile value={formatNumber(stats.hours, locale)} label={t('volunteerHours')} />
        <Art name="chart-card" size={64} className="self-end justify-self-end" />
      </div>
    </section>
  )
}
