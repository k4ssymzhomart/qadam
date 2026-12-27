import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import QRCode from 'qrcode'
import { signInAs } from './fixtures/sign-in'
import { account, BINOM, seeded } from './fixtures/users'
import { closeMedals, hydrated } from './helpers'

// @screens (run on demand, on a fresh seed: pnpm db:reset && SCREENS=1 pnpm test:e2e p3-screens): the demo of P3 §2 with
// the seeded people, in docs/screens/P3/. It confirms I7 and sends a proposal, so it runs once per reset.
const DIR = 'docs/screens/P3'
const PHONE = [390, 844] as const
const DESKTOP = [1440, 900] as const
const I6 = '20000000-0000-4000-a000-000000000006'
const I7 = '20000000-0000-4000-a000-000000000007'

async function shot(page: Page, name: string, sizes: readonly (readonly [number, number])[] = [PHONE]) {
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of sizes) {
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
  await page.setViewportSize({ width: PHONE[0], height: PHONE[1] })
}

async function open(page: Page, path: string) {
  await page.goto(path)
  await hydrated(page)
}

/** A camera that looks at this code, held up on a phone. */
async function pointCameraAt(page: Page, text: string) {
  const code = await QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 4, width: 330 })
  await page.addInitScript((src) => {
    const picture = new Image()
    picture.src = src
    navigator.mediaDevices.getUserMedia = async () => {
      await picture.decode()
      const canvas = Object.assign(document.createElement('canvas'), { width: 720, height: 960 })
      const pen = canvas.getContext('2d')!
      setInterval(() => {
        pen.fillStyle = 'dimgray'
        pen.fillRect(0, 0, 720, 960)
        pen.drawImage(picture, 195, 315)
      }, 50)
      return canvas.captureStream(20)
    }
  }, code)
}

test.describe('@screens P3', () => {
  test.beforeAll(() => mkdirSync(DIR, { recursive: true }))

  test('the demo of phase 3', async ({ browser, browserName, isMobile }) => {
    test.skip(browserName !== 'chromium' || isMobile, 'Desktop Chrome renders the set')
    test.setTimeout(180_000)
    const as = async (email: string, path: string) => {
      const page = await signInAs(browser, account(email), path)
      await page.setViewportSize({ width: PHONE[0], height: PHONE[1] })
      return page
    }

    const aru = await as('aru@binom.test', '/volunteer')
    await aru.getByTestId('initiative-card').first().waitFor()
    await shot(aru, 'feed', [PHONE, DESKTOP])
    await open(aru, `/volunteer/${I6}`)
    await shot(aru, 'detail-registered', [PHONE, DESKTOP])
    await open(aru, '/me/qr')
    await expect(aru.getByTestId('participant-qr')).toBeVisible()
    await shot(aru, 'me-qr')
    await aru.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await aru.reload()
    await expect.poll(() => aru.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
    await aru.context().setOffline(true)
    await aru.reload()
    await expect(aru.getByTestId('offline-card')).toBeVisible()
    await shot(aru, 'me-qr-offline')
    await aru.context().setOffline(false)

    // A proposal like the one of the prompt, sent by the form's own actions
    const student = await seeded('aru@binom.test')
    const starts = new Date(Date.now() + 9 * 86_400_000)
    const { data, error } = await student
      .from('initiatives')
      .insert({
        school_id: BINOM,
        title: 'Концерт для ветеранов',
        description: 'Готовим номера и открытки, выступаем в доме ветеранов. Нужны ведущие и музыканты.',
        category: 'helping',
        format: 'offline',
        location: 'Дом ветеранов, актовый зал',
        off_campus: true,
        capacity: 12,
        starts_at: starts.toISOString(),
        ends_at: new Date(starts.getTime() + 2 * 3_600_000).toISOString(),
      })
      .select('id')
      .single()
    if (error) throw error
    const sent = await student.rpc('set_initiative_status', { p_initiative_id: data.id, p_status: 'pending_approval' })
    if (sent.error) throw sent.error
    await open(aru, `/volunteer/${data.id}`)
    await shot(aru, 'proposal-waiting')
    await open(aru, '/volunteer/new')
    await shot(aru, 'proposal-form')

    const teacher = await as('g.serikovna@binom.test', '/teacher/initiatives?seg=pending')
    await teacher.getByTestId('teacher-initiative').first().waitFor()
    await shot(teacher, 'teacher-pending', [PHONE, DESKTOP])
    await open(teacher, `/teacher/initiatives/${data.id}`)
    await shot(teacher, 'proposal-review')
    await open(teacher, '/teacher/initiatives/new')
    await shot(teacher, 'builder', [PHONE, DESKTOP])
    await open(teacher, `/teacher/initiatives/${I6}`)
    await teacher.getByTestId('attendance-row').first().waitFor()
    await shot(teacher, 'attendance-list', [PHONE, DESKTOP])

    await pointCameraAt(teacher, 'qadam:p:seedAruParticipant0001')
    await open(teacher, `/teacher/initiatives/${I6}?seg=scan`)
    await shot(teacher, 'scan-explainer')
    await teacher.getByRole('button', { name: 'Разрешить' }).click()
    await expect(teacher.getByTestId('attendance-counter')).toContainText('1')
    await shot(teacher, 'attendance-scanner')

    await open(teacher, `/teacher/initiatives/${I7}`)
    await teacher.getByTestId('attendance-confirm').click()
    await teacher.getByTestId('attendance-confirm-sheet').waitFor()
    await shot(teacher, 'confirm-sheet')
    await teacher.getByTestId('attendance-confirm-submit').click()
    await expect(teacher.getByTestId('attendance-confirmed-notice')).toBeVisible()
    await shot(teacher, 'attendance-confirmed')

    await open(aru, '/notifications')
    await shot(aru, 'notifications')
    await open(aru, '/me')
    await closeMedals(aru)
    await shot(aru, 'me-hours', [PHONE, DESKTOP])
    await open(aru, '/me/certificates')
    await shot(aru, 'certificates')
    await open(aru, '/home')
    await shot(aru, 'home')

    const timur = await as('timur@binom.test', '/home')
    await shot(timur, 'home-coordinator')
  })
})
