// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { isArtName } from '@/config/art'
import { medalsFrom, type MedalFacts, type MedalKey } from '@/features/profile/medals'

// Milestone medals (US-ENG-02, docs/01 §9.3): ten triggers, each just below its line and on it.
const nothing: MedalFacts = {
  confirmedActions: 0,
  confirmedHours: 0,
  submittedWorks: 0,
  reviewedWorks: 0,
  inTeam: false,
  hackathonSubmissions: 0,
  certificates: 0,
}
const everything: MedalFacts = {
  confirmedActions: 30,
  confirmedHours: 140.5,
  submittedWorks: 4,
  reviewedWorks: 3,
  inTeam: true,
  hackathonSubmissions: 1,
  certificates: 9,
}
const earned = (facts: Partial<MedalFacts>) =>
  medalsFrom({ ...nothing, ...facts })
    .medals.filter((medal) => medal.earned)
    .map((medal) => medal.key)
const next = (facts: Partial<MedalFacts>) => medalsFrom({ ...nothing, ...facts }).next

describe('medals', () => {
  it('has the ten of docs/01 §9.3 in their order, each with its picture', () => {
    const { medals } = medalsFrom(nothing)
    expect(medals.map(({ key, art }) => [key, art])).toEqual([
      ['firstStep', 'medal'],
      ['hours10', 'medal-check'],
      ['hours25', 'medal-star'],
      ['hours50', 'rosette'],
      ['hours100', 'crown'],
      ['sent', 'document'],
      ['reviewed', 'badge'],
      ['inTeam', 'puzzle'],
      ['hackathon', 'trophy'],
      ['firstCertificate', 'gem'],
    ])
    expect(medals.every(({ art }) => isArtName(art))).toBe(true)
    expect(medals.some((medal) => medal.earned)).toBe(false)
  })

  it.each<[MedalKey, Partial<MedalFacts>, Partial<MedalFacts>]>([
    ['firstStep', { confirmedActions: 0 }, { confirmedActions: 1 }],
    ['hours10', { confirmedHours: 9.9 }, { confirmedHours: 10 }],
    ['hours25', { confirmedHours: 24.9 }, { confirmedHours: 25 }],
    ['hours50', { confirmedHours: 49.9 }, { confirmedHours: 50 }],
    ['hours100', { confirmedHours: 99.9 }, { confirmedHours: 100 }],
    ['sent', { submittedWorks: 0 }, { submittedWorks: 1 }],
    ['reviewed', { reviewedWorks: 0 }, { reviewedWorks: 1 }],
    ['inTeam', { inTeam: false }, { inTeam: true }],
    ['hackathon', { hackathonSubmissions: 0 }, { hackathonSubmissions: 1 }],
    ['firstCertificate', { certificates: 0 }, { certificates: 1 }],
  ])('%s: not yet, and then', (key, before, after) => {
    expect(earned(before)).not.toContain(key)
    expect(earned(after)).toContain(key)
  })

  it('gives each fact its own medals only', () => {
    expect(earned({ confirmedActions: 40 })).toEqual(['firstStep'])
    expect(earned({ confirmedHours: 50 })).toEqual(['hours10', 'hours25', 'hours50'])
    expect(earned({ submittedWorks: 12 })).toEqual(['sent'])
    expect(earned({ certificates: 12 })).toEqual(['firstCertificate'])
    expect(earned(everything)).toHaveLength(10)
  })

  it('gives nothing for signups: they are not among the facts', () => {
    // Whoever has only signed up, or was there and waits for the curator, has these facts.
    expect(earned({})).toEqual([])
    expect(Object.keys(nothing).filter((name) => /signup|login|visit|streak|day/i.test(name))).toEqual([])
  })

  it('names the first medal that is still missing', () => {
    expect(next({})).toBe('firstStep')
    expect(next({ confirmedActions: 1 })).toBe('hours10')
    expect(next({ confirmedActions: 3, confirmedHours: 12 })).toBe('hours25') // «Следующая: 25 часов»
    expect(next({ confirmedActions: 9, confirmedHours: 100 })).toBe('sent')
    // Projects alone: the first step is still ahead.
    expect(next({ submittedWorks: 2, reviewedWorks: 1 })).toBe('firstStep')
    expect(next(everything)).toBeNull()
  })

  it('loses a line when a correction takes the hours away again', () => {
    expect(earned({ confirmedActions: 5, confirmedHours: 9.5 })).toEqual(['firstStep'])
  })
})
