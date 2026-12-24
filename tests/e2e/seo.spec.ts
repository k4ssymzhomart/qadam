import { expect, test } from '@playwright/test'

// P1-S5 · N6 baseline (docs/03 §18.6, §18.9). Request-level checks run once, in Desktop Chrome.
test.describe('indexing and private headers', () => {
  test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'request-level checks run once')

  test('X-Robots-Tag is absent on the three indexable pages and present elsewhere', async ({ request }) => {
    for (const path of ['/', '/privacy', '/terms']) {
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

  test('robots.txt disallows app routes and sitemap.xml lists three pages', async ({ request }) => {
    const robots = await (await request.get('/robots.txt')).text()
    for (const path of ['/home', '/me', '/teacher', '/committee', '/admin', '/api/'])
      expect(robots).toContain(`Disallow: ${path}`)
    for (const path of ['/explore', '/verify', '/go', '/coupon']) expect(robots).not.toContain(`Disallow: ${path}\n`)
    expect(robots).toContain('/sitemap.xml')
    const sitemap = await (await request.get('/sitemap.xml')).text()
    expect(sitemap.match(/<loc>/g)).toHaveLength(3)
    for (const path of ['/privacy', '/terms']) expect(sitemap).toContain(`${path}</loc>`)
  })

  test('meta robots: index on the portal, noindex on a 404', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^index, follow/)
    // below a public prefix: any other unknown path asks a signed-out visitor to sign in first (docs/03 §5.12)
    const res = await page.goto('/explore/no-such-page')
    expect(res?.status()).toBe(404)
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content', /noindex/)
  })
})
