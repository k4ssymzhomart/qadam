import { mkdirSync } from 'node:fs'
import { test, type Page } from '@playwright/test'
import { BASE_URL, hydrated } from './helpers'

// @screens (run on demand: SCREENS=1 pnpm test:e2e): the Day-1 mock-up set in docs/screens/P1/ (P1 §9.3, D1).
const DIR = 'docs/screens/P1'

async function shot(page: Page, name: string, url: string, width: number, height: number, locale = 'ru') {
  await page.context().addCookies([{ name: 'NEXT_LOCALE', value: locale, url: BASE_URL }])
  await page.setViewportSize({ width, height })
  await page.goto(url)
  await hydrated(page)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage: true, animations: 'disabled' })
}

test.describe('@screens', () => {
  test.beforeAll(() => mkdirSync(DIR, { recursive: true }))

  test('portal, shells, gallery, art and type', async ({ page, browserName, isMobile }) => {
    test.skip(browserName !== 'chromium' || isMobile, 'Desktop Chrome renders the set')
    test.setTimeout(180_000)
    await shot(page, 'portal-390-ru', '/', 390, 844)
    await shot(page, 'portal-390-kk', '/', 390, 844, 'kk')
    await shot(page, 'portal-390-en', '/', 390, 844, 'en')
    await shot(page, 'portal-768-ru', '/', 768, 1024)
    await shot(page, 'portal-1440-ru', '/', 1440, 900)
    await shot(page, 'shell-student-390', '/dev/ui/shells?role=student&path=/home', 390, 844)
    await shot(page, 'shell-teacher-1440', '/dev/ui/shells?role=teacher&path=/teacher/reviews', 1440, 900)
    await shot(page, 'shell-school-admin-1440', '/dev/ui/shells?role=school_admin&path=/teacher/school', 1440, 900)
    await shot(page, 'shell-committee-390', '/dev/ui/shells?role=committee&path=/committee', 390, 844)
    await shot(page, 'shell-admin-1440', '/dev/ui/shells?role=admin&path=/admin', 1440, 900)
    await shot(page, 'gallery-1440', '/dev/ui', 1440, 900)
    await shot(page, 'art-sheet', '/dev/ui/art', 1440, 900)
    await shot(page, 'type-kk-glyphs', '/dev/ui/type', 1440, 900)
    await shot(page, 'privacy-390', '/privacy', 390, 844)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/offline.html')
    await page.screenshot({ path: `${DIR}/offline-390.png`, fullPage: true })
  })

  test('iOS install sheet', async ({ page, browserName }) => {
    test.skip(browserName !== 'webkit', 'iPhone 14 renders it')
    await page.goto('/dev/ui')
    await hydrated(page)
    await page.getByTestId('install-prompt').getByTestId('install-action').click()
    await page.getByTestId('install-ios-sheet').waitFor()
    await page.screenshot({ path: `${DIR}/install-ios-390.png`, animations: 'disabled' })
  })
})
