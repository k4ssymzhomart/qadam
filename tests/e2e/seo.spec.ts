import { expect, test } from '@playwright/test'

/** The three pages a search engine may show, and what it need not ask for (docs/03 §18.6) */
const INDEXED = ['/', '/privacy', '/terms']
const DISALLOWED = [
  '/home',
  '/volunteer',
  '/projects',
  '/teams',
  '/hackathons',
  '/me',
  '/notifications',
  '/search',
  '/scan',
  '/onboarding',
  '/teacher',
  '/committee',
  '/admin',
  '/api/',
]

// P1-S5, P7 §9.3 · N6 baseline (docs/03 §18.6, §18.9). Request-level checks run once, in Desktop Chrome. The pages for guests
// with something personal in them are in p7/seo.spec.ts.
test.describe('indexing and private headers', () => {
  test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'request-level checks run once')

  test('X-Robots-Tag is absent on the three indexable pages and present elsewhere', async ({ request }) => {
    for (const path of INDEXED) {
      const res = await request.get(path)
      expect(res.headers()['x-robots-tag'], path).toBeUndefined()
    }
    for (const path of ['/explore', '/dev/ui']) {
      const res = await request.get(path)
      expect(res.headers()['x-robots-tag'], path).toBe('noindex, nofollow')
    }
  })

  test('/me/qr sends signed-out visitors to /login without a referrer or cache', async ({ request }) => {
    const res = await request.get('/me/qr', { maxRedirects: 0 })
    expect(res.status()).toBe(307)
    expect(res.headers()['location']).toMatch(/\/login\?next=%2Fme%2Fqr$/)
    expect(res.headers()['referrer-policy']).toBe('no-referrer')
    expect(res.headers()['cache-control']).toContain('private')
    expect(res.headers()['cache-control']).toContain('no-store')
  })

  test('/coupon/<token> (public, no redirect) carries the same two headers', async ({ request }) => {
    const res = await request.get('/coupon/x', { maxRedirects: 0 })
    expect(res.headers()['referrer-policy']).toBe('no-referrer')
    expect(res.headers()['cache-control']).toContain('private')
    expect(res.headers()['cache-control']).toContain('no-store')
  })

  test('the service worker is never cached', async ({ request }) => {
    const res = await request.get('/sw.js')
    expect(res.headers()['cache-control']).toBe('no-cache, no-store, must-revalidate')
    expect(res.headers()['content-type']).toContain('application/javascript')
  })

  test('robots.txt disallows the app routes and nothing else; sitemap.xml lists three pages', async ({ request }) => {
    const robots = await (await request.get('/robots.txt')).text()
    const said = (rule: string) =>
      robots
        .split('\n')
        .filter((line) => line.startsWith(`${rule}: `))
        .map((line) => line.slice(rule.length + 2))
    expect(said('User-Agent')).toEqual(['*'])
    expect(said('Allow')).toEqual(['/'])
    expect(said('Disallow')).toEqual(DISALLOWED) // not /explore, /verify, /go or /coupon: their «noindex» has to be read
    const [sitemapUrl, ...more] = said('Sitemap')
    expect(more).toEqual([])
    const { origin, pathname } = new URL(sitemapUrl!)
    expect(pathname).toBe('/sitemap.xml')
    const sitemap = await (await request.get('/sitemap.xml')).text()
    const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => new URL(url!))
    expect(listed.map((url) => url.pathname)).toEqual(INDEXED)
    expect(new Set(listed.map((url) => url.origin))).toEqual(new Set([origin]))
  })

  test('meta robots: index on the three pages, noindex on a 404', async ({ page }) => {
    for (const path of INDEXED) {
      await page.goto(path)
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^index, follow/)
    }
    // below a public prefix: any other unknown path asks a signed-out visitor to sign in first (docs/03 §5.12)
    const res = await page.goto('/explore/no-such-page')
    expect(res?.status()).toBe(404)
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content', /noindex/)
  })
})
