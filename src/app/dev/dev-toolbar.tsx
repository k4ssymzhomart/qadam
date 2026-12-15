'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLocale } from 'next-intl'
import { useTransition } from 'react'
import { setLocale } from '@/features/profile/actions'
import { localeLabels, locales } from '@/i18n/locales'
import { cn } from '@/lib/cn'
import { setPseudoLocale } from './actions'

const LINKS = [
  { href: '/dev/ui', label: 'Компоненты' },
  { href: '/dev/ui/shells?role=student&path=/home', label: 'Оболочки' },
  { href: '/dev/ui/art', label: '3D-арт' },
  { href: '/dev/ui/type', label: 'Шрифт' },
]

/** /dev navigation, a locale switcher and the pseudo-locale toggle (P1 §6.4 "Gallery"). */
export function DevToolbar({ pseudo }: { pseudo: boolean }) {
  const locale = useLocale()
  const pathname = usePathname()
  const [pending, start] = useTransition()
  // /dev/ui/shells renders the 88 px rail from 768 px: keep the toolbar beside it
  const besideRail = pathname === '/dev/ui/shells'
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-2 border-b border-line bg-white px-page py-2',
        besideRail && 'md:pl-[calc(var(--spacing-rail)+1.5rem)]',
      )}
    >
      <nav aria-label="Dev" className="flex flex-wrap gap-1">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="inline-flex min-h-11 items-center rounded-full px-3 text-label hover:bg-mist"
          >
            {l.label}
          </Link>
        ))}
      </nav>
      <div className="ml-auto flex flex-wrap items-center gap-1" aria-busy={pending || undefined}>
        {locales.map((l) => (
          <button
            key={l}
            type="button"
            lang={l}
            onClick={() => start(() => void setLocale(l))}
            className={cn(
              'inline-flex min-h-11 items-center rounded-full px-3 text-small-strong',
              l === locale && !pseudo ? 'bg-ink text-white' : 'text-muted hover:bg-mist',
            )}
          >
            {localeLabels[l].short}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={pseudo}
          onClick={() => start(() => void setPseudoLocale(!pseudo))}
          className={cn(
            'inline-flex min-h-11 items-center rounded-full px-3 text-small-strong',
            pseudo ? 'bg-ink text-white' : 'text-muted hover:bg-mist',
          )}
        >
          Псевдо +30 %
        </button>
      </div>
    </div>
  )
}
