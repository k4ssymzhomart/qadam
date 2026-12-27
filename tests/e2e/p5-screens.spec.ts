import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { signInAs } from './fixtures/sign-in'
import { account, seeded } from './fixtures/users'
import { hydrated } from './helpers'

// @screens (run on demand, on a fresh seed: pnpm db:reset && SCREENS=1 pnpm test:e2e p5-screens): the demo of P5 §2 with
// the seeded people, in docs/screens/P5/. The first page of the portfolio's PDF is made by hand (sips -s format png).
const DIR = 'docs/screens/P5'
const HEIGHTS = { 390: 844, 768: 1024, 1440: 900 } as const
type Width = keyof typeof HEIGHTS
const PUBLIC_WORK = '50000000-0000-4000-a000-000000000001'
const WAITING_WORK = '50000000-0000-4000-a000-000000000003'
const ARU = '10000000-0000-4000-a000-000000000005'

/** `whole`: as tall as the page, so that the bars stay at its edges; an open sheet is shown as the screen shows it. */
async function shot(page: Page, name: string, width: Width, whole = true) {
  const height = HEIGHTS[width]
  await page.evaluate(() => document.fonts.ready)
  await page.setViewportSize({ width, height })
  // A page arrives in parts: wait until React has put each one in the place of its placeholder
  await page.waitForFunction(() => !document.querySelector('template[id^="B:"], [hidden][id^="S:"]'))
  if (whole) {
    const tall = await page.evaluate(() => document.documentElement.scrollHeight)
    await page.setViewportSize({ width, height: Math.max(height, tall) })
  }
  await page.waitForFunction(
    () => [...document.images].every((i) => (i.complete && i.naturalWidth > 0) || !i.checkVisibility()),
    undefined,
    { timeout: 5_000 },
  )
  await page.screenshot({ path: `${DIR}/${name}-${width}.png`, animations: 'disabled' })
  await page.setViewportSize({ width, height })
}

test.describe('@screens P5', () => {
  test.beforeAll(() => mkdirSync(DIR, { recursive: true }))

  test('the demo of phase 5', async ({ browser, browserName, isMobile }) => {
    test.skip(browserName !== 'chromium' || isMobile, 'Desktop Chrome renders the set')
    test.setTimeout(180_000)
    const as = async (email: string, path: string, width: Width = 390) => {
      const page = await signInAs(browser, account(email), path)
      await page.setViewportSize({ width, height: HEIGHTS[width] })
      return page
    }
    const open = async (page: Page, path: string, testId: string, width: Width = 390) => {
      await page.setViewportSize({ width, height: HEIGHTS[width] })
      await page.goto(path)
      await hydrated(page)
      await page.getByTestId(testId).filter({ visible: true }).first().waitFor()
    }

    // What the seed leaves empty: a complaint that waits
    const complaint = await (await seeded('dana@binom.test')).from('reports').insert({
      target_type: 'work',
      target_id: PUBLIC_WORK,
      reason: 'plagiarism',
      details: 'Похожий текст есть в другой работе.',
    })
    if (complaint.error) throw complaint.error

    const teacher = await as('g.serikovna@binom.test', '/teacher')
    await open(teacher, '/teacher', 'inbox-section-reviews')
    await shot(teacher, 'teacher-inbox', 390)
    await open(teacher, `/teacher/reviews/${WAITING_WORK}`, 'review-accept')
    await shot(teacher, 'teacher-review', 390)
    await teacher.getByTestId('review-accept').filter({ visible: true }).first().click()
    await teacher.getByTestId('review-panel').filter({ visible: true }).first().waitFor()
    await shot(teacher, 'review-panel', 390, false)
    await open(teacher, `/teacher/reviews/${WAITING_WORK}`, 'review-panel', 1440)
    await shot(teacher, 'teacher-review', 1440, false)

    const head = await as('zavuch@binom.test', '/teacher/school?view=reports')
    await open(head, '/teacher/school?view=reports', 'school-report-row')
    await shot(head, 'school-reports', 390)
    await open(head, '/teacher/school?view=stats', 'stat-tile-students', 768)
    await shot(head, 'school-stats', 768)

    const committee = await as('admissions@demo-university.test', '/committee')
    await open(committee, '/committee', 'student-card')
    await shot(committee, 'committee-search', 390)
    const star = committee.getByTestId('student-card-shortlist').filter({ visible: true }).first()
    await star.click()
    await expect(star).toHaveAttribute('aria-pressed', 'true')
    await open(committee, '/committee', 'committee-count', 1440)
    await shot(committee, 'committee-search', 1440, false)
    await open(committee, `/committee/students/${ARU}`, 'portfolio-legal-name')
    await shot(committee, 'committee-student', 390)
    await open(committee, '/committee/shortlist', 'shortlist-export')
    await committee.getByTestId('shortlist-export').filter({ visible: true }).first().click()
    await committee.getByTestId('export-sheet').filter({ visible: true }).first().waitFor()
    await shot(committee, 'shortlist-export', 390, false)

    const aru = await as('aru@binom.test', '/search?q=вода')
    await open(aru, '/search?q=вода', 'search-result')
    await shot(aru, 'search', 390)
    await open(aru, '/me/certificates', 'certificate-card')
    await shot(aru, 'me-certificates', 390)
  })
})
