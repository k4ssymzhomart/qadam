import { describe, expect, it } from 'vitest'
import { activeNavKey, NAV, type NavRole } from '@/config/nav'

describe('activeNavKey (P1 §9.1, docs/02 §6.3)', () => {
  const cases: [NavRole, string, 'tabbar' | 'rail', string | null][] = [
    ['student', '/home', 'tabbar', 'home'],
    ['student', '/volunteer/1', 'tabbar', 'volunteer'],
    ['student', '/teams/1', 'tabbar', 'projects'],
    ['student', '/hackathons/1', 'tabbar', 'projects'],
    ['student', '/me/settings', 'tabbar', 'profile'],
    ['student', '/notifications', 'tabbar', null],
    ['student', '/search', 'tabbar', null],
    ['teacher', '/teacher', 'tabbar', 'inbox'],
    ['teacher', '/teacher/initiatives/new', 'tabbar', 'events'],
    ['teacher', '/teacher/hackathons', 'tabbar', 'events'],
    ['teacher', '/hackathons/1', 'tabbar', 'events'],
    ['teacher', '/teacher/reviews/1', 'tabbar', 'reviews'],
    ['school_admin', '/teacher/school?view=stats', 'tabbar', 'profile'],
    ['school_admin', '/teacher/school?view=stats', 'rail', 'school'],
    ['school_admin', '/admin/campaigns/launch', 'tabbar', 'profile'],
    ['school_admin', '/admin/campaigns/launch', 'rail', 'school'],
    ['committee', '/committee/students/1', 'tabbar', 'search'],
    ['committee', '/verify/QDM-7K2M-9XQ4', 'tabbar', 'verify'],
    ['admin', '/admin', 'tabbar', 'overview'],
    ['admin', '/admin/invites', 'tabbar', 'schools'],
    ['admin', '/admin/invites', 'rail', 'invites'],
  ]
  it.each(cases)('%s %s on the %s → %s', (role, path, surface, expected) => {
    expect(activeNavKey(role, path, surface)).toBe(expected)
  })

  it('gives every role exactly four tabs with the profile last', () => {
    for (const nav of Object.values(NAV)) {
      expect(nav.tabs).toHaveLength(4)
      expect(nav.tabs[3].key).toBe('profile')
    }
    expect(NAV.school_admin.railExtras.map((i) => i.key)).toEqual(['school'])
    expect(NAV.admin.railExtras.map((i) => i.key)).toEqual(['partners', 'invites'])
  })
})
