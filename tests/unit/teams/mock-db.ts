import { vi } from 'vitest'

// A Supabase client without a database, for the tests of the team and hackathon data: it remembers every query and answers
// what the test tells it to. RLS and the RPCs themselves are covered by pgTAP; of the grants it knows the one that no type
// check would find (`hackathon_teams`).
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

/** `a, b(c, d(e))` → `a` and `b(c, d(e))` */
const partsOf = (select: string): string[] => {
  let depth = 0
  const parts = ['']
  for (const sign of select) {
    if (sign === '(') depth += 1
    if (sign === ')') depth -= 1
    if (sign === ',' && depth === 0) parts.push('')
    else parts[parts.length - 1] += sign
  }
  return parts.map((part) => part.trim())
}
/** Every column that a select reads, as `table.column`, also those of the rows it embeds */
const columnsOf = (table: string, select: string): string[] =>
  partsOf(select).flatMap((part) => {
    const embedded = /^(?:\w+:)?(\w+)(?:!\w+)*\(([\s\S]*)\)$/.exec(part)
    return embedded ? columnsOf(embedded[1]!, embedded[2]!) : [`${table}.${part}`]
  })
/** All that signed-in people may read of a place in a hackathon (Δ4, G6). The generated types name every column. */
const OPEN = ['id', 'hackathon_id', 'team_id', 'registered_at', 'rank', 'created_at'].map(
  (name) => `hackathon_teams.${name}`,
)
const isClosed = (column: string) => column.startsWith('hackathon_teams.') && !OPEN.includes(column)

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
      if (query.columns && columnsOf(table, query.columns).some(isClosed))
        return full(refused('permission denied for table hackathon_teams', '42501'))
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
