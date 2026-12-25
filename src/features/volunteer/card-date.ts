// Dates and hours of the live preview (docs/02 §7.19). Browsers format Kazakh dates in their own way (§8.4), so the
// server sends the words and their order (`cardWords`), and only the numbers are filled in while somebody types.

export type CardWords = {
  /** Sunday first, as `getUTCDay` counts */
  weekdays: string[]
  months: string[]
  /** «{w}, {d} {m}, {t}» */
  pattern: string
  /** «2,5» or "2.5" */
  decimal: string
}

/** '2026-12-14' and '10:00' → «пн, 14 дек., 10:00»; without a time the line ends with the day. null = no date yet. */
export function cardDateLabel(words: CardWords, date: string, time: string): string | null {
  const day = new Date(`${date}T00:00:00Z`)
  if (!date || Number.isNaN(day.getTime())) return null
  const parts: Record<string, string> = {
    w: words.weekdays[day.getUTCDay()]!,
    d: String(day.getUTCDate()),
    m: words.months[day.getUTCMonth()]!,
    t: time,
  }
  const pattern = time ? words.pattern : words.pattern.replace(/,? ?\{t\}/, '')
  return pattern.replace(/\{(\w)\}/g, (_, key: string) => parts[key] ?? '')
}

export const cardHoursLabel = (words: CardWords, hours: number) => String(hours).replace('.', words.decimal)
