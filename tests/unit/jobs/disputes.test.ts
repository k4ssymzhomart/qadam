// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildEscalations, type DisputeFacts } from '@/features/jobs/disputes'

const now = new Date('2026-12-27T03:00:00Z')
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()
const dispute = (id: string, school_id = 'binom') => ({
  id,
  user_id: 'dana',
  disputed_at: daysAgo(7.5),
  initiatives: { id: `${id}-action`, title: 'Уборка парка', school_id },
})
const facts: DisputeFacts = {
  staff: [
    { id: 'curator', schoolId: 'binom', isDeputy: false },
    { id: 'deputy-1', schoolId: 'binom', isDeputy: true },
    { id: 'deputy-2', schoolId: 'binom', isDeputy: true },
    { id: 'other', schoolId: 'lyceum', isDeputy: true },
  ],
  disputes: [dispute('a')],
  corrections: [],
  told: [{ user_id: 'curator', payload: { signup_id: 'a' } }],
}
const escalated = (more: Partial<DisputeFacts>) => buildEscalations({ ...facts, ...more }, now)

describe('a dispute about hours that nobody has answered', () => {
  it('reaches the deputies of the school, with what the curator got', () => {
    expect(escalated({})).toEqual([
      {
        userIds: ['deputy-1', 'deputy-2'],
        payload: { initiative_id: 'a-action', signup_id: 'a', title: 'Уборка парка' },
      },
    ])
  })
  it('reaches nobody twice', () => {
    const told = ['deputy-1', 'deputy-2'].map((user_id) => ({ user_id, payload: { signup_id: 'a' } }))
    expect(escalated({ told: told.slice(0, 1) })[0]!.userIds).toEqual(['deputy-2'])
    expect(escalated({ told })).toEqual([])
    expect(escalated({ told: [{ user_id: 'deputy-1', payload: null }] })[0]!.userIds).toHaveLength(2)
  })
  it('is settled once the hours were corrected', () => {
    const correction = { user_id: 'dana', initiative_id: 'a-action', created_at: daysAgo(3) }
    expect(escalated({ corrections: [correction] })).toEqual([])
    // before the dispute, for another action, for somebody else
    const others = [{ created_at: daysAgo(8) }, { initiative_id: 'b-action' }, { user_id: 'timur' }]
    expect(escalated({ corrections: others.map((more) => ({ ...correction, ...more })) })).toHaveLength(1)
  })
  it('stays silent in a school without deputies', () => {
    expect(escalated({ disputes: [dispute('a', 'empty')] })).toEqual([])
  })
})
