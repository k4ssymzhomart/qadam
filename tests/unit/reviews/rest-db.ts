import { createClient } from '@supabase/supabase-js'
import { vi } from 'vitest'
import type { Database } from '@/lib/supabase/types'

// The real Supabase client with a network that the test plays: a call is what PostgREST would get, so a wrong filter, a missing
// order or a second page shows here. Which rows a person may read is the matter of RLS and of the functions (pgTAP).
export type Call = {
  /** A table or `rpc/<function>` */
  to: string
  method: string
  /** `status` → `eq.submitted`, also `select` and `order`; two filters on one column: `gte.1 lt.9` */
  query: Record<string, string>
  /** What a write or a function gets */
  body: unknown
}
export type Reply = { rows?: unknown; count?: number; error?: { code: string; message: string } }
type Replies = Record<string, Reply | ((call: Call) => Reply | undefined) | undefined>

export const refused = (message: string, code = 'P0001'): Reply => ({ error: { code, message } })

export function restDb() {
  const calls: Call[] = []
  const reply = vi.fn<(call: Call) => Reply | undefined>()
  let open: Promise<void> = Promise.resolve()
  const network = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    init.signal?.throwIfAborted()
    const url = new URL(String(input))
    const call: Call = {
      to: url.pathname.replace('/rest/v1/', ''),
      method: init.method ?? 'GET',
      query: Object.fromEntries(
        [...url.searchParams.keys()].map((key) => [key, url.searchParams.getAll(key).join(' ')]),
      ),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    }
    calls.push(call)
    await open
    init.signal?.throwIfAborted()
    const { rows = [], count, error } = reply(call) ?? {}
    // An answer to HEAD has no body, whatever happened
    const body = (value: unknown) => (call.method === 'HEAD' ? null : JSON.stringify(value))
    if (error) return new Response(body(error), { status: 400 })
    const total = count ?? (Array.isArray(rows) ? rows.length : 1)
    return new Response(body(rows), { status: 200, headers: { 'content-range': `0-0/${total}` } })
  }
  return {
    calls,
    reply,
    client: createClient<Database>('http://db.test', 'publishable', {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: network },
    }),
    /** By table or `rpc/<function>`; nobody described it: no rows. */
    answers: (replies: Replies) =>
      reply.mockImplementation((call) => {
        const found = replies[call.to]
        return typeof found === 'function' ? found(call) : found
      }),
    to: (name: string) => calls.filter((call) => call.to === name),
    /** Nobody gets an answer until the returned function is called. */
    hold: () => {
      const { promise, resolve } = Promise.withResolvers<void>()
      open = promise
      return resolve
    },
    writes: () => calls.filter(({ to, method }) => to.startsWith('rpc/') || (method !== 'GET' && method !== 'HEAD')),
  }
}
