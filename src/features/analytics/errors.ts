// Errors of the server as events (P7 §5.10, P7-S20). The pattern of the route, the kind and Next's number of the error:
// never the address, the message or the stack, which may hold a name, a code or a token and which Next has logged already.
import 'server-only'
import type { Instrumentation } from 'next'
import { atMost } from './limit'
import { filePattern } from './route-pattern'
import { trackNow } from './track'

type Context = Pick<Parameters<Instrumentation.onRequestError>[2], 'routePath' | 'routeType'>

/** Per instance. A page that fails for everybody shows after a few of them; the rest is only logged. */
const mayStore = atMost(30, 60_000)

/**
 * React's words for somebody who went on before the page was complete. Nothing has failed, and on slow phones it happens all
 * the time. Next leaves out its own errors of this kind, but not these.
 */
const VISITOR_LEFT = /^The destination stream (errored while writing data|closed early)\.$/

const read = (error: unknown, key: 'message' | 'digest') =>
  typeof error === 'object' && error !== null && key in error
    ? String((error as { [name: string]: unknown })[key])
    : undefined

/**
 * Next waits for this in a route handler, but not while a page is rendered: then the instance may be put to sleep with the
 * answer. This is the place where `after()` finds the same `waitUntil` (Next docs, `after` › serverless platforms).
 */
function keepAwake(work: Promise<void>): void {
  type RequestContext = { get(): { waitUntil?: (work: Promise<unknown>) => void } | undefined }
  const context = (globalThis as { [key: symbol]: RequestContext | undefined })[Symbol.for('@next/request-context')]
  context?.get()?.waitUntil?.(work)
}

export async function recordServerError(error: unknown, { routePath, routeType }: Context): Promise<void> {
  if (VISITOR_LEFT.test(read(error, 'message') ?? '')) return
  const event = { route: filePattern(routePath), route_type: routeType, digest: read(error, 'digest') }
  if (!mayStore()) return console.error({ scope: 'server_error', ...event })
  const stored = trackNow('server_error', event)
  keepAwake(stored)
  await stored
}
