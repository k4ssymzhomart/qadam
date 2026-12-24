'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import type { MouseEvent } from 'react'
import { Art } from '@/components/ui/art'
import { assertArtOnViolet } from '@/config/art'
import { activeNavKey, NAV, type NavRole } from '@/config/nav'
import { cn } from '@/lib/cn'

type TabBarProps = {
  role: NavRole
  /** defaults to the current route; /dev/ui/shells passes its sample path */
  pathname?: string
  /** nav keys that show the badge dot */
  badges?: string[]
}

/** Fammy tab bar style B (docs/02 §5.3.3): four places, the active one a violet tile. Hidden from 768 px. */
export function TabBar({ role, pathname, badges = [] }: TabBarProps) {
  const current = usePathname()
  const t = useTranslations('nav')
  const tUi = useTranslations('ui')
  const active = activeNavKey(role, pathname ?? current, 'tabbar')

  const scrollTopIfActive = (isActive: boolean) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (!isActive) return
    e.preventDefault()
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
  }

  return (
    <nav
      aria-label={tUi('mainMenu')}
      data-testid="tabbar"
      className="fixed inset-x-0 bottom-0 z-(--z-nav) min-h-(--tabbar-h) border-t border-line bg-white px-2 pt-1.5 pb-[calc(0.25rem+var(--safe-bottom))] max-[359px]:px-0.5 md:hidden"
    >
      <ul className="grid grid-cols-4">
        {NAV[role].tabs.map((item) => {
          const isActive = item.key === active
          const badge = badges.includes(item.key)
          const label = t(item.label)
          if (isActive) assertArtOnViolet(item.art, 28)
          return (
            <li key={item.key} className="flex justify-center">
              <Link
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                aria-label={badge ? tUi('tabNew', { label }) : undefined}
                data-testid={`tab-${item.key}`}
                onClick={scrollTopIfActive(isActive)}
                className="group flex min-h-11 w-full flex-col items-center gap-1 rounded-field py-0.5"
              >
                <span
                  data-surface={isActive ? 'violet' : undefined}
                  className={cn(
                    'relative flex h-9 w-13.5 items-center justify-center rounded-tile transition-[transform,background-color] duration-(--dur-instant) motion-safe:group-active:scale-[.94]',
                    isActive ? 'bg-violet' : 'group-active:bg-mist',
                  )}
                >
                  <Art name={item.art} size={28} off={!isActive} />
                  {badge && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-ink ring-2 ring-white"
                    />
                  )}
                </span>
                <span
                  data-testid="tab-label"
                  className={cn('max-w-full truncate text-tab', isActive ? 'text-ink' : 'text-muted')}
                >
                  {label}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
