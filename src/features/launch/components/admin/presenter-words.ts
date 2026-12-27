import { getTranslations } from 'next-intl/server'
import { brand } from '@/config/brand'
import type { Locale } from '@/i18n/locales'
import { textIn } from '../../texts'
import type { Presenter } from '../../types'

/** On a wall no line begins with a dash or ends with a word of one letter («в 09:00»). */
const kept = (text: string) => text.replace(/ (?=[—·])/g, '\u00a0').replace(/(^| )(\p{L}) /gu, '$1$2\u00a0')

/** The other language of the school: every headline stands on the screen in both (docs/02 §7.29). */
const SECOND = { ru: 'kk', kk: 'ru', en: 'ru' } as const satisfies Record<Locale, Locale>

type Headlines = Record<Presenter['state'], string>
export type PresenterWords = {
  headline: Headlines
  second: { locale: Locale; headline: Headlines }
  sub: Partial<Headlines>
  /** Under the last number */
  redeemed: string
  footer: string
  footerOnPaper: string
}

async function headlinesIn(locale: Locale, { opensAt, opensOn }: Presenter): Promise<Headlines> {
  const t = await getTranslations({ locale, namespace: 'launch' })
  return {
    open: kept(t('screen.headline')),
    not_started: kept(
      opensOn
        ? t('go.notStartedTitleOn', { date: opensOn, time: opensAt })
        : t('screen.notStarted', { time: opensAt || '—' }),
    ),
    paused: kept(t('screen.paused')),
    out_of_stock: kept(t('screen.outOfStock')),
    issuing_ended: kept(t('screen.issuingEnded')),
    stopped: kept(t('screen.stopped')),
    // Nobody can open the address of a draft: only the people who prepare the hall read this
    not_found: t('admin.statusDraft'),
  }
}

export async function presenterWords(presenter: Presenter, locale: Locale): Promise<PresenterWords> {
  const t = await getTranslations({ locale, namespace: 'launch' })
  const [headline, second] = await Promise.all([headlinesIn(locale, presenter), headlinesIn(SECOND[locale], presenter)])
  const welcome = kept(t('screen.sub'))
  const footer = (until: string) =>
    t('screen.footer', { time: until || '—', location: textIn(presenter.place, locale) }).replace(/ · $/, '') // no place is set
  return {
    headline,
    second: { locale: SECOND[locale], headline: second },
    // An account can be made before the start and in a pause too
    sub: {
      open: welcome,
      not_started: welcome,
      paused: welcome,
      out_of_stock: kept(t('screen.outOfStockSub', { brand: brand.name })),
      not_found: t('admin.probeDraft'),
    },
    redeemed: kept(t('screen.redeemed')),
    footer: footer(presenter.redeemUntil),
    footerOnPaper: footer(presenter.redeemUntilOnPaper),
  }
}
