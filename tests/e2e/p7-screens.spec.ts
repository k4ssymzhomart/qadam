import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { signIn, signInAs } from './fixtures/sign-in'
import {
  addPlace,
  createDraft,
  createHackathon,
  createTeam,
  dropTeams,
  newStudents,
  newTeacher,
} from './fixtures/teams'
import { account, createStudent, seeded, service, type TestUser } from './fixtures/users'
import { hydrated } from './helpers'

// @screens (run on demand on a Mac, on a fresh seed: pnpm db:reset && SCREENS=1 pnpm test:e2e p7-screens): what P7 §10 asks to
// see, in docs/screens/P7/. The server needs a bot's name (TELEGRAM_BOT_INFO), no token: nothing is sent. The chat with the
// bot is photographed on a phone once the owner has made the bot.
const DIR = 'docs/screens/P7'
const PHONE = { width: 390, height: 844 }
const DESKTOP = { width: 1440, height: 900 }
/** Of «Star-9» in the seed: two hours of volunteering, or the defence of a project. Every seed gives them new codes. */
async function codeOf(kind: 'volunteer_hours' | 'project_defense') {
  const aru = await seeded('aru@binom.test')
  const { data } = await aru.from('certificates').select('code').eq('kind', kind).single().throwOnError()
  return data.code
}

/** `whole`: as tall as the page, so that the bars stay at its edges; an open sheet is shown as the screen shows it. */
async function shot(page: Page, name: string, { size = PHONE, whole = true } = {}) {
  await page.evaluate(() => document.fonts.ready)
  await page.setViewportSize(size)
  await page.waitForFunction(() => !document.querySelector('template[id^="B:"], [hidden][id^="S:"]'))
  if (whole) {
    const tall = await page.evaluate(() => document.documentElement.scrollHeight)
    await page.setViewportSize({ ...size, height: Math.max(size.height, tall) })
  }
  await page.waitForFunction(
    () => [...document.images].every((i) => (i.complete && i.naturalWidth > 0) || !i.checkVisibility()),
    undefined,
    { timeout: 5_000 },
  )
  await page.screenshot({ path: `${DIR}/${name}-${size.width}.png`, animations: 'disabled' })
  await page.setViewportSize(size)
}
async function both(page: Page, name: string) {
  await shot(page, name)
  await shot(page, name, { size: DESKTOP })
}

const shown = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true }).first()
async function open(page: Page, path: string, id: string) {
  await page.goto(path)
  await hydrated(page)
  await expect(shown(page, id)).toBeVisible()
}

test.describe('@screens P7', () => {
  test.beforeAll(() => mkdirSync(DIR, { recursive: true }))
  test.afterAll(dropTeams)
  test.beforeEach(({ browserName, isMobile }) => {
    test.skip(browserName !== 'chromium' || isMobile, 'Desktop Chrome renders the set')
    test.setTimeout(180_000)
  })
  const as = async (browser: Browser, person: Pick<TestUser, 'email' | 'password'>, path: string, id: string) => {
    const page = await signInAs(browser, person, '/')
    await page.setViewportSize(PHONE)
    await open(page, path, id)
    return page
  }

  test('certificates, their file and the check', async ({ browser }) => {
    const aru = await as(browser, account('aru@binom.test'), '/me', 'me-medals')
    // The first visit celebrates a new medal
    const party = shown(aru, 'medal-celebration')
    if (await party.isVisible()) {
      await shot(aru, 'medal-celebration', { whole: false })
      await aru.keyboard.press('Escape')
      await expect(aru.getByTestId('medal-celebration')).toHaveCount(0)
    }
    await both(aru, 'me-medals')
    await shown(aru, 'share-open').click()
    await expect(shown(aru, 'share-preview')).toBeVisible()
    await aru.waitForTimeout(1_000) // drawn on a canvas
    await shot(aru, 'share-card', { whole: false })

    // The first visit celebrates the first certificate, over the list
    await open(aru, '/me/certificates', 'first-certificate')
    await shot(aru, 'first-certificate', { whole: false })
    await shown(aru, 'first-certificate').getByRole('button').click()
    await expect(shown(aru, 'certificate-card')).toBeVisible()
    await both(aru, 'me-certificates')
    await shown(aru, 'certificate-card').getByRole('button').click()
    await expect(shown(aru, 'certificate-pdf')).toBeVisible()
    await aru.waitForTimeout(400)
    await shot(aru, 'certificate-sheet', { whole: false })
    const hours = await codeOf('volunteer_hours')
    for (const lang of ['ru', 'kk']) {
      const answer = await aru.request.get(`/api/certificates/${hours}/pdf?lang=${lang}`)
      expect(answer.status(), lang).toBe(200)
      const file = test.info().outputPath(`${lang}.pdf`)
      writeFileSync(file, await answer.body())
      execFileSync('sips', ['-s', 'format', 'png', file, '--out', `${DIR}/certificate-pdf-${lang}.png`])
      rmSync(file)
    }

    const guest = await browser.newPage({ viewport: PHONE })
    await open(guest, `/verify/${await codeOf('project_defense')}`, 'verify-result')
    await both(guest, 'verify-valid')
    await open(guest, '/verify/QDM-0000-0000', 'verify-result')
    await both(guest, 'verify-not-found')
    const school = await seeded('zavuch@binom.test')
    const { data: given, error } = await school.rpc('issue_award_certificate', {
      p_user_id: (await createStudent({ lastName: 'Ахметова' })).id,
      p_title: 'За помощь библиотеке',
    })
    if (error) throw error
    const code = given
    const taken = await school.rpc('revoke_certificate', { p_code: code, p_reason: 'Перепутали ученика' })
    if (taken.error) throw taken.error
    await open(guest, `/verify/${code}`, 'verify-result')
    await expect(shown(guest, 'verify-result')).toHaveAttribute('data-status', 'revoked')
    await both(guest, 'verify-revoked')
  })

  test('the end of a hackathon', async ({ browser }) => {
    const teacher = await newTeacher()
    const people = await newStudents(6)
    const hackathon = await createHackathon({ teacher, status: 'judging', title: 'Код для города' })
    const names = ['Smart Aqtau', 'Жасыл Код', 'Без Барьеров']
    for (const [i, name] of names.entries()) {
      const [lead, mate] = [people[2 * i]!, people[2 * i + 1]!]
      const team = await createTeam(lead, { name, members: [mate] })
      await addPlace(hackathon, team)
      if (i === 2) continue // handed in nothing: it cannot have a place
      const work = await createDraft(lead, { team_id: team.id, hackathon_id: hackathon.id, status: 'submitted' })
      const { error } = await service
        .from('hackathon_teams')
        .update({ submission_work_id: work.id, submitted_at: new Date().toISOString() })
        .eq('team_id', team.id)
      if (error) throw error
    }
    const page = await as(browser, teacher, `/hackathons/${hackathon.id}`, 'organiser-place-1')
    for (const place of [1, 2]) {
      await shown(page, `organiser-place-${place}`).click()
      await page
        .locator('dialog[open]')
        .getByText(names[place - 1]!, { exact: true })
        .click()
      await expect(page.locator('dialog[open]')).toHaveCount(0)
    }
    await both(page, 'hackathon-results-pick')
    await shown(page, 'organiser-finish').click()
    await expect(shown(page, 'organiser-finish-confirm')).toBeVisible()
    await page.waitForTimeout(400)
    await shot(page, 'hackathon-results-question', { whole: false })
    await shown(page, 'organiser-finish-confirm').click()
    await expect(shown(page, 'organiser-results')).toBeVisible()
    await page.reload()
    await hydrated(page)
    await both(page, 'hackathon-results')
  })

  test('Telegram without a message', async ({ browser }) => {
    const student = await createStudent({ grade: 9 })
    const page = await browser.newPage({ viewport: PHONE })
    await signIn(page, student)
    await open(page, '/me/settings', 'settings-telegram-connect')
    await both(page, 'settings-telegram-off')
    await shown(page, 'settings-telegram-connect').click()
    await expect(shown(page, 'tg-link-sheet')).toBeVisible()
    await page.waitForTimeout(600)
    await shot(page, 'settings-telegram-link', { whole: false })
    const link = (is_blocked: boolean) =>
      service.from('telegram_links').upsert({
        user_id: student.id,
        telegram_user_id: 7_000_000_001,
        chat_id: 7_000_000_001,
        username: 'aru_test',
        is_blocked,
      })
    try {
      let stored = await link(false)
      if (stored.error) throw stored.error
      await open(page, '/me/settings', 'settings-telegram-status')
      await both(page, 'settings-telegram-on')
      await open(page, '/me/qr', 'me-qr-telegram')
      await both(page, 'me-qr-telegram')
      stored = await link(true)
      if (stored.error) throw stored.error
      await open(page, '/me/settings', 'settings-telegram-blocked')
      await shot(page, 'settings-telegram-blocked')
    } finally {
      await service.from('telegram_links').delete().eq('user_id', student.id)
    }
  })

  test('partners and the health of the service', async ({ browser }) => {
    const admin = await as(browser, account('admin@qadam.test'), '/admin/partners', 'partner-row')
    await both(admin, 'admin-partners')
    await open(admin, '/admin', 'admin-health')
    for (const [size, width] of [
      [PHONE, 390],
      [DESKTOP, 1440],
    ] as const) {
      await admin.setViewportSize(size)
      await shown(admin, 'admin-health').scrollIntoViewIfNeeded()
      await shown(admin, 'admin-health').screenshot({
        path: `${DIR}/admin-health-${width}.png`,
        animations: 'disabled',
      })
    }
  })
})
