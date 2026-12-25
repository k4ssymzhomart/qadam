// Client-safe helpers for ActivityPing. This module ships to the browser, so it imports nothing from Node.

/** The calendar day in Asia/Almaty as YYYY-MM-DD (en-CA formats ISO-style). */
export const almatyDay = (at: Date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Almaty',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at)

/** ActivityPing fires once per Almaty day per browser. */
export const shouldPing = (stored: string | null, today: string) => stored !== today
