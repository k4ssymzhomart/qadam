import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ALWAYS_TELEGRAM,
  IN_APP_ONLY,
  isGroupOn,
  isMutableKind,
  MUTABLE_KINDS,
  STAFF_GROUP_NAMES,
  STUDENT_GROUP_NAMES,
  withGroup,
} from '@/features/telegram/groups'

/** The first column of the table in docs/03 §12.2, where the names are canonical */
function kindsOfTheDocument(): string[] {
  const text = readFileSync('docs/03-architecture.md', 'utf8')
  const table = text.slice(text.indexOf('### §12.2 Kinds'), text.indexOf('### §12.3'))
  return table
    .split('\n')
    .filter((line) => line.startsWith('| `'))
    .flatMap((line) => [...line.split('|')[1]!.matchAll(/`([a-z_]+\.[a-z_]+)`/g)].map((match) => match[1]!))
}

describe('groups of notifications', () => {
  it('hold every kind of docs/03 §12.2 once, but the reserved one', () => {
    const ours = [...MUTABLE_KINDS, ...ALWAYS_TELEGRAM, ...IN_APP_ONLY]
    expect(new Set(ours).size).toBe(ours.length)
    expect([...ours].sort()).toEqual(
      kindsOfTheDocument()
        .filter((kind) => kind !== 'coupon.redeemed')
        .sort(),
    )
  })
  it('stand in the order of the settings', () => {
    expect(STUDENT_GROUP_NAMES).toEqual([
      'forYou',
      'mySignups',
      'reminders',
      'reviews',
      'teams',
      'certificates',
      'digest',
    ])
    expect(STAFF_GROUP_NAMES).toEqual(['staffDigest'])
  })
  it('a switch puts all kinds of its group in or takes them out, and leaves the others', () => {
    const muted = withGroup('reviews', false, ['initiative.reminder'])
    expect(muted).toEqual(['initiative.reminder', 'work.reviewed', 'work.needs_revision', 'work.hidden'])
    expect(withGroup('reviews', false, muted)).toEqual(muted) // a second tap adds nothing
    expect([isGroupOn('reviews', muted), isGroupOn('reminders', muted), isGroupOn('teams', muted)]).toEqual([
      false,
      false,
      true,
    ])
    expect(withGroup('reviews', true, muted)).toEqual(['initiative.reminder'])
  })
  it('a group is on while one of its kinds still arrives; unknown entries fall out', () => {
    expect(isGroupOn('reviews', ['work.reviewed', 'work.hidden'])).toBe(true)
    expect(withGroup('digest', true, ['nonsense', 'coupon.issued', 'digest.weekly', 'work.hidden'])).toEqual([
      'work.hidden',
    ])
    expect(['work.hidden', 'coupon.issued', 'constructor', null, 7].map(isMutableKind)).toEqual([
      true,
      false,
      false,
      false,
      false,
    ])
  })
})
