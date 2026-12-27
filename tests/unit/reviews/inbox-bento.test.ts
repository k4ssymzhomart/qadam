import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bentoPlaces, type BentoKey } from '@/features/reviews/inbox-bento'

// The teacher's bento from 1200 px (docs/02 §6.6): twelve columns, whatever waits today.
const SECTIONS: BentoKey[] = ['reviews', 'confirm', 'proposals', 'today', 'students', 'teachers', 'reports']
const ALL: BentoKey[] = [...SECTIONS, 'queue', 'stats', 'consent', 'award', 'firstRun']
const number = (name: string, pattern: RegExp) => Number(pattern.exec(name)?.[1])

/** The rows as one sees them: «queue 8 · today 4» */
function rowsOf(there: BentoKey[]) {
  const cards = Object.entries(bentoPlaces(there))
    .map(([key, name]) => ({ key, at: number(name, /^lg:order-(\d+) /), span: number(name, /lg:col-span-(\d+)$/) }))
    .toSorted((a, b) => a.at - b.at)
  expect(cards.map(({ at }) => at)).toEqual(there.map((_, i) => i + 1)) // every card has one place
  const rows: string[] = []
  let line: string[] = []
  let width = 0
  for (const { key, span } of cards) {
    line.push(`${key} ${span}`)
    width += span
    if (width < 12) continue
    expect(width).toBe(12) // no gap and nothing that sticks out
    rows.push(line.join(' · '))
    line = []
    width = 0
  }
  expect(line).toEqual([])
  return rows
}

describe('bentoPlaces', () => {
  it('everything waits: the drawing of docs/02 §6.6', () => {
    expect(rowsOf(ALL)).toEqual([
      'queue 8 · today 4',
      'reviews 8 · stats 4',
      'proposals 6 · confirm 6',
      'students 4 · teachers 4 · reports 4',
      'consent 6 · award 6', // P7-S5: a second row of the same kind
      'firstRun 12',
    ])
  })

  it('«Выдать награду» is always there: alone in its row when no consent waits', () => {
    expect(rowsOf(['stats', 'award'])).toEqual(['award 12', 'stats 12']) // as the row about consent
    expect(rowsOf(['confirm', 'stats', 'award'])).toEqual(['confirm 8 · stats 4', 'award 12'])
  })

  it('a card without its neighbour takes the row', () => {
    expect(rowsOf(['reviews', 'queue', 'confirm', 'students', 'stats'])).toEqual([
      'queue 12',
      'reviews 8 · stats 4',
      'confirm 12',
      'students 12',
    ])
    expect(rowsOf(['students', 'teachers', 'today', 'stats'])).toEqual(['today 8 · stats 4', 'students 6 · teachers 6'])
  })

  it('without works the first thing that waits stands beside the numbers', () => {
    expect(rowsOf(['confirm', 'proposals', 'stats'])).toEqual(['confirm 8 · stats 4', 'proposals 12'])
    expect(rowsOf(['students', 'stats'])).toEqual(['students 8 · stats 4'])
    expect(rowsOf(['firstRun', 'stats'])).toEqual(['firstRun 8 · stats 4'])
    expect(rowsOf(['consent', 'stats'])).toEqual(['consent 12', 'stats 12'])
  })

  it('every mix of cards fills its rows', () => {
    const free = ALL.filter((key) => key !== 'queue')
    for (let mask = 0; mask < 2 ** free.length; mask++) {
      const there = free.filter((_, i) => mask & (1 << i))
      rowsOf(there.includes('reviews') ? [...there, 'queue'] : there)
    }
  })

  it('its classes are written out, where Tailwind can find them', () => {
    const source = readFileSync('src/features/reviews/inbox-bento.ts', 'utf8')
    const names = new Set(
      [ALL, ['today', 'stats'], ['stats']].flatMap((there) => Object.values(bentoPlaces(there as BentoKey[]))),
    )
    for (const name of [...names].flatMap((both) => both.split(' '))) expect(source).toContain(`'${name}'`)
  })
})
