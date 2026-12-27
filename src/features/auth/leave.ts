import { clearOfflineCaches } from '@/components/pwa/offline-storage'

/**
 * A full load, not a router push: nothing of the signed-out person stays in the page's memory (US-AUTH-12). The action
 * that awaits it stays pending until the page is gone: the answer of a sign-out also carries this page rendered again
 * without a session, which is a redirect to /login, and Safari would follow that one first. It never settles: after a
 * load that was stopped, Safari has only half of that answer, and React would show the error page. The load is tried again
 * instead.
 */
export function leave(to: '/' | '/login?error=sign_out_partial' | `/go/${string}` = '/'): Promise<never> {
  clearOfflineCaches()
  const go = () => window.location.assign(to)
  go()
  return new Promise(() => setTimeout(go, 20_000))
}
