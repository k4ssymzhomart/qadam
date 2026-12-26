// A Supabase client without a database: it remembers what was asked, call by call, and the test says what comes back. RLS and
// the RPCs themselves are covered by pgTAP.
export type Asked = {
  /** Table, or `rpc:name` */ from: string
  args?: unknown
  calls: [name: string, ...args: unknown[]][]
}
export type Answer = { data?: unknown; error?: { code: string; message: string } | null; count?: number | null }

export const refused = (message: string, code = 'P0001'): Answer => ({ error: { code, message } })
/** The arguments of a call, e.g. `callOf(query, 'limit')` → `[50]` */
export const callOf = ({ calls }: Asked, name: string) => calls.find(([one]) => one === name)?.slice(1)

export function mockDb(answer: (asked: Asked) => Answer | Promise<Answer>) {
  const asked: Asked[] = []
  const start = (from: string, args?: unknown) => {
    const query: Asked = { from, args, calls: [] }
    const run = async () => {
      asked.push(query)
      return { data: null, error: null, count: null, ...(await answer(query)) }
    }
    /** Every filter gives the same query back; it runs once it is awaited. */
    const chain: object = new Proxy(
      {},
      {
        get: (_, name: string) =>
          name === 'then'
            ? (done: (value: unknown) => unknown, fail: (error: unknown) => unknown) => run().then(done, fail)
            : (...rest: unknown[]) => {
                query.calls.push([name, ...rest])
                return chain
              },
      },
    )
    return chain
  }
  const storage = {
    from: () => ({
      createSignedUrls: async (paths: string[]) => ({
        data: paths.map((path) => ({ path, signedUrl: `https://files.test/${path}?token=1`, error: null })),
        error: null,
      }),
    }),
  }
  return {
    asked,
    names: () => asked.map(({ from }) => from),
    client: { from: start, rpc: (name: string, args?: unknown) => start(`rpc:${name}`, args), storage },
  }
}
