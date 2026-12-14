import { expect, test } from '@playwright/test'

// P1-S7 · U1. Chromium only: service workers and context.setOffline behave as in Chrome.
test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium only')

test('the manifest matches P1-S7', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest).toMatchObject({
    name: 'Qadam',
    short_name: 'Qadam',
    start_url: '/',
    display: 'standalone',
    background_color: '#5B52FF',
    theme_color: '#FFFFFF',
  })
  expect(manifest.icons.map((i: { src: string }) => i.src)).toEqual([
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/icon-maskable-512.png',
  ])
  expect(manifest.shortcuts.map((s: { url: string }) => s.url)).toEqual(['/me/qr', '/scan'])
})

test('offline: the static page answers from the service worker and shows the saved QR', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  expect(await page.evaluate(async () => Boolean(await caches.match('/offline.html')))).toBe(true)

  await page.evaluate(() =>
    localStorage.setItem(
      'qadam:qr:v1',
      JSON.stringify({
        payload: 'x',
        display_name: 'Аружан С.',
        qr_svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>',
      }),
    ),
  )
  await context.setOffline(true)
  const res = await page.goto('/explore')
  expect(res?.fromServiceWorker()).toBe(true)
  await expect(page.getByTestId('offline-title')).toBeVisible()
  await expect(page.getByTestId('offline-show-coupon')).toHaveCount(0)
  await page.getByTestId('offline-show-qr').click()
  await expect(page.getByTestId('offline-card').locator('svg')).toBeVisible()
  await context.setOffline(false)

  const cached = await page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await caches.keys()) {
      const cache = await caches.open(name)
      for (const req of await cache.keys()) urls.push(req.url)
    }
    return urls
  })
  expect(cached.length).toBeGreaterThan(0)
  expect(cached.filter((u) => /\/api\/|\/auth\/|_rsc/.test(u))).toEqual([])
})
