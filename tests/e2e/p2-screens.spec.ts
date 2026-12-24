import { mkdirSync } from 'node:fs'
import { test, type Page } from '@playwright/test'
import { signIn } from './fixtures/sign-in'
import { createConfirmedUser, createInvite, createStudent, createTeacher, SCHOOL_CODE } from './fixtures/users'
import { hydrated } from './helpers'

// @screens (run on demand: SCREENS=1 pnpm test:e2e p2-screens): sign-in and onboarding in docs/screens/P2/.
const DIR = 'docs/screens/P2'
const SIZES = [
  [390, 844],
  [768, 1024],
  [1440, 900],
] as const

async function shot(page: Page, name: string, sizes: readonly (readonly [number, number])[] = SIZES) {
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    // The pictures on screen, not 'networkidle': a prefetch that answers 404 never counts as finished there.
    await page.waitForFunction(
      () => [...document.images].every((i) => (i.complete && i.naturalWidth > 0) || !i.checkVisibility()),
      undefined,
      { timeout: 5_000 },
    )
    await page.screenshot({ path: `${DIR}/${name}-${width}.png`, fullPage: true, animations: 'disabled' })
  }
  await page.setViewportSize({ width: 390, height: 844 })
}

test.describe('@screens P2', () => {
  test.beforeAll(() => mkdirSync(DIR, { recursive: true }))
  test.beforeEach(async ({ page, browserName, isMobile }) => {
    test.skip(browserName !== 'chromium' || isMobile, 'Desktop Chrome renders the set')
    test.setTimeout(60_000)
    await page.setViewportSize({ width: 390, height: 844 })
  })

  test('signed out', async ({ page }) => {
    for (const [name, url] of [
      ['login', '/login?next=%2Fhome'],
      ['login-reset', '/login?view=reset'],
      ['login-expired', '/login?error=confirm_link'],
      ['signup-role', '/signup'],
      ['signup', '/signup?role=student'],
      ['signup-invite', '/signup?role=committee'],
      ['explore', '/explore'],
    ] as const) {
      await page.goto(url)
      await hydrated(page)
      await shot(page, name)
    }
    await page.goto('/')
    await hydrated(page)
    await page.getByTestId('portal-email').fill(`shots-${Date.now()}@example.test`)
    await page.getByTestId('portal-get-code').click()
    await page.getByTestId('portal-code-step').waitFor()
    await shot(page, 'portal-code')
  })

  test('student', async ({ page }) => {
    await signIn(page, await createConfirmedUser(), '?role=student')
    await page.getByTestId('onb-next').click()
    await shot(page, 'onb-1-error', [SIZES[0]])
    await page.getByTestId('onb-first-name').fill('Аружан')
    await page.getByTestId('onb-last-name').fill('Сейткали')
    await page.getByTestId('onb-consent').check()
    await shot(page, 'onb-1')
    await page.getByTestId('onb-next').click()
    await page.getByTestId('onb-step-2').waitFor()
    await shot(page, 'onb-2')
    await page.getByTestId('onb-skip').click()
    await page.getByTestId('onb-grade-10').check({ force: true })
    await shot(page, 'onb-3')
    await page.getByTestId('onb-next').click()
    await page.getByTestId('onb-interest-ecology').click()
    await shot(page, 'onb-4')
    await page.getByTestId('onb-next').click()
    await page.getByTestId('onb-step-5').waitFor()
    await shot(page, 'onb-5')
    await page.getByTestId('onb-next').click()
    await page.getByTestId('onb-step-6').waitFor()
    await shot(page, 'onb-6')
    await page.getByTestId('onb-next').click()
    await page.getByTestId('onb-done').waitFor()
    await shot(page, 'onb-done')
    await page.getByTestId('onb-open-feed').click()
    await page.getByTestId('student-home').waitFor()
    await shot(page, 'home-unconfirmed')
    await page.getByTestId('home-cta').click()
    await page.getByTestId('confirm-school-code').fill(SCHOOL_CODE)
    await shot(page, 'home-sheet')
  })

  test('other roles', async ({ page, browser }) => {
    const as = async (user: Awaited<ReturnType<typeof createConfirmedUser>>, query = '') => {
      const p = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' })
      await signIn(p, user, query)
      return p
    }
    const pending = await as(await createTeacher())
    await pending.getByTestId('teacher-pending').waitFor()
    await shot(pending, 'teacher-pending')
    await pending.goto('/admin')
    await shot(pending, 'no-access')
    const rejected = await as(await createTeacher('rejected', 'Нет в списке учителей'))
    await rejected.getByTestId('teacher-rejected').waitFor()
    await shot(rejected, 'teacher-rejected')
    const verified = await as(await createTeacher('verified'))
    await verified.getByTestId('teacher-inbox').waitFor()
    await shot(verified, 'teacher-inbox')

    const code = await createInvite('Назарбаев Университет')
    const committee = await as(await createConfirmedUser(), '?role=committee')
    await committee.getByTestId('onb-invite-code').fill(code)
    await committee.getByTestId('onb-institution').waitFor()
    await shot(committee, 'committee-1')
    await committee.getByTestId('onb-next').click()
    await committee.getByTestId('onb-last-name').fill('Абенова')
    await committee.getByTestId('onb-first-name').fill('Динара')
    await committee.getByTestId('onb-next').click()
    await committee.getByTestId('onb-step-3').waitFor()
    await shot(committee, 'committee-3')
    await committee.getByTestId('onb-next').click()
    await committee.getByTestId('onb-step-4').waitFor()
    await shot(committee, 'committee-4')

    await signIn(page, await createStudent())
    await page.getByTestId('student-home').waitFor()
    await shot(page, 'home')
  })
})
