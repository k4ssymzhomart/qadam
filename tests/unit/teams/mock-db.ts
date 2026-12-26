import { vi } from 'vitest'

// A Supabase client without a database, for the tests of the team and hackathon data: it remembers every query and answers
// what the test tells it to. RLS and the RPCs themselves are covered by pgTAP.
type Failure = { code: string; message: string }
export type Answer = { data?: unknown; error?: Failure | null; count?: number }
export type Query = {
  table: string
  op: 'select' | 'insert' | 'update' | 'delete'
  columns?: string
  values?: unknown
  /** By column: `status` for eq, in and is, `status!` for neq, `created_at>` for gte */
  filters: Record<string, unknown>
}

export const refused = (message: string, code = 'P0001'): Answer => ({ error: { code, message } })

export function mockDb() {
  const queries: Query[] = []
  const answer = vi.fn<(query: Query) => Answer | undefined>()
  const rpc = vi.fn<(name: string, args?: unknown) => Answer | undefined>()
  const full = (given: Answer | undefined) => ({ data: null, error: null, count: null, ...given })

  /** Answers once it is awaited. */
  const from = (table: string) => {
    const query: Query = { table, op: 'select', filters: {} }
    const run = async () => {
      queries.push(query)
      return full(answer(query))
    }
    const start = (op: Query['op']) => (values?: unknown) => {
      query.op = op
      query.values = values
      return chain
    }
    const filter =
      (mark = '') =>
      (column: string, value: unknown) => {
        query.filters[column + mark] = value
        return chain
      }
    const chain = {
      select: (columns: string) => {
        if (query.op === 'select') query.columns = columns
        return chain
      },
      insert: start('insert'),
      update: start('update'),
      delete: start('delete'),
      eq: filter(),
      in: filter(),
      is: filter(),
      neq: filter('!'),
      gte: filter('>'),
      order: () => chain,
      limit: () => chain,
      maybeSingle: run,
      single: run,
      then: (done: (value: unknown) => unknown, fail: (e: unknown) => unknown) => run().then(done, fail),
    }
    return chain
  }
  const storage = {
    from: (bucket: string) => ({
      getPublicUrl: (path: string) => ({ data: { publicUrl: `https://files.test/${bucket}/${path}` } }),
      createSignedUrls: async (paths: string[]) => ({
        data: paths.map((path) => ({ path, signedUrl: `https://files.test/${path}?token=1`, error: null })),
        error: null,
      }),
    }),
  }

  return {
    queries,
    answer,
    rpc,
    client: { from, storage, rpc: async (name: string, args?: unknown) => full(rpc(name, args)) },
    writes: () => queries.filter((query) => query.op !== 'select'),
  }
}
