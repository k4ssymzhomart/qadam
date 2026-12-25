import { expect, test } from '@playwright/test'
import { BASE_URL, hydrated, overflows, ROLES, SAMPLE } from './helpers'

// P1 §9.3: real KK must never overflow (hard failures); the pseudo-locale (+30 %) is recorded, not enforced.
test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'runs once, in Desktop Chrome')

const WIDTHS = [320, 390, 768, 1440]
const PAGES = [
  '/',
  '/login',
  '/login?view=reset',
  '/signup',
  '/signup?role=student',
  '/signup?role=committee',
  '/explore',
  '/dev/ui',
  ...ROLES.map((r) => `/dev/ui/shells?role=${r}&path=${encodeURIComponent(SAMPLE[r].path)}`),
]

test('real Kazakh fits at 320, 390, 768 and 1440', async ({ page, context }) => {
  await context.addCookies([{ name: 'NEXT_LOCALE', value: 'kk', url: BASE_URL }])
  const problems: string[] = []
  for (const path of PAGES) {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(path)
      await hydrated(page)
      for (const p of await overflows(page)) problems.push(`${path} @${width}: ${p}`)
    }
  }
  expect(problems).toEqual([])
})

test('pseudo-locale (+30 %): results are recorded', async ({ page, context }, testInfo) => {
  await context.addCookies([{ name: 'qadam_pseudo', value: '1', url: BASE_URL }])
  const problems: string[] = []
  for (const path of PAGES) {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(path)
      await hydrated(page)
      for (const p of await overflows(page)) problems.push(`${path} @${width}: ${p}`)
    }
  }
  await testInfo.attach('pseudo-overflow.txt', { body: problems.join('\n') || 'none', contentType: 'text/plain' })
  console.log(`pseudo-locale overflow: ${problems.length ? problems.join(' | ') : 'none'}`)
})
