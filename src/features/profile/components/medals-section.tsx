// «Медали» on /me: what the student has reached, and one celebration of what is new (P7-S13) [G3].
import { getTranslations } from 'next-intl/server'
import type { ShareCardWords } from '@/components/profile/draw-share-card'
import { MedalCelebration } from '@/components/profile/medal-celebration'
import { MedalGrid } from '@/components/profile/medal-grid'
import { SettingsSection } from '@/components/ui/settings-section'
import { Skeleton } from '@/components/ui/skeleton'
import type { Viewer } from '@/lib/auth/viewer'
import { getMedalFacts } from '../medal-facts'
import { medalsFrom } from '../medals'

const SECTION = { card: true, className: 'lg:col-span-3' } as const

/** Reads the database itself: belongs into a `<Suspense>` with `MedalsLoading`. Without an answer the page has no medals. */
export async function MedalsSection({ viewer, words }: { viewer: Viewer; words: ShareCardWords }) {
  const t = await getTranslations('home')
  const facts = await getMedalFacts(viewer).catch((error: unknown) => {
    console.error('[medals]', error instanceof Error ? error.message : typeof error)
    return null
  })
  if (!facts) return null
  const { medals, next } = medalsFrom(facts)
  const earned = medals.filter((medal) => medal.earned).map(({ key, art }) => ({ key, art, name: t(`medal.${key}`) }))
  return (
    <SettingsSection {...SECTION} title={t('medals')} footnote={t('medalsNote')} data-testid="me-medals">
      <MedalGrid medals={medals} next={next} />
      <MedalCelebration earned={earned} words={words} />
    </SettingsSection>
  )
}

export async function MedalsLoading() {
  const t = await getTranslations('home')
  return (
    <SettingsSection {...SECTION} title={t('medals')} footnote={t('medalsNote')}>
      {/* on a phone the first and the last row have names of two lines */}
      <Skeleton variant="card" count={10} cardHeight={123} className="grid grid-cols-3 lg:hidden" />
      <Skeleton variant="card" count={10} cardHeight={114} className="grid grid-cols-5 max-lg:hidden" />
    </SettingsSection>
  )
}
