import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { PublicShell } from '@/components/shell/public-shell'
import { EmptyState } from '@/components/ui/empty-state'
import { ListRow } from '@/components/ui/list-row'
import { SectionHeader } from '@/components/ui/section-header'
import { StatusPill } from '@/components/ui/status-pill'
import { brand } from '@/config/brand'
import type { Locale } from '@/i18n/locales'
import { formatCardDateTime } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import type { Json } from '@/lib/supabase/types'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('explore'))('title')} · ${brand.name}` }
}

/** The name in the page's language from the `{ ru, kk, en }` object of the showcase functions. */
function schoolName(school: Json, locale: Locale): string {
  if (!school || typeof school !== 'object' || Array.isArray(school)) return ''
  const name = school[locale] ?? school.ru
  return typeof name === 'string' ? name : ''
}
const line = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' · ')

function Section({ title, children, ...rest }: { title: string; children: ReactNode; 'data-testid': string }) {
  return (
    <section {...rest}>
      <SectionHeader title={title} />
      <ul>{children}</ul>
    </section>
  )
}

/**
 * What a guest may see (P2-S11), read only through the three showcase functions, which leave out ids of people and
 * mask authors. Plain rows, no links yet: P4 replaces this page.
 */
export default async function ExplorePage() {
  const [t, tNav, tSignature, locale, supabase] = await Promise.all([
    getTranslations('explore'),
    getTranslations('nav'),
    getTranslations('privacy.signature'),
    getLocale() as Promise<Locale>,
    createClient(),
  ])
  const [works, initiatives, hackathons] = await Promise.all([
    supabase.rpc('showcase_works', {}),
    supabase.rpc('showcase_initiatives', { p_from: new Date().toISOString() }),
    supabase.rpc('showcase_hackathons', {}),
  ])
  const error = works.error ?? initiatives.error ?? hackathons.error
  if (error) throw new Error(`explore: ${error.code}`)
  const empty = !works.data?.length && !initiatives.data?.length && !hackathons.data?.length

  return (
    <PublicShell>
      <div className="mx-auto flex w-full max-w-reading flex-1 flex-col px-page pt-8 pb-16" data-testid="explore">
        <h1 className="text-title lg:text-title-xl">{t('title')}</h1>
        {empty && <EmptyState art="book" title={t('empty')} body={t('emptyBody')} className="flex-1" />}
        {Boolean(works.data?.length) && (
          <Section title={t('works')} data-testid="explore-works">
            {works.data?.map((w) => (
              <ListRow
                key={w.id}
                as="li"
                label={w.title}
                sublabel={line(
                  t(w.type),
                  w.subject,
                  w.author_label ?? tSignature('hidden'),
                  schoolName(w.school, locale),
                )}
                trailing="none"
              />
            ))}
          </Section>
        )}
        {Boolean(initiatives.data?.length) && (
          <Section title={tNav('volunteer')} data-testid="explore-initiatives">
            {initiatives.data?.map((i) => (
              <ListRow
                key={i.id}
                as="li"
                label={i.title}
                sublabel={line(
                  formatCardDateTime(i.starts_at, locale),
                  i.location,
                  (i.spots_left as number | null) === null
                    ? null
                    : i.spots_left > 0
                      ? t('spotsLeft', { n: i.spots_left })
                      : t('full'),
                )}
                trailing="none"
              />
            ))}
          </Section>
        )}
        {Boolean(hackathons.data?.length) && (
          <Section title={t('hackathons')} data-testid="explore-hackathons">
            {hackathons.data?.map((h) => (
              <ListRow
                key={h.id}
                as="li"
                label={h.title}
                sublabel={formatCardDateTime(h.starts_at, locale)}
                trailing="tag"
                trailingContent={
                  <StatusPill kind="hackathon_status" status={h.status} label={t(`status.${h.status}`)} />
                }
              />
            ))}
          </Section>
        )}
      </div>
    </PublicShell>
  )
}
