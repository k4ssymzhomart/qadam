'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Art } from '@/components/ui/art'
import { Avatar } from '@/components/ui/avatar'
import { Mark } from '@/components/ui/logo'
import { brand } from '@/config/brand'
import type { ArtName } from '@/config/art'
import { activeNavKey, NAV, railItems, type NavItem, type NavRole } from '@/config/nav'
import { cn } from '@/lib/cn'
import { LanguageSwitcher } from './language-switcher'
import { NotificationBell } from './notification-bell'
import { SearchButton } from './search-entry'

type RailProps = {
  role: NavRole
  profile: { name: string; preset?: ArtName }
  pathname?: string
  badges?: string[]
  /** Gallery only: fixes the unread dot */
  bellBadge?: boolean
}

/** Fammy rail from 768 px (docs/02 §5.3.4): places 1–3 and the extras at the top, «Профиль» pinned to the bottom. */
export function Rail({ role, profile, pathname, badges = [], bellBadge }: RailProps) {
  const current = usePathname()
  const t = useTranslations('nav')
  const tUi = useTranslations('ui')
  const active = activeNavKey(role, pathname ?? current, 'rail')
  const profileItem = NAV[role].tabs[3]

  const item = (nav: NavItem) => {
    const isActive = nav.key === active
    const label = t(nav.label)
    return (
      <li key={nav.key}>
        <Link
          href={nav.href}
          aria-current={isActive ? 'page' : undefined}
          aria-label={badges.includes(nav.key) ? tUi('tabNew', { label }) : undefined}
          data-testid={`rail-${nav.key}`}
          className={cn(
            'relative flex min-h-15 w-16 flex-col items-center justify-center gap-1 rounded-tile px-1 py-1.5 transition-colors duration-(--dur-fast)',
            isActive ? 'bg-lilac' : 'hover:bg-mist',
          )}
        >
          <Art name={nav.art} size={28} off={!isActive} />
          {/* wider than the tile's padding box, so a long word («Волонтёрство») stays centred inside the rail */}
          <span className={cn('max-w-20 text-center text-tab', isActive ? 'text-ink' : 'text-muted')}>{label}</span>
          {badges.includes(nav.key) && (
            <span
              aria-hidden="true"
              className="absolute right-2 top-1.5 size-2 rounded-full bg-ink ring-2 ring-white"
            />
          )}
        </Link>
      </li>
    )
  }

  return (
    <nav
      aria-label={tUi('mainMenu')}
      data-testid="rail"
      className="fixed inset-y-0 left-0 z-(--z-nav) hidden w-rail flex-col items-center border-r border-line bg-white pb-[calc(1rem+var(--safe-bottom))] pt-[calc(1.5rem+var(--safe-top))] md:flex"
    >
      <Link
        href={NAV[role].tabs[0].href}
        aria-label={tUi('logoHome', { brand: brand.name })}
        className="flex size-11 shrink-0 items-center justify-center rounded-full"
      >
        <Mark height={24} />
      </Link>
      {/* In a low window, a phone on its side, only the places scroll: the menu of the languages would be cut off in a bar
          that scrolls as a whole. The padding leaves room for the focus ring. */}
      <ul className="scrollbar-hidden mt-4 flex min-h-0 flex-col items-center gap-2 self-stretch overflow-y-auto py-1">
        {railItems(role).map(item)}
      </ul>
      <div className="mt-auto flex shrink-0 flex-col items-center gap-2 self-stretch">
        {/* full rail width, so the menu opens beside the rail rather than over its edge */}
        <LanguageSwitcher variant="compact" side="right" align="end" className="self-stretch justify-center" />
        {/* -mx-px: side by side they take the whole rail, with its border */}
        <div className="-mx-px flex flex-wrap justify-center">
          <SearchButton />
          <NotificationBell unread={bellBadge} />
        </div>
        <Link
          href={profileItem.href}
          aria-current={active === 'profile' ? 'page' : undefined}
          data-testid="rail-profile"
          className={cn(
            'flex min-h-15 w-16 flex-col items-center justify-center gap-1 rounded-tile px-1 py-1.5 transition-colors duration-(--dur-fast)',
            active === 'profile' ? 'bg-lilac' : 'hover:bg-mist',
          )}
        >
          <Avatar name={profile.name} preset={profile.preset} size={32} decorative />
          <span className={cn('text-tab', active === 'profile' ? 'text-ink' : 'text-muted')}>
            {t(profileItem.label)}
          </span>
        </Link>
      </div>
    </nav>
  )
}
