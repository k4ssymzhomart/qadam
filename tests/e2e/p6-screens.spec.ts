import { mkdirSync } from 'node:fs'
import { expect, test, type Browser, type Page } from '@playwright/test'
import {
  changeCampaign,
  createCampaign,
  dropCampaigns,
  giveCoupon,
  makeScanner,
  revokeScanner,
} from './fixtures/campaigns'
import { signIn, signInAs } from './fixtures/sign-in'
import { account, createConfirmedUser, createStudent, service } from './fixtures/users'
import { hydrated } from './helpers'

// @screens (run on demand, on a fresh seed: pnpm db:reset && SCREENS=1 pnpm test:e2e p6-screens): the launch as P6 §2 shows
// it, in docs/screens/P6/. The poster, the coupons and the admin's pages show the seeded campaign; the scanner and what
// changes a campaign have one of their own.
const DIR = 'docs/screens/P6'
const PHONE = { width: 390, height: 844 }
const DESKTOP = { width: 1440, height: 900 }
const PROJECTOR = { width: 1920, height: 1080 }
const INSTAGRAM =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22F76 Instagram 385.0.0.31.75 (iPhone15,2; iOS 18_5; ru_RU; ru; scale=3.00; 1179x2556; 0)'

/** `whole`: as tall as the page, so that the bars stay at its edges; a sheet or a full screen is shown as it stands. */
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
  await page.screenshot({ path: `${DIR}/${name}.png`, animations: 'disabled' })
  await page.setViewportSize(size)
}

const seen = (page: Page, id: string) => expect(page.getByTestId(id).filter({ visible: true }).first()).toBeVisible()
async function open(page: Page, path: string, id: string) {
  await page.goto(path)
  await hydrated(page)
  await seen(page, id)
}
/** What the camera reads (`NEXT_PUBLIC_E2E`) */
const scan = (page: Page, code: string) =>
  page.evaluate((text) => (window as unknown as { __qadamScan: (text: string) => void }).__qadamScan(text), code)

/** A camera that looks at a wall: nothing to read, or every picture would show a result */
async function giveCamera(page: Page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 720, height: 960 })
      const pen = canvas.getContext('2d')!
      setInterval(() => {
        pen.fillStyle = 'dimgray'
        pen.fillRect(0, 0, 720, 960)
      }, 50)
      return canvas.captureStream(20)
    }
  })
}

test.describe('@screens P6', () => {
  test.beforeAll(() => mkdirSync(DIR, { recursive: true }))
  test.afterAll(dropCampaigns)
  test.beforeEach(({ browserName, isMobile }) => {
    test.skip(browserName !== 'chromium' || isMobile, 'Desktop Chrome renders the set')
    test.setTimeout(180_000)
  })
  const phone = async (browser: Browser, email: string, path: string, id: string) => {
    const page = await signInAs(browser, account(email), '/')
    await page.setViewportSize(PHONE)
    await open(page, path, id)
    return page
  }

  test('the poster and the coupon', async ({ browser }) => {
    const guest = await browser.newPage({ viewport: PHONE })
    await open(guest, '/go/launch', 'go-form')
    await shot(guest, 'go-landing-390')
    await shot(guest, 'go-landing-1440', { size: DESKTOP })

    const inside = await browser.newContext({ userAgent: INSTAGRAM, viewport: PHONE, isMobile: true, hasTouch: true })
    const chat = await inside.newPage()
    await open(chat, '/go/launch', 'go-inapp-sheet')
    await shot(chat, 'go-inapp-sheet', { whole: false })
    await inside.close()

    const halfway = await browser.newPage({ viewport: PHONE })
    await signIn(halfway, await createConfirmedUser())
    await open(halfway, '/go/launch', 'go-last-step')
    await shot(halfway, 'go-last-step')

    const aru = await phone(browser, 'aru@binom.test', '/me/coupon?c=launch', 'coupon-qr')
    await shot(aru, 'coupon-active')
    await aru.context().setOffline(true)
    await seen(aru, 'coupon-offline-banner')
    await shot(aru, 'coupon-offline')
    const dana = await phone(browser, 'dana@binom.test', '/me/coupon?c=launch', 'coupon-card')
    await expect(dana.getByTestId('coupon-card-status')).toHaveAttribute('data-status', 'redeemed')
    await shot(dana, 'coupon-redeemed')

    const { data, error } = await service
      .from('coupons')
      .select('token')
      .eq('user_id', '10000000-0000-4000-a000-000000000005')
      .single()
    if (error) throw error
    await open(guest, `/coupon/${data.token}`, 'coupon-info')
    await shot(guest, 'coupon-info')
  })

  test('the scanner', async ({ browser }) => {
    const campaign = await createCampaign({ title: 'Запуск в BINOM School' })
    const [first, second, holder] = await Promise.all([
      createStudent({ verified: true, grade: 10, lastName: 'Ахметова' }),
      createStudent({ verified: true, grade: 11, lastName: 'Касымов' }),
      createStudent({ verified: true, grade: 9, lastName: 'Сагинтаев' }),
    ])
    const [grant] = await Promise.all([makeScanner(campaign, first), makeScanner(campaign, second)])
    const { short_code: code } = await giveCoupon(campaign, holder)

    const page = await browser.newPage({ viewport: PHONE })
    await signIn(page, first)
    await open(page, `/scan?c=${campaign.slug}`, 'scan-explainer')
    await shot(page, 'scan-explainer', { whole: false })
    await giveCamera(page)
    await open(page, `/scan?c=${campaign.slug}`, 'scan-explainer')
    await page.getByTestId('scan-explainer').getByRole('button').first().click()
    await expect(page.getByTestId('scan-explainer')).toHaveCount(0)
    await shot(page, 'scan-camera', { whole: false })
    const result = async (code: string, name: string) => {
      await scan(page, code)
      await seen(page, `scan-result-${name}`)
      await shot(page, `scan-result-${name}`, { whole: false })
      await page.getByTestId('scan-result-button').click()
      await expect(page.getByTestId(`scan-result-${name}`)).toHaveCount(0)
    }
    await result(code, 'valid')
    await page.waitForTimeout(4_500) // the same code counts once in 4 s
    await result(code, 'given-by-you')
    await result('https://pay.kaspi.kz/pay/0000', 'unknown')

    const other = await browser.newPage({ viewport: PHONE })
    await signIn(other, second)
    await giveCamera(other)
    await open(other, `/scan?c=${campaign.slug}`, 'scan-explainer')
    await scan(other, code)
    await seen(other, 'scan-result-used')
    await shot(other, 'scan-result-used', { whole: false })
    await other.close()

    await page.getByTestId('scan-shift-open').click()
    await seen(page, 'scan-shift-sheet')
    await shot(page, 'scan-shift', { whole: false })
    await page.getByTestId('scan-shift-back').click()
    await page.context().setOffline(true)
    await seen(page, 'scan-offline')
    await shot(page, 'scan-offline', { whole: false })
    await page.context().setOffline(false)
    await expect(page.getByTestId('scan-offline')).toHaveCount(0)

    const late = await giveCoupon(campaign, await createStudent({ verified: true, grade: 8, lastName: 'Омаров' }))
    await changeCampaign(campaign, { redeem_ends_at: new Date(Date.now() - 60_000).toISOString() })
    await result(late.short_code, 'closed')
    await changeCampaign(campaign, { redeem_ends_at: new Date(Date.now() + 3_600_000).toISOString() })
    await revokeScanner(grant)
    await page.waitForTimeout(4_500)
    await scan(page, late.short_code)
    await seen(page, 'scan-result-no-access')
    await shot(page, 'scan-result-no-access', { whole: false })
  })

  test('the projector and the admin', async ({ browser }) => {
    const admin = await signInAs(browser, account('admin@qadam.test'), '/admin/campaigns')
    await admin.setViewportSize(DESKTOP)
    await open(admin, '/admin/campaigns', 'admin-campaigns')
    await shot(admin, 'admin-campaigns-list-1440', { size: DESKTOP })
    await shot(admin, 'admin-campaigns-list-390')
    await open(admin, '/admin/campaigns/launch', 'campaign-live-stats')
    await shot(admin, 'admin-campaign-1440', { size: DESKTOP })
    await shot(admin, 'admin-campaign-390')

    await admin.setViewportSize(PROJECTOR)
    await open(admin, '/admin/campaigns/launch/screen', 'presenter-qr')
    await shot(admin, 'presenter-1920', { size: PROJECTOR, whole: false })
    const full = await createCampaign({ title: 'Запуск в BINOM School', max_coupons: 1 })
    await giveCoupon(full, await createStudent({ verified: true, grade: 9, lastName: 'Садыкова' }))
    await open(admin, `/admin/campaigns/${full.slug}/screen`, 'presenter-state')
    await shot(admin, 'presenter-out-of-stock', { size: PROJECTOR, whole: false })
  })
})
