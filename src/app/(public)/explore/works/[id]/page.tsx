import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { Avatar } from '@/components/ui/avatar'
import { SectionHeader } from '@/components/ui/section-header'
import { Tag } from '@/components/ui/tag'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { LinkRow } from '@/components/works/link-row'
import { brand } from '@/config/brand'
import { OpenWork, PublicFiles } from '@/features/explore/components/public-files'
import { PublicDetail } from '@/features/explore/components/public-detail'
import { publicMetadata } from '@/features/explore/metadata'
import { getPublicWork } from '@/features/explore/queries'
import { workIdSchema } from '@/features/works/schemas'
import type { Locale } from '@/i18n/locales'

type Props = PageProps<'/explore/works/[id]'>

/** null for everything a guest may not see: the page does not say whether there is such a work. */
async function readWork(params: Props['params']) {
  const [{ id }, locale] = await Promise.all([params, getLocale() as Promise<Locale>])
  // Anything else in the address would reach the database as an error instead of «not found»
  return workIdSchema.safeParse({ workId: id }).success ? getPublicWork(id, locale) : null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const work = await readWork(params)
  if (work) return publicMetadata(work.title)
  return { title: `${(await getTranslations('errors'))('workUnavailable')} · ${brand.name}` }
}

/**
 * A reviewed work for everybody (P4-S17), from `showcase_work` alone: the author as the database signs the work, and
 * never a mark, a comment, a reviewer or a way to the author [N5, N6].
 */
export default async function PublicWorkPage({ params }: Props) {
  const work = await readWork(params)
  if (!work) notFound()
  const [t, tSignature] = await Promise.all([getTranslations('projects'), getTranslations('privacy.signature')])

  const { type, title, subject, tags, author, school, reviewedOn, defended, description, files, links } = work
  const typeLabel = type === 'project' ? t('type.project') : t('type.research')
  return (
    <div data-testid="public-work" data-id={work.id}>
      <PublicDetail
        art={type === 'project' ? 'rocket' : 'search-speech'}
        heroContent={
          <>
            <p className="flex flex-wrap gap-1.5">
              <Tag tone="onViolet" label={typeLabel} />
              {subject && <Tag tone="onViolet" label={subject} />}
            </p>
            <h1 className="text-title-xl">{title}</h1>
          </>
        }
        aside={
          <>
            {/* 16rem: only large text on a phone is that narrow; at its normal size words go to the next line whole */}
            <div className="@container flex flex-col gap-3 lg:hidden">
              <p className="flex flex-wrap gap-1.5">
                <Tag label={typeLabel} />
                {subject && <Tag tone="quiet" label={subject} />}
              </p>
              <h1 className="text-title wrap-break-word @max-[16rem]:hyphens-auto">{title}</h1>
            </div>
            <div className="flex items-center gap-3">
              {author === null ? (
                <span aria-hidden="true" className="size-10 shrink-0 rounded-full bg-mist" />
              ) : (
                <Avatar name={author} size={40} decorative />
              )}
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-body-strong wrap-anywhere" data-testid="public-work-author">
                  {author ?? tSignature('hidden')}
                </p>
                <p className="text-small wrap-break-word text-muted">{school}</p>
              </div>
            </div>
            {(reviewedOn || defended) && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                {reviewedOn && (
                  <p className="flex min-w-0 items-center gap-2 text-body">
                    <VerifiedBadge by={{ school, date: reviewedOn }} />
                    <span className="min-w-0">{t('verifiedOn', { date: reviewedOn })}</span>
                  </p>
                )}
                {defended && <Tag label={t('defended')} />}
              </div>
            )}
            <OpenWork work={{ id: work.id, title, files, links }} />
          </>
        }
      >
        <section>
          <SectionHeader title={t('about')} className="mt-0" />
          <p className="text-body wrap-break-word whitespace-pre-line">{description}</p>
          {tags.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2">
              {tags.map((tag) => (
                <li key={tag} className="max-w-full">
                  <Tag tone="quiet" label={tag} />
                </li>
              ))}
            </ul>
          )}
        </section>
        {(files.length > 0 || links.length > 0) && (
          <section>
            <SectionHeader title={links.length > 0 ? t('files.list') : t('files.title')} className="mt-0" />
            <div className="flex flex-col gap-2">
              {files.length > 0 && <PublicFiles work={{ id: work.id, title, files }} />}
              {links.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {links.map((link) => (
                    <LinkRow key={link.url} link={link} testId="public-work-link" />
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
      </PublicDetail>
    </div>
  )
}
