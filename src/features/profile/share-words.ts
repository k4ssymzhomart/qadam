// What stands on the share card (P7-S14) [G3, N9]. Put into words on the server: Chrome has no Kazakh in `Intl`.
import 'server-only'
import { getTranslations } from 'next-intl/server'
import type { ShareCardWords } from '@/components/profile/draw-share-card'
import type { Locale } from '@/i18n/locales'
import { almatyToday } from '@/lib/almaty'
import { formatNumber } from '@/lib/dates'
import type { MyHours } from './hours-queries'

/** The term of the school year in Almaty: from September, from January, and the summer between them */
function termOf(now: Date) {
  const [year, month] = almatyToday(now).split('-') as [string, string]
  return { year, term: Number(month) >= 9 ? 'autumn' : Number(month) >= 6 ? 'summer' : 'spring' } as const
}

type Facts = {
  /** The first name alone, never `display_name`: that one shows a letter of the surname */
  firstName: string
  school: string | null
  hours: MyHours
  /** Accepted works */
  works: number
}

/**
 * The four numbers that stand at the top of the profile, so the hours are those of this school year. Before the first
 * action in September they are those of all years: «Мои первые шаги» is only for somebody who has none at all.
 */
export async function shareWords(
  { firstName, school, hours, works }: Facts,
  locale: Locale,
  now = new Date(),
): Promise<ShareCardWords> {
  const t = await getTranslations('home.share')
  const { year, term } = termOf(now)
  const counted = hours.schoolYear > 0 ? hours.schoolYear : hours.lifetime
  return {
    name: firstName,
    school,
    term: t(term, { year }),
    headline: counted > 0 ? t('headline', { hours: counted }) : t('headlineNew'),
    numbers: [
      { label: t('labels.hours'), value: formatNumber(counted, locale) },
      { label: t('labels.actions'), value: formatNumber(hours.actions, locale) },
      { label: t('labels.works'), value: formatNumber(works, locale) },
      { label: t('labels.certificates'), value: formatNumber(hours.certificates, locale) },
    ],
  }
}
