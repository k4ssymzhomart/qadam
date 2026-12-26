import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The proxy when nobody is signed in: pages go to /login, Server Actions go through to their own check.
let claims: { sub: string } | null = null
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({ auth: { getClaims: async () => ({ data: claims ? { claims } : null }) } }),
}))
let page: string | null = null
vi.mock('next/headers', () => ({ headers: async () => new Headers(page === null ? {} : { 'x-qadam-page': page }) }))

const { updateSession } = await import('@/lib/supabase/proxy')
const { loginHref } = await import('@/lib/auth/login-href')

const ACTION = { 'next-action': '40af' }
const visit = (path: string, init: { method?: string; headers?: Record<string, string> } = {}) =>
  updateSession(new NextRequest(`https://qadam.test${path}`, init))
const passed = (response: Response) => response.headers.get('x-middleware-next') === '1'

beforeEach(() => {
  claims = null
})

describe('signed out', () => {
  it('a page asks for sign-in and names the way back', async () => {
    const response = await visit('/me/settings?section=privacy')
    expect(response.headers.get('location')).toBe('https://qadam.test/login?next=%2Fme%2Fsettings%3Fsection%3Dprivacy')
  })
  it('no browser keeps the redirect: «back» after the sign-in would run in circles', async () => {
    for (const path of ['/home', '/me/settings', '/admin'])
      expect((await visit(path)).headers.get('cache-control'), path).toBe('private, no-store')
    expect((await visit('/home')).headers.get('referrer-policy')).toBeNull()
    expect((await visit('/me/settings')).headers.get('referrer-policy')).toBe('no-referrer')
  })
  it('a Server Action reaches its own check instead of a redirect the page cannot read', async () => {
    const response = await visit('/me/settings', { method: 'POST', headers: ACTION })
    expect(passed(response)).toBe(true)
    expect(response.headers.get('location')).toBeNull()
  })
  it.each([
    ['a form posted without scripts', { method: 'POST' }],
    ['a page request with a forged header', { headers: ACTION }],
    ['another method with a forged header', { method: 'PUT', headers: ACTION }],
  ])('%s is still redirected', async (_, init) => {
    const response = await visit('/admin', init)
    expect(passed(response)).toBe(false)
    expect(response.headers.get('location')).toContain('/login?next=%2Fadmin')
  })
})

describe('the way back after a session that ended', () => {
  it('hands the page’s path to the action, never the query or what the browser claims', async () => {
    const forged = { ...ACTION, 'x-qadam-page': '//evil.test' }
    const response = await visit('/teacher/school?view=students', { method: 'POST', headers: forged })
    expect(response.headers.get('x-middleware-request-x-qadam-page')).toBe('/teacher/school')
  })
  it.each([
    ['/me/settings', '/login?next=%2Fme%2Fsettings'],
    ['/', '/login'],
    [null, '/login'],
    ['//evil.test', '/login'],
    // What the header holds when Next hands an action on to another of its routes: no address
    ['/projects/[id]/edit', '/login'],
  ])('%j → %s', async (path, href) => {
    page = path
    expect(await loginHref()).toBe(href)
  })
})
