'use client'
import { useLocale, useTranslations } from 'next-intl'
import { useTransition } from 'react'
import { Glyph } from '@/components/ui/glyph'
import { HIT_AREA } from '@/components/ui/hit-area'
import { Menu } from '@/components/ui/menu'
import { setLocale } from '@/features/profile/actions'
import { localeLabels, locales, type Locale } from '@/i18n/locales'
import { cn } from '@/lib/cn'

type LanguageSwitcherProps = {
  variant: 'compact' | 'inline'
  tone?: 'onWhite' | 'onViolet'
  className?: string
}

/** RU / KK / EN without a URL change (docs/02 §5.3.6, docs/03 §10.5): a Server Action sets NEXT_LOCALE and refreshes. */
export function LanguageSwitcher({ variant, tone = 'onWhite', className }: LanguageSwitcherProps) {
  const locale = useLocale()
  const t = useTranslations('ui')
  const tCommon = useTranslations('common')
  const [pending, startTransition] = useTransition()
  const label = t('language', { language: localeLabels[locale].name })
  const choose = (next: Locale) => {
    if (next === locale) return
    startTransition(async () => {
      await setLocale(next)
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
        className={cn('flex gap-1', className)}
      >
        {locales.map((l) => {
          const active = l === locale
          return (
            <button
              key={l}
              type="button"
              lang={l}
              aria-label={localeLabels[l].name}
              aria-pressed={active}
              data-testid={`lang-option-${l}`}
              data-pill=""
              onClick={() => choose(l)}
              className={cn(
                'inline-flex min-h-8 items-center rounded-full px-3 text-small-strong transition-colors duration-(--dur-fast)',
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
              {localeLabels[l].short}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <Menu
      label={label}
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
          aria-label={label}
          aria-busy={pending || undefined}
          data-testid="lang-switcher"
          data-pill=""
          {...props}
          className={cn(
            'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-small-strong transition-colors duration-(--dur-fast)',
            HIT_AREA,
            onViolet ? 'text-white hover:bg-violet-press' : 'text-ink hover:bg-mist',
          )}
        >
          <Glyph name="globe" size={16} />
          <span lang={locale}>{localeLabels[locale].short}</span>
        </button>
      )}
    />
  )
}
