import { mkdirSync } from 'node:fs'
import { test, type Page } from '@playwright/test'
import { signIn, signInAs } from './fixtures/sign-in'
import {
  account,
  createConfirmedUser,
  createInvite,
  createStudent,
  createTeacher,
  SCHOOL_CODE,
  seeded,
} from './fixtures/users'
import { BASE_URL, closeMedals, hydrated } from './helpers'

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

  test('inside Instagram', async ({ browser }) => {
    const page = await browser.newPage({
      baseURL: BASE_URL,
      viewport: { width: 390, height: 844 },
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 Instagram 350.0.0.0',
    })
    await page.goto('/')
    await hydrated(page)
    await page.getByTestId('inapp-sheet').waitFor()
    await shot(page, 'inapp-sheet', [SIZES[0]])
    await page.close()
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

  // The seeded people, so the pages look the way a school would see them: run `pnpm db:reset` first.
  const PHONE_AND_DESKTOP = [SIZES[0], SIZES[2]]
  test('profile and settings', async ({ page, browser }) => {
    await signIn(page, account('aru@binom.test'))
    await page.goto('/me')
    await hydrated(page)
    await closeMedals(page)
    await shot(page, 'me-student')
    await page.getByTestId('me-avatar').click()
    await shot(page, 'me-avatar', PHONE_AND_DESKTOP)
    await page.goto('/me/settings')
    await hydrated(page)
    await shot(page, 'settings-student')
    const teacher = await signInAs(browser, account('g.serikovna@binom.test'), '/me')
    await shot(teacher, 'me-teacher', PHONE_AND_DESKTOP)
    await teacher.goto('/me/settings')
    await hydrated(teacher)
    await teacher.getByTestId('settings-teacher-card').getByRole('button').click()
    await shot(teacher, 'settings-teacher-card', PHONE_AND_DESKTOP)
  })

  test('school hub', async ({ page }) => {
    await (await seeded('dana@binom.test')).rpc('request_guardian_consent') // somebody in the consent queue
    await signIn(page, account('zavuch@binom.test'))
    await shot(page, 'school-inbox', PHONE_AND_DESKTOP)
    for (const view of ['students', 'teachers', 'coordinators']) {
      await page.goto(`/teacher/school?view=${view}`)
      await hydrated(page)
      await shot(page, `school-${view}`)
    }
    await page.getByTestId('grant-open').click()
    await shot(page, 'school-grant', PHONE_AND_DESKTOP)
    await page.goto('/teacher/school?view=students')
    await hydrated(page)
    await page.getByTestId('school-consent-open').first().click()
    await shot(page, 'school-consent', PHONE_AND_DESKTOP)
    await page.keyboard.press('Escape')
    await page.getByTestId('school-directory-row').filter({ hasText: 'Тимур' }).getByRole('button').click()
    await page.getByTestId('student-grants').getByTestId('grant-row').first().waitFor()
    await shot(page, 'school-student', PHONE_AND_DESKTOP)
  })

  test('admin', async ({ page }) => {
    await signIn(page, account('admin@qadam.test'))
    await shot(page, 'admin')
    await page.goto('/admin/schools')
    await hydrated(page)
    await shot(page, 'admin-schools')
    await page.getByTestId('admin-school-open').click()
    await shot(page, 'admin-school-form', PHONE_AND_DESKTOP)
    await page.goto('/admin/schools')
    await page.getByTestId('admin-school-row').first().getByRole('link').click()
    await page.getByTestId('admin-school').waitFor()
    await shot(page, 'admin-school')
    await page.goto('/admin/invites')
    await hydrated(page)
    await shot(page, 'admin-invites')
    await page.getByTestId('admin-invite-create').click()
    await page.getByTestId('invite-institution').fill('Назарбаев Университет')
    await page.getByTestId('admin-invite-save').click()
    await page.getByTestId('admin-invite-code').waitFor()
    await shot(page, 'admin-invite-code', PHONE_AND_DESKTOP)
  })
})
