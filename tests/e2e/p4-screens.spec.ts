import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { signInAs } from './fixtures/sign-in'
import { account } from './fixtures/users'
import { hydrated } from './helpers'

// @screens (run on demand, on a fresh seed: pnpm db:reset && SCREENS=1 pnpm test:e2e p4-screens): the demo of P4 §2 with
// the seeded people, in docs/screens/P4/. It leaves a draft of aru behind, so it runs once per reset.
const DIR = 'docs/screens/P4'
const SIZES = [
  [390, 844],
  [1440, 900],
] as const
const RESEARCH = '50000000-0000-4000-a000-000000000001'
const NEEDS_REVISION = '50000000-0000-4000-a000-000000000004'
const ECO_CODERS = '30000000-0000-4000-a000-000000000002'
const HACKATHON = '40000000-0000-4000-a000-000000000001'

async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height })
    // A page arrives in parts: wait until React has put each one in the place of its placeholder
    await page.waitForFunction(() => !document.querySelector('template[id^="B:"], [hidden][id^="S:"]'))
    // As tall as the page, so that the bars stay at its edges
    const tall = await page.evaluate(() => document.documentElement.scrollHeight)
    await page.setViewportSize({ width, height: Math.max(height, tall) })
    await page.waitForFunction(
      () => [...document.images].every((i) => (i.complete && i.naturalWidth > 0) || !i.checkVisibility()),
      undefined,
      { timeout: 5_000 },
    )
    await page.screenshot({ path: `${DIR}/${name}-${width}.png`, animations: 'disabled' })
  }
  await page.setViewportSize({ width: SIZES[0][0], height: SIZES[0][1] })
}

async function open(page: Page, path: string, testId: string) {
  await page.goto(path)
  await hydrated(page)
  await page.getByTestId(testId).first().waitFor()
}

test.describe('@screens P4', () => {
  test.beforeAll(() => mkdirSync(DIR, { recursive: true }))

  test('the demo of phase 4', async ({ browser, browserName, isMobile }) => {
    test.skip(browserName !== 'chromium' || isMobile, 'Desktop Chrome renders the set')
    test.setTimeout(180_000)
    const as = async (email: string, path: string) => {
      const page = await signInAs(browser, account(email), path)
      await page.setViewportSize({ width: SIZES[0][0], height: SIZES[0][1] })
      return page
    }

    const guest = await browser.newPage()
    await open(guest, '/explore', 'work-card')
    await shot(guest, 'explore')
    await open(guest, `/explore/works/${RESEARCH}`, 'public-work')
    await shot(guest, 'explore-work')

    const s2 = await as('s2@binom.test', `/projects/${NEEDS_REVISION}`)
    await s2.getByTestId('work-feedback').waitFor()
    await shot(s2, 'work-owner-needs-revision')

    const dana = await as('dana@binom.test', `/teams/${ECO_CODERS}`)
    await dana.getByTestId('team-applications').waitFor()
    await shot(dana, 'team-lead-applications')
    await open(dana, `/hackathons/${HACKATHON}`, 'hackathon-actions')
    await shot(dana, 'hackathon-student')

    const teacher = await as('g.serikovna@binom.test', `/hackathons/${HACKATHON}`)
    await teacher.getByTestId('organiser-panel').waitFor()
    await shot(teacher, 'hackathon-organiser')
    await open(teacher, '/teacher/hackathons?new=1', 'hb-publish')
    await shot(teacher, 'teacher-hackathon-builder')

    const aru = await as('aru@binom.test', '/projects')
    await aru.getByTestId('work-card').first().waitFor()
    await shot(aru, 'projects-works')
    await open(aru, '/projects/new', 'work-builder')
    await aru.getByTestId('builder-type-research').check({ force: true })
    await aru.getByTestId('builder-next').click()
    await aru.getByTestId('builder-title').fill('Шумовая карта школьного двора')
    await aru
      .getByTestId('builder-description')
      .fill(
        'Две недели измеряли шум в пятнадцати точках двора и у дороги. Самое громкое место оказалось у столовой, самое тихое за спортзалом. Предлагаем перенести туда скамейки для чтения.',
      )
    await aru.getByTestId('builder-next').click()
    await aru.getByTestId('builder-subject').click()
    await aru.getByRole('dialog').getByText('Физика', { exact: true }).click()
    await aru.getByTestId('builder-next').click()
    await aru.getByTestId('builder-file-input').setInputFiles('tests/e2e/fixtures/sample.pdf')
    await expect(aru.locator('[data-testid="file-row"][data-state="done"]')).toHaveCount(1)
    // The second file stays on its way for the picture
    await aru.route('**/storage/v1/object/**', () => {})
    await aru.getByTestId('builder-file-input').setInputFiles('tests/e2e/fixtures/sample.png')
    await expect(aru.locator('[data-testid="file-row"][data-state="uploading"]')).toHaveCount(1)
    await shot(aru, 'builder-files')
  })
})
