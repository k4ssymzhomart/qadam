import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { CERTIFICATE_ART } from '@/components/certificates/certificate-card'
import { Art } from '@/components/ui/art'
import { ListRow } from '@/components/ui/list-row'
import { SettingsSection } from '@/components/ui/settings-section'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { LinkRow } from '@/components/works/link-row'
import type { Portfolio, PortfolioCertificate, PortfolioWork } from '@/features/committee/types'
import { hoursText } from '@/lib/hours'
import { PortfolioFiles, type FileUrlAction } from './portfolio-files'

/** `card`: a white card from 1200 px, on the mist page of the committee; the sheet of the student stays flat. */
type SectionProps = { portfolio: Portfolio; card: boolean }

/** Bio, skills and interests: what the student says; everything after it is confirmed. */
export function AboutSections({ portfolio: { bio, skills, interests }, card }: SectionProps) {
  const t = useTranslations('committee.sections')
  const tProfile = useTranslations('profile')
  const tags = (labels: string[], tone: 'skill' | 'quiet'): ReactNode => (
    <div className="flex flex-wrap gap-1.5">
      {labels.map((label) => (
        <Tag key={label} tone={tone} label={label} />
      ))}
    </div>
  )
  return (
    <>
      {bio && (
        <SettingsSection card={card} title={t('about')}>
          <p className="whitespace-pre-line wrap-anywhere">{bio}</p>
        </SettingsSection>
      )}
      {skills.length > 0 && (
        <SettingsSection card={card} title={tProfile('skills')}>
          {tags(skills, 'skill')}
        </SettingsSection>
      )}
      {interests.length > 0 && (
        <SettingsSection card={card} title={t('interests')}>
          {tags(interests, 'quiet')}
        </SettingsSection>
      )}
    </>
  )
}

export function WorkSections({
  portfolio: { research, projects, school },
  card,
  getFileUrl,
}: SectionProps & { getFileUrl: FileUrlAction }) {
  const t = useTranslations('committee.sections')
  const list = (title: string, works: PortfolioWork[]) =>
    works.length > 0 && (
      <SettingsSection card={card} title={title}>
        <ul className="flex flex-col">
          {works.map((work) => (
            <Work key={work.id} work={work} school={school} getFileUrl={getFileUrl} />
          ))}
        </ul>
      </SettingsSection>
    )
  return (
    <>
      {list(t('research'), research)}
      {list(t('projects'), projects)}
    </>
  )
}

/** A reviewed work: who has read it and when, and whether it was defended. How it was marked has no place here (R6). */
function Work({ work, school, getFileUrl }: { work: PortfolioWork; school: string; getFileUrl: FileUrlAction }) {
  const t = useTranslations('committee')
  const tProjects = useTranslations('projects')
  const tUi = useTranslations('ui')
  const { id, title, summary, subject, reviewer, reviewedOn: date, defendedOn, team, files, links } = work
  const verified = !date
    ? tUi('verified')
    : reviewer
      ? t('verifiedBy', { name: reviewer, school, date })
      : t('verifiedByNoName', { school, date })
  return (
    <li
      data-testid="portfolio-work"
      data-id={id}
      className="flex flex-col gap-2.5 border-b border-line py-5 first:pt-1 last:border-b-0 last:pb-0"
    >
      <h3 className="text-body-strong wrap-anywhere">{title}</h3>
      {(subject || team || defendedOn) && (
        <div className="flex flex-wrap gap-1.5">
          {subject && <Tag label={subject} />}
          {team && <Tag tone="quiet" label={t('teamWork')} />}
          {defendedOn && <Tag glyph="check" label={tProjects('defendedOn', { date: defendedOn })} />}
        </div>
      )}
      <p className="flex items-start gap-1.5 text-small text-muted">
        <VerifiedBadge size={16} aria-hidden="true" className="shrink-0" />
        <span className="min-w-0 wrap-anywhere">{verified}</span>
      </p>
      {summary && <p className="max-w-reading whitespace-pre-line wrap-anywhere">{summary}</p>}
      {files && files.length > 0 && <PortfolioFiles workId={id} title={title} files={files} getFileUrl={getFileUrl} />}
      {links === 'school' && <p className="text-small text-muted">{t('linksForSchool')}</p>}
      {links !== 'school' && links.length > 0 && (
        <ul className="flex flex-col gap-2">
          {links.map((link) => (
            <LinkRow key={link.url} link={link} testId="portfolio-link" />
          ))}
        </ul>
      )}
    </li>
  )
}

/** Valid certificates only. `check`: what a committee can do with each of them (P7-S2); the student sees the row alone. */
export function CertificateSection({
  portfolio: { certificates },
  card,
  check,
}: SectionProps & { check?: (certificate: PortfolioCertificate) => ReactNode }) {
  const t = useTranslations('certificates')
  const tSections = useTranslations('committee.sections')
  if (certificates.length === 0) return null
  return (
    <SettingsSection card={card} title={tSections('certificates')}>
      <ul>
        {certificates.map((certificate) => (
          <ListRow
            key={certificate.code}
            as="li"
            data-testid="portfolio-certificate"
            leading={<Art name={CERTIFICATE_ART[certificate.kind]} size={28} />}
            label={certificate.title}
            sublabel={
              <>
                {t(`kind.${certificate.kind}`)} · {certificate.issuedOn}
                <span className="block tracking-code tabular-nums">{certificate.code}</span>
                {/* Below the words and not beside them: the column is narrow and a title has up to 120 letters */}
                <span className="mt-1.5 mb-0.5 block">
                  <StatusPill kind="certificate_status" status="issued" label={t('status.issued')} />
                </span>
              </>
            }
            trailing={check && 'button'}
            trailingContent={check?.(certificate)}
          />
        ))}
      </ul>
    </SettingsSection>
  )
}

export function VolunteerSection({ portfolio: { hours }, card }: SectionProps) {
  const t = useTranslations('committee')
  const tHours = useTranslations('home.hours')
  const tCertificates = useTranslations('certificates')
  const locale = useLocale()
  const all = { hours: hoursText(hours.total, locale), n: hours.actions }
  return (
    <SettingsSection card={card} title={t('sections.volunteering')}>
      <p className="text-label text-muted" data-testid="portfolio-hours">
        {hours.total === 0
          ? t('noHours')
          : hours.since
            ? t('volunteerSummary', { ...all, month: hours.since })
            : t('volunteerSummaryShort', all)}
      </p>
      {hours.rows.length > 0 && (
        <ul className="pt-1">
          {hours.rows.map((row, i) => (
            <ListRow
              key={i}
              as="li"
              data-testid="portfolio-hours-row"
              leading={<Art name="stopwatch" size={28} />}
              label={row.title ?? tHours('untitled')}
              sublabel={row.date ?? undefined}
              value={tCertificates('hoursValue', { hours: hoursText(row.hours, locale) })}
            />
          ))}
        </ul>
      )}
    </SettingsSection>
  )
}
