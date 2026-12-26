import { expect, test } from '@playwright/test'
import { hydrated } from './helpers'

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
  await hydrated(page) // `/` forgets the last person first (US-PRIV-07)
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
  // the tile and the cloud come from the precache (docs/02 §7.33)
  await expect
    .poll(() => page.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0)))
    .toBe(true)
  expect(
    await page.evaluate(async () => {
      const questions = ['document', 'envelope', 'hourglass', 'trash'].map((name) => `/art/${name}.webp`)
      const urls = ['/art/cloud.webp', '/brand/qadam-reps-tile.svg', '/brand/qadam-mark.svg', ...questions]
      return Promise.all(
        urls.map((u) =>
          fetch(u).then(
            (r) => r.ok,
            () => false,
          ),
        ),
      )
    }),
  ).toEqual(Array(7).fill(true))
  await page.getByTestId('offline-show-qr').click()
  const qr = page.getByTestId('offline-card').locator('img')
  await expect(qr).toBeVisible()
  expect(await qr.evaluate((i: HTMLImageElement) => i.naturalWidth > 0)).toBe(true)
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

test('offline: a stored QR that carries markup never runs it', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await hydrated(page) // `/` forgets the last person first (US-PRIV-07)
  await page.evaluate(() =>
    localStorage.setItem(
      'qadam:qr:v1',
      JSON.stringify({
        payload: 'x',
        display_name: 'Аружан С.',
        qr_svg:
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="window.__pwned=1">' +
          '<image href="/missing.png" onerror="window.__pwned=2"/><rect width="10" height="10"/></svg>',
      }),
    ),
  )
  await context.setOffline(true)
  await page.goto('/explore')
  await page.getByTestId('offline-show-qr').click()
  await expect(page.getByTestId('offline-card')).toBeVisible()
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => (window as Window & { __pwned?: number }).__pwned)).toBeUndefined()
  await context.setOffline(false)
})
