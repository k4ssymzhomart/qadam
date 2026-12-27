import { describe, expect, it } from 'vitest'
import { finishSchema, leftOutOf } from '@/features/hackathons/places'

const id = (n: number) => `30000000-0000-4000-a000-00000000000${n}`
const accepts = (places: unknown) => finishSchema.safeParse({ hackathonId: id(9), places }).success

describe('places of a hackathon', () => {
  it('may stay empty, all of them too', () => {
    expect([{}, { '1': id(1) }, { '1': id(1), '3': id(3) }, { '2': id(2), '1': undefined }].map(accepts)).toEqual(
      Array(4).fill(true),
    )
  })

  it.each([
    ['one team twice', { '1': id(1), '2': id(1) }],
    [
      'one team twice, written differently',
      { '1': 'abcdefab-0000-4000-a000-000000000001', '3': 'ABCDEFAB-0000-4000-A000-000000000001' },
    ],
    ['a fourth place', { '4': id(1) }],
    ['a place that is a word', { first: id(1) }],
    ['the name of a team', { '1': 'EcoBot' }],
    ['null', { '1': null }],
    ['a list', [id(1)]],
    ['nothing', undefined],
  ])('are not %s', (_name, places) => {
    expect(accepts(places)).toBe(false)
  })
})

describe('leftOutOf', () => {
  const team = (members: number, size: number, submittedAt: string | null) => ({
    members: Array.from({ length: members }, () => ({ name: null, grade: null })),
    size,
    submittedAt,
  })
  it('counts the members whom the school does not confirm, in teams with final materials only', () => {
    expect(leftOutOf([team(4, 3, '20 дек., 17:42'), team(5, 2, null), team(3, 1, '20 дек., 18:00')])).toBe(3)
    expect(leftOutOf([])).toBe(0)
  })
})
