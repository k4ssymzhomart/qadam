'use client'
import { useLocale, useTranslations } from 'next-intl'
import { useOnline } from '@/components/pwa/use-online'
import { Glyph } from '@/components/ui/glyph'
import { HIT_AREA } from '@/components/ui/hit-area'
import { Menu } from '@/components/ui/menu'
import { useToast } from '@/components/ui/toast'
import { setLocale } from '@/features/profile/actions'
import { localeLabels, locales, type Locale } from '@/i18n/locales'
import { cn } from '@/lib/cn'
import { useRun } from '@/lib/use-run'

type LanguageSwitcherProps = {
  variant: 'compact' | 'inline'
  tone?: 'onWhite' | 'onViolet'
  /** compact only: where the menu opens from 768 px (the rail opens it to the right, level with its foot) */
  side?: 'bottom' | 'top' | 'right'
  align?: 'start' | 'end'
  /** inline only: «Русский» instead of «RU» (settings, docs/02 §7.31) */
  fullNames?: boolean
  className?: string
}

/** RU / KK / EN without a URL change (docs/02 §5.3.6, docs/03 §10.5): a Server Action sets NEXT_LOCALE and refreshes. */
export function LanguageSwitcher({
  variant,
  tone = 'onWhite',
  side,
  align,
  fullNames,
  className,
}: LanguageSwitcherProps) {
  const locale = useLocale()
  const t = useTranslations('ui')
  const tCommon = useTranslations('common')
  const tErrors = useTranslations('errors')
  const online = useOnline()
  const toast = useToast()
  const [pending, run] = useRun()
  const label = t('language', { language: localeLabels[locale].name })
  const choose = (next: Locale) => {
    if (next === locale) return
    void run(async () => {
      const result = await setLocale(next)
      if (!result.ok) toast.show({ message: tErrors('generic'), tone: 'error' })
    })
  }
  const onViolet = tone === 'onViolet'

  if (variant === 'inline') {
    return (
      <div
        role="group"
        aria-label={label}
        aria-busy={pending || undefined}
        data-testid="lang-switcher"
        className={cn('flex flex-wrap gap-1', className)}
      >
        {locales.map((l) => {
          const active = l === locale
          const { name, short } = localeLabels[l]
          return (
            <button
              key={l}
              type="button"
              lang={l}
              // With the words that stand on the button, for people who control the page by voice (WCAG 2.5.3)
              aria-label={fullNames ? undefined : `${short}, ${name}`}
              aria-pressed={active}
              aria-disabled={!online || undefined}
              data-testid={`lang-option-${l}`}
              data-pill=""
              onClick={() => choose(l)}
              className={cn(
                'inline-flex min-h-8 items-center rounded-full px-3 text-small-strong transition-colors duration-(--dur-fast) aria-disabled:opacity-40',
                HIT_AREA,
                active
                  ? onViolet
                    ? 'bg-white text-ink'
                    : 'bg-ink text-white'
                  : onViolet
                    ? 'text-white'
                    : 'text-muted hover:text-ink',
              )}
            >
              {fullNames ? name : short}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <Menu
      label={label}
      side={side}
      align={align}
      className={className}
      items={locales.map((l) => ({
        key: l,
        label: localeLabels[l].name,
        lang: l,
        description: tCommon(`localeIn.${l}`),
        selected: l === locale,
        testId: `lang-option-${l}`,
        onSelect: () => choose(l),
      }))}
      trigger={(props) => (
        <button
          type="button"
          aria-label={t('language', { language: localeLabels[locale].short })}
          aria-busy={pending || undefined}
          aria-disabled={!online || undefined}
          data-testid="lang-switcher"
          data-pill=""
          {...props}
          onClick={online ? props.onClick : () => void run(async () => {})} // offline: only says so
          className={cn(
            'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-small-strong transition-colors duration-(--dur-fast) aria-disabled:opacity-40 @max-[15rem]:px-2',
            HIT_AREA,
            '@max-[15rem]:before:w-full', // large text: the button is wider than 44 px and has close neighbours
            onViolet ? 'text-white hover:bg-violet-press' : 'text-ink hover:bg-mist',
          )}
        >
          {/* in the header of a phone with large text there is room for the letters only */}
          <Glyph name="globe" size={16} className="@max-[15rem]:hidden" />
          <span lang={locale}>{localeLabels[locale].short}</span>
        </button>
      )}
    />
  )
}
