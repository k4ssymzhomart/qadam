import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { SectionHeader } from '@/components/ui/section-header'
import { Tag } from '@/components/ui/tag'
import { brand } from '@/config/brand'
import { categories } from '@/config/categories'
import { PublicDetail } from '@/features/explore/components/public-detail'
import { PublicJoin } from '@/features/explore/components/public-join'
import { publicMetadata } from '@/features/explore/metadata'
import { getPublicInitiative } from '@/features/explore/queries'
import { getVisitor } from '@/features/explore/visitor'
import { DetailFacts, Places } from '@/features/volunteer/components/detail-facts'
import { InitiativeId } from '@/features/volunteer/schemas'
import type { Locale } from '@/i18n/locales'

type Props = PageProps<'/explore/initiatives/[id]'>

/** null for everything a guest may not see: the page does not say whether there is such an action. */
async function readInitiative(params: Props['params']) {
  const [{ id }, locale] = await Promise.all([params, getLocale() as Promise<Locale>])
  // Anything else in the address would reach the database as an error instead of «not found»
  return InitiativeId.safeParse({ initiativeId: id }).success ? getPublicInitiative(id, locale) : null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const initiative = await readInitiative(params)
  if (initiative) return publicMetadata(initiative.title)
  return { title: `${(await getTranslations('volunteer.detail'))('title')} · ${brand.name}` }
}

/** A public action for everybody (P4-S18), from `showcase_initiative` alone: never who takes part [N6]. */
export default async function PublicInitiativePage({ params }: Props) {
  const [initiative, visitor] = await Promise.all([readInitiative(params), getVisitor()])
  if (!initiative) notFound()
  const [t, tNav] = await Promise.all([getTranslations('volunteer.detail'), getTranslations('nav')])

  const { title, category, description, partners, organiser, school } = initiative
  const when = `${initiative.dateLabel} · ${initiative.timeLabel}`
  // An action of the school itself says so among its facts
  const where = organiser.kind === 'school' ? null : school
  return (
    <div data-testid="public-initiative" data-id={initiative.id}>
      <PublicDetail
        art={categories.find((c) => c.key === category)?.art ?? 'megaphone'}
        heroContent={
          <>
            <p className="text-body">{when}</p>
            <h1 className="text-title-xl">{title}</h1>
            {where && <p className="text-body">{where}</p>}
          </>
        }
        aside={
          <>
            {/* 16rem: only large text on a phone is that narrow; at its normal size words go to the next line whole */}
            <div className="@container flex flex-col gap-2 lg:hidden">
              <p className="text-small text-muted">{when}</p>
              <h1 className="text-title wrap-break-word @max-[16rem]:hyphens-auto">{title}</h1>
              {where && <p className="text-small text-muted">{where}</p>}
            </div>
            <PublicJoin
              initiative={{
                id: initiative.id,
                state: initiative.state,
                over: initiative.over,
                format: initiative.format,
                hoursLabel: initiative.hoursLabel,
              }}
              visitor={visitor}
            />
            <div className="hidden pt-2 lg:block">
              <Places detail={initiative} size={76} />
            </div>
          </>
        }
      >
        <DetailFacts detail={initiative} />
        {description && (
          <section>
            <SectionHeader title={t('about')} className="mt-0" />
            <p className="text-body wrap-break-word whitespace-pre-line">{description}</p>
          </section>
        )}
        {partners.length > 0 && (
          <section>
            <SectionHeader title={tNav('partners')} className="mt-0" />
            <ul className="flex flex-wrap gap-2">
              {partners.map((partner) => (
                <li key={partner} className="max-w-full">
                  <Tag tone="quiet" label={partner} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </PublicDetail>
    </div>
  )
}
