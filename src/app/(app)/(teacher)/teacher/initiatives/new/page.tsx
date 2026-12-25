import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { NoAccess } from '@/components/shell/no-access-screen'
import { brand } from '@/config/brand'
import { InitiativeFormScreen } from '@/features/volunteer/components/initiative-form-screen'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded, staffGate } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('volunteer.form'))('newTitle')} · ${brand.name}` }
}

/** /teacher/initiatives/new (docs/02 §7.19): the builder; `?from=` starts it with an earlier action («Повторить»). */
export default async function NewInitiativePage({ searchParams }: PageProps<'/teacher/initiatives/new'>) {
  const viewer = await requireOnboarded({ roleHint: 'teacher' })
  const gate = staffGate(viewer)
  if (gate) return <NoAccess viewer={viewer} reason={gate} />
  const [{ from }, locale] = await Promise.all([searchParams, getLocale() as Promise<Locale>])
  return (
    <InitiativeFormScreen
      viewer={viewer}
      locale={locale}
      {...(from === undefined ? { purpose: 'create' } : { purpose: 'repeat', id: String(from) })}
    />
  )
}
