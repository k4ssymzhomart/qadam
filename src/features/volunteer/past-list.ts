// «Прошедшие» on /teacher/initiatives grows by whole pages; how many rows it shows is in the address, `?n=`.
export const PAST_PAGE = 50
/** What one answer of the database holds */
const PAST_MAX = 1000

export function parsePast(value: string | string[] | undefined): number {
  const wanted = typeof value === 'string' && /^\d{1,6}$/.test(value) ? Number(value) : 0
  return Math.min(Math.max(Math.ceil(wanted / PAST_PAGE), 1) * PAST_PAGE, PAST_MAX)
}
