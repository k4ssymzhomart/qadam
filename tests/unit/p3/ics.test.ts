import { describe, expect, it } from 'vitest'
import { buildIcs } from '@/features/volunteer/ics'

const input = {
  id: '20000000-0000-4000-a000-000000000001',
  title: 'Субботник',
  startsAt: '2026-12-19T10:00:00+05:00',
  endsAt: '2026-12-19T13:00:00+05:00',
  location: 'Ботанический сад, главный вход',
  url: 'https://qadam.example/volunteer/20000000-0000-4000-a000-000000000001',
  now: new Date('2026-12-14T05:00:00.123Z'),
}
/** What a calendar sees after it has joined the folded lines. */
const unfold = (ics: string) => ics.replace(/\r\n[ \t]/g, '').split('\r\n')

describe('buildIcs', () => {
  it('writes one event with UTC times and a link', () => {
    expect(unfold(buildIcs(input))).toEqual([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Qadam//Volunteering//RU',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:20000000-0000-4000-a000-000000000001@qadam.example',
      'DTSTAMP:20261214T050000Z',
      'DTSTART:20261219T050000Z',
      'DTEND:20261219T080000Z',
      'SUMMARY:Субботник',
      'LOCATION:Ботанический сад\\, главный вход',
      'URL:https://qadam.example/volunteer/20000000-0000-4000-a000-000000000001',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ])
  })

  it('ends every line with CRLF', () => {
    expect(buildIcs(input).replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
  })

  it('escapes text, so a title cannot add a property', () => {
    const lines = unfold(buildIcs({ ...input, title: 'A;B,C\\D\r\nATTENDEE:mailto:x@y.kz\u0007', location: null }))
    expect(lines).toContain('SUMMARY:A\\;B\\,C\\\\D\\nATTENDEE:mailto:x@y.kz')
    expect(lines.some((l) => l.startsWith('ATTENDEE'))).toBe(false)
  })

  it('leaves the place out when there is none', () => {
    for (const location of [null, '  ']) expect(buildIcs({ ...input, location })).not.toContain('LOCATION')
  })

  it('folds at 75 bytes and never inside a character', () => {
    const title = 'Субботник в Ботаническом саду 🌱 '.repeat(4).trim()
    const ics = buildIcs({ ...input, title })
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(ics).not.toContain('\uFFFD')
    expect(unfold(ics)).toContain(`SUMMARY:${title}`)
  })

  it('names nobody', () => {
    expect(buildIcs(input)).not.toMatch(/ORGANIZER|ATTENDEE|CONTACT|mailto/i)
  })
})
