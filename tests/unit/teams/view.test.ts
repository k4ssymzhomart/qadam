import { describe, expect, it } from 'vitest'
import type { ApplicationStatus, TeamPage } from '@/features/teams/types'
import { teamState } from '@/features/teams/view'

// What a reader can do on /teams/[id] (P4-S10 to S12, docs/02 §7.12)
const mine = (status: ApplicationStatus): TeamPage['application'] => ({ id: 'a', status })
const state = (over: Partial<Parameters<typeof teamState>[0]> = {}) =>
  teamState({ me: 'none', application: null, acceptsApplications: true, pendingCount: 0, ...over })

describe('teamState', () => {
  it('lets a schoolmate apply, up to five applications at once', () => {
    expect(state()).toBe('apply')
    expect(state({ pendingCount: 4 })).toBe('apply')
    expect(state({ pendingCount: 5 })).toBe('limit')
    // The limit is no reason to look at a team that takes nobody
    expect(state({ pendingCount: 5, acceptsApplications: false })).toBe('closed')
  })

  it('shows my own application first, whatever the team does meanwhile', () => {
    expect(state({ application: mine('pending'), pendingCount: 5 })).toBe('pending')
    expect(state({ application: mine('pending'), acceptsApplications: false })).toBe('pending')
    expect(state({ application: mine('declined') })).toBe('declined')
    expect(state({ application: mine('declined'), acceptsApplications: false })).toBe('declined')
  })

  it('starts anew after a withdrawn application and after leaving the team', () => {
    expect(state({ application: mine('withdrawn') })).toBe('apply')
    expect(state({ application: mine('accepted') })).toBe('apply')
    expect(state({ application: mine('accepted'), acceptsApplications: false })).toBe('closed')
  })

  it('is my part in the team once I am in it', () => {
    expect((['member', 'lead', 'owner'] as const).map((me) => state({ me, acceptsApplications: false }))).toEqual([
      'member',
      'lead',
      'owner',
    ])
  })
})
