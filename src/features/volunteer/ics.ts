// «Добавить в календарь»: one event as an .ics file (RFC 5545). No organiser and no participants (N6, N9).
import { brand } from '@/config/brand'
import { toMs, type Instant } from '@/lib/almaty'

export type IcsEvent = {
  id: string
  title: string
  startsAt: Instant
  endsAt: Instant
  location: string | null
  /** The page of the action, never the meeting link: calendars are shared and synced */
  url: string
  now: Date
}

/** 20261219T050000Z */
const utc = (value: Instant) => new Date(toMs(value)).toISOString().replace(/[-:]|\.\d{3}/g, '')

const escapeText = (text: string) =>
  text
    .trim()
    .replace(/[\\;,]/g, '\\$&')
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(/\p{Cc}/gu, ''))
    .join('\\n')

/** At most 75 bytes a line; the next one starts with a space. Cyrillic letters take two bytes. */
function fold(line: string): string {
  const encoder = new TextEncoder()
  const lines = ['']
  let bytes = 0
  for (const char of line) {
    const size = encoder.encode(char).length
    if (bytes + size > 75) {
      lines.push(' ')
      bytes = 1
    }
    lines[lines.length - 1] += char
    bytes += size
  }
  return lines.join('\r\n')
}

export function buildIcs({ id, title, startsAt, endsAt, location, url, now }: IcsEvent): string {
  const link = new URL(url)
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${brand.name}//Volunteering//RU`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${id}@${link.host}`,
    `DTSTAMP:${utc(now)}`,
    `DTSTART:${utc(startsAt)}`,
    `DTEND:${utc(endsAt)}`,
    `SUMMARY:${escapeText(title)}`,
    ...(location?.trim() ? [`LOCATION:${escapeText(location)}`] : []),
    `URL:${link.href}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .map((line) => `${fold(line)}\r\n`)
    .join('')
}
