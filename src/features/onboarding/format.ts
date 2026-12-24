/** «Аружан С.»: what classmates see. The database derives the stored name the same way (student_display_name). */
export function shortName(first: string, last: string): string {
  const initial = last.trim().charAt(0).toLocaleUpperCase()
  return [first.trim(), initial && `${initial}.`].filter(Boolean).join(' ')
}

const EDGES = [0, 30, 60, 120, 300]

/** Seconds as a range for analytics, never the exact time: "30-59", "300+". */
export function durationBucket(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  const i = EDGES.findLastIndex((edge) => seconds >= edge)
  const next = EDGES[i + 1]
  return next === undefined ? `${EDGES[i]}+` : `${EDGES[i]}-${next - 1}`
}
