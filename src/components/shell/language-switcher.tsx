'use client'
import { useLocale, useTranslations } from 'next-intl'
import { useTransition } from 'react'
import { useOnline } from '@/components/pwa/use-online'
import { Glyph } from '@/components/ui/glyph'
import { HIT_AREA } from '@/components/ui/hit-area'
import { Menu } from '@/components/ui/menu'
import { useToast } from '@/components/ui/toast'
import { setLocale } from '@/features/profile/actions'
import { localeLabels, locales, type Locale } from '@/i18n/locales'
import { cn } from '@/lib/cn'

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
  const [pending, startTransition] = useTransition()
  const label = t('language', { language: localeLabels[locale].name })
  const offlineTap = () => toast.show({ message: t('offlineAction') })
  const choose = (next: Locale) => {
    if (next === locale) return
    if (!online) return offlineTap() // the Server Action needs the network
    startTransition(async () => {
      try {
        const result = await setLocale(next)
        if (!result.ok) toast.show({ message: tErrors('generic'), tone: 'error' })
      } catch {
        // A connection lost mid-request rejects the action: keep the page instead of the error screen.
        toast.show({ message: tErrors('generic'), tone: 'error' })
      }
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
              {localeLabels[l][fullNames ? 'name' : 'short']}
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
          aria-label={label}
          aria-busy={pending || undefined}
          aria-disabled={!online || undefined}
          data-testid="lang-switcher"
          data-pill=""
          {...props}
          onClick={online ? props.onClick : offlineTap}
          className={cn(
            'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-small-strong transition-colors duration-(--dur-fast) aria-disabled:opacity-40',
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
