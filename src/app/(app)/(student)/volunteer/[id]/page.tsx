import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { DetailLayout } from '@/components/shell/detail-layout'
import { HeroBlock } from '@/components/ui/hero-block'
import { SectionHeader } from '@/components/ui/section-header'
import { Tag } from '@/components/ui/tag'
import { brand } from '@/config/brand'
import { categories } from '@/config/categories'
import { BackButton, DetailHeader } from '@/features/volunteer/components/back-to-feed'
import { DetailFacts, Places } from '@/features/volunteer/components/detail-facts'
import { DetailMenu } from '@/features/volunteer/components/detail-menu'
import { FirstJoinCelebration } from '@/features/volunteer/components/first-join'
import { JoinPanel } from '@/features/volunteer/components/join-panel'
import { RefreshOnReturn } from '@/features/volunteer/components/refresh-on-return'
import { getInitiativeDetail } from '@/features/volunteer/queries'
import { InitiativeId } from '@/features/volunteer/schemas'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('volunteer.detail'))('title')} · ${brand.name}` }
}

/** `/volunteer/[id]` (docs/02 §7.7): everything about one action before joining it [F2.1, F2.2]. */
export default async function InitiativePage({ params }: PageProps<'/volunteer/[id]'>) {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  const [{ id }, locale, t, tNav] = await Promise.all([
    params,
    getLocale() as Promise<Locale>,
    getTranslations('volunteer.detail'),
    getTranslations('nav'),
  ])
  // Anything else in the address would reach the database as an error instead of «not found»
  if (!InitiativeId.safeParse({ initiativeId: id }).success) notFound()
  const detail = await getInitiativeDetail(id, viewer, locale)
  if (!detail) notFound()

  const { state, title, category, startsAt, endsAt, location, capacity, taken, waitlistEnabled } = detail
  const art = categories.find((c) => c.key === category)?.art ?? 'megaphone'
  const when = `${detail.dateLabel} · ${detail.timeLabel}`
  const own = state === 'ownPending' || state === 'ownDraft' // nobody else can open it yet
  const over = state === 'past' || state === 'cancelled' || state === 'pending' || state === 'confirmed'
  const menu = (align: 'start' | 'end') =>
    own ? null : (
      <DetailMenu
        event={{ id: detail.id, title, startsAt, endsAt, location }}
        calendar={!over}
        reportable={!detail.mine}
        onViolet
        align={align}
      />
    )

  return (
    <div data-testid="initiative-detail" data-id={detail.id}>
      <DetailLayout
        art={art}
        hero={
          <div className="md:px-5 md:pt-6">
            <HeroBlock
              art={art}
              size="hero"
              header={<DetailHeader title={t('title')} actions={menu('end')} />}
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
            <p className="text-body">{when}</p>
            <h1 className="text-title-xl wrap-break-word">{title}</h1>
          </>
        }
        aside={
          <>
            {/* 16rem: only large text on a phone is that narrow; at its normal size words go to the next line whole */}
            <div className="@container flex flex-col gap-2 lg:hidden">
              <p className="text-small text-muted">{when}</p>
              <h1 className="text-title wrap-break-word @max-[16rem]:hyphens-auto">{title}</h1>
            </div>
            <JoinPanel
              initiative={{
                id: detail.id,
                title,
                capacity,
                taken,
                waitlistEnabled,
                gradeMin: detail.gradeMin,
                gradeMax: detail.gradeMax,
              }}
              detail={{
                state,
                format: detail.format,
                hoursLabel: detail.hoursLabel,
                queue: detail.queue,
                canLeave: detail.canLeave,
                overlap: detail.overlap,
                myHoursLabel: detail.myHoursLabel,
                certificateCode: detail.certificateCode,
                reason: detail.reason,
              }}
            />
            <div className="hidden pt-2 lg:block">
              <Places detail={detail} size={76} />
            </div>
          </>
        }
      >
        <DetailFacts detail={detail} />
        {detail.description && (
          <section>
            <SectionHeader title={t('about')} className="mt-0" />
            <p className="text-body wrap-break-word whitespace-pre-line">{detail.description}</p>
          </section>
        )}
        {detail.partners.length > 0 && (
          <section>
            <SectionHeader title={tNav('partners')} className="mt-0" />
            <ul className="flex flex-wrap gap-2">
              {detail.partners.map((partner) => (
                <li key={partner} className="max-w-full">
                  <Tag tone="quiet" label={partner} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </DetailLayout>
      {/* Outside the block that changes with the state */}
      <FirstJoinCelebration />
      <RefreshOnReturn />
    </div>
  )
}
