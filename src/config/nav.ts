// Navigation per role (docs/02 §6.3 routes and "lights on" rules, §4.7 art; docs/03 §3.2 hackathons).
// Four tab-bar places per role; the rail (≥ 768) shows the same places plus `railExtras`.
import type ru from '../../messages/ru.json'
import type { ArtName } from './art'

export type NavRole = 'student' | 'teacher' | 'school_admin' | 'committee' | 'admin'
export type NavSurface = 'tabbar' | 'rail'
export type NavLabel = keyof (typeof ru)['nav']

/**
 * Path patterns: `/home` matches exactly, `/volunteer*` matches the path and everything below it,
 * `/teams/*` matches only paths below it. `tabbarOnly` patterns light the item on the tab bar alone
 * (mobile folds rail-only places into a tab, docs/02 §6.3).
 */
export type NavMatch = { paths: string[]; tabbarOnly?: string[] }
export type NavItem = { key: string; href: string; label: NavLabel; art: ArtName; match: NavMatch }
/** `railAfter`: the tab key the rail-only extras follow (docs/01 §4.6: «Школа» after «Проверка», «Партнёры» and
 * «Инвайты» after «Школы»). */
export type RoleNav = { tabs: [NavItem, NavItem, NavItem, NavItem]; railExtras: NavItem[]; railAfter?: string }

const profile: NavItem = {
  key: 'profile',
  href: '/me',
  label: 'profile',
  art: 'tab-profile',
  match: { paths: ['/me*'] },
}

const staffTabs = (): RoleNav['tabs'] => [
  { key: 'inbox', href: '/teacher', label: 'inbox', art: 'envelope', match: { paths: ['/teacher'] } },
  {
    key: 'events',
    href: '/teacher/initiatives',
    label: 'events',
    art: 'megaphone',
    match: { paths: ['/teacher/initiatives*', '/teacher/hackathons*', '/hackathons*'] },
  },
  {
    key: 'reviews',
    href: '/teacher/reviews',
    label: 'reviews',
    art: 'clipboard',
    match: { paths: ['/teacher/reviews*'] },
  },
  { ...profile, match: { paths: ['/me*'], tabbarOnly: ['/teacher/school*', '/admin/campaigns*'] } },
]

export const NAV: Record<NavRole, RoleNav> = {
  student: {
    tabs: [
      { key: 'home', href: '/home', label: 'home', art: 'tab-home', match: { paths: ['/home'] } },
      { key: 'volunteer', href: '/volunteer', label: 'volunteer', art: 'sneaker', match: { paths: ['/volunteer*'] } },
      {
        key: 'projects',
        href: '/projects',
        label: 'projects',
        art: 'lightbulb',
        match: { paths: ['/projects*', '/teams/*', '/hackathons*'] },
      },
      profile,
    ],
    railExtras: [],
  },
  teacher: { tabs: staffTabs(), railExtras: [] },
  school_admin: {
    tabs: staffTabs(),
    railAfter: 'reviews',
    railExtras: [
      {
        key: 'school',
        href: '/teacher/school',
        label: 'school',
        art: 'gradcap',
        match: { paths: ['/teacher/school*', '/admin/campaigns*'] }, // «Школа» › «Акции» leads to the page of a campaign
      },
    ],
  },
  committee: {
    tabs: [
      {
        key: 'search',
        href: '/committee',
        label: 'search',
        art: 'search-speech',
        match: { paths: ['/committee', '/committee/students/*'] },
      },
      {
        key: 'shortlist',
        href: '/committee/shortlist',
        label: 'shortlist',
        art: 'target',
        match: { paths: ['/committee/shortlist'] },
      },
      { key: 'verify', href: '/verify', label: 'verify', art: 'document', match: { paths: ['/verify*'] } },
      profile,
    ],
    railExtras: [],
  },
  admin: {
    tabs: [
      { key: 'overview', href: '/admin', label: 'overview', art: 'tab-progress', match: { paths: ['/admin'] } },
      {
        key: 'schools',
        href: '/admin/schools',
        label: 'schools',
        art: 'book',
        match: { paths: ['/admin/schools*'], tabbarOnly: ['/admin/partners*', '/admin/invites*'] },
      },
      {
        key: 'campaigns',
        href: '/admin/campaigns',
        label: 'campaigns',
        art: 'megaphone',
        match: { paths: ['/admin/campaigns*'] },
      },
      profile,
    ],
    railAfter: 'schools',
    railExtras: [
      {
        key: 'partners',
        href: '/admin/partners',
        label: 'partners',
        art: 'badge',
        match: { paths: ['/admin/partners*'] },
      },
      { key: 'invites', href: '/admin/invites', label: 'invites', art: 'key', match: { paths: ['/admin/invites*'] } },
    ],
  },
}

/** Rail order: places 1–3 with the extras after `railAfter`; place 4 («Профиль») is pinned to the rail bottom. */
export function railItems(role: NavRole): NavItem[] {
  const nav = NAV[role]
  const top = nav.tabs.slice(0, 3)
  const at = nav.railAfter ? top.findIndex((item) => item.key === nav.railAfter) + 1 : top.length
  return [...top.slice(0, at), ...nav.railExtras, ...top.slice(at)]
}

function matches(pattern: string, path: string): boolean {
  if (pattern.endsWith('/*')) return path.startsWith(pattern.slice(0, -1))
  if (pattern.endsWith('*')) {
    const base = pattern.slice(0, -1)
    return path === base || path.startsWith(`${base}/`)
  }
  return path === pattern
}

/** The nav key that lights up for this path, or null (`/notifications`, `/search` light nothing). */
export function activeNavKey(role: NavRole, pathname: string, surface: NavSurface): string | null {
  const path = (pathname.split(/[?#]/)[0] ?? '/').replace(/(.)\/+$/, '$1') || '/'
  const nav = NAV[role]
  const items = surface === 'rail' ? [...nav.tabs, ...nav.railExtras] : nav.tabs
  // Rail-only places win on the rail (school_admin «Школа», admin «Партнёры», «Инвайты»).
  if (surface === 'rail') {
    const extra = nav.railExtras.find((item) => item.match.paths.some((p) => matches(p, path)))
    if (extra) return extra.key
  }
  for (const item of items) {
    if (item.match.paths.some((p) => matches(p, path))) return item.key
    if (surface === 'tabbar' && item.match.tabbarOnly?.some((p) => matches(p, path))) return item.key
  }
  return null
}
