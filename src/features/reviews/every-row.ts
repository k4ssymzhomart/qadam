import 'server-only'

/** What PostgREST returns at most in one answer (`max_rows`); it does not say that there was more. */
const PAGE = 1000

/** All rows of a query, page after page. It needs an order without ties, or a row could be missed between two pages. */
export async function everyRow<T>(
  scope: string,
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { code: string } | null }>,
): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1)
    if (error) throw new Error(`${scope}: ${error.code}`)
    rows.push(...data!)
    if (data!.length < PAGE) return rows
  }
}
