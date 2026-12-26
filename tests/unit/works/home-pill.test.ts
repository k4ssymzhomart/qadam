import { describe, expect, it } from 'vitest'
import { pickHomePill } from '@/features/profile/home-pill'

const nothing = { liveGrantToday: false, membershipUnconfirmed: false, scanTargets: [], eventSoon: null }
const needsRevision = { id: '50000000-0000-4000-a000-000000000004' }
const draft = { id: '50000000-0000-4000-a000-000000000005' }

describe('pickHomePill, rules 5 and 6 (P4)', () => {
  it('rule 5 leads to the returned work, where the feedback is', () => {
    expect(pickHomePill({ ...nothing, needsRevision })).toEqual({
      kind: 'reviseWork',
      href: `/projects/${needsRevision.id}`,
      art: 'highlighter',
    })
  })

  it('rule 6 leads straight into the draft', () => {
    expect(pickHomePill({ ...nothing, draft })).toEqual({
      kind: 'continueDraft',
      href: `/projects/${draft.id}/edit`,
      art: 'lightbulb',
    })
  })

  it('takes them after the school and before the next action', () => {
    const all = {
      ...nothing,
      scanTargets: [{ id: 'a1' }],
      eventSoon: { title: 'Субботник', category: 'ecology' as const },
      membershipUnconfirmed: true,
      needsRevision,
      draft,
      hasSignups: true,
    }
    const kinds = [
      pickHomePill(all),
      pickHomePill({ ...all, scanTargets: [] }),
      pickHomePill({ ...all, scanTargets: [], eventSoon: null }),
      pickHomePill({ ...all, scanTargets: [], eventSoon: null, membershipUnconfirmed: false }),
      pickHomePill({ ...nothing, draft, hasSignups: true }),
      pickHomePill({ ...nothing, needsRevision: null, draft: null, hasSignups: true }),
    ].map((pill) => pill.kind)
    expect(kinds).toEqual(['scanner', 'eventQr', 'confirmSchool', 'reviseWork', 'continueDraft', 'nextAction'])
  })
})
