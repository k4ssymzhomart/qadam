import { expect, test } from '@playwright/test'
import { seededCodes } from '../fixtures/critical'
import { createSchool, dropSchools, join } from '../fixtures/moderation'
import { enter } from '../fixtures/scan'

// P7 §9.3 · N6, docs/03 §18.6, §18.9: the pages a guest may open and a search engine may not show. What was true before P7
// (robots.txt, the sitemap, the three indexed pages, the headers without a session) is in ../seo.spec.ts. An answer of the
// server is the same for every browser, so this runs once, in Desktop Chrome.
test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'request-level checks run once')
test.afterEach(dropSchools)

test('no page with a certificate, a coupon or a form of ours is found through a search engine', async ({ page }) => {
  const { code, token } = await seededCodes()
  for (const path of ['/explore', '/verify', `/verify/${code}`, '/go/launch', `/coupon/${token}`, '/login', '/signup'])
    await test.step(path, async () => {
      const response = await page.goto(path)
      expect(response!.status()).toBe(200)
      expect(response!.headers()['x-robots-tag']).toBe('noindex, nofollow')
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^noindex, nofollow/)
    })
})

test('the page with a personal QR is kept nowhere and tells no other site its address', async ({ page }) => {
  await enter(page, await join(await createSchool()))
  const response = await page.goto('/me/qr')
  await expect(page.getByTestId('participant-qr')).toBeVisible()
  expect(response!.headers()).toMatchObject({
    'referrer-policy': 'no-referrer',
    'cache-control': 'private, no-store', // of a build: `next dev` puts its own in the place of it
  })
})
