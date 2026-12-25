import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import { createAction, createParticipant, signUp, signupOf, tokenOf, type Participant } from './fixtures/attendance'
import { signIn } from './fixtures/sign-in'
import { clientFor, createTeacher } from './fixtures/users'
import { hydrated } from './helpers'

// P3-S11 · F2.3, F6.3, N1: the participant QR, with and without a network. The students are made for each test.
const DECODER = '/vendor/zxing/3.1.9/zxing_reader.wasm'
const TOKEN = /^qadam:p:[A-Za-z0-9_-]{22}$/

type Saved = { payload: string; display_name: string; qr_svg: string; saved_at: string }
const saved = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('qadam:qr:v1') ?? 'null')) as Promise<Saved | null>

async function openQr(page: Page, student: Participant) {
  await signIn(page, student)
  await page.goto('/me/qr')
  await hydrated(page)
  await expect(page.getByTestId('participant-qr').locator('svg')).toBeVisible()
}

/** What a scanner reads from the picture of the code, as it is on the screen. */
async function codeOnScreen(page: Page, testId = 'participant-qr') {
  const picture = await page.getByTestId(testId).screenshot()
  return (await readBarcodes(new Uint8Array(picture), { formats: ['QRCode'] })).map((code) => code.text)
}

/** The service worker answers only pages that it controls: from the second load on. */
async function underServiceWorker(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
}

test.beforeAll(async () => {
  const wasmBinary = new Uint8Array(await readFile(`public${DECODER}`)).buffer
  await prepareZXingModule({ overrides: { wasmBinary }, fireImmediately: true })
})

test('Q1 · the code of the student, and the saved one without a network', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'service workers and context.setOffline behave as in Chrome')
  const student = await createParticipant({ grade: 9 })
  await openQr(page, student)
  const token = await tokenOf(student)
  expect(token).toMatch(TOKEN)
  await expect(page.getByTestId('participant-qr-holder')).toHaveText(`${student.displayName} · 9 класс`)
  expect(await codeOnScreen(page)).toEqual([token])
  await expect.poll(() => saved(page)).toMatchObject({ payload: token, display_name: student.displayName })
  expect(page.url()).toMatch(/\/me\/qr$/)

  await underServiceWorker(page)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByTestId('offline-title')).toBeVisible()
  const card = page.getByTestId('offline-card') // open without a tap
  await expect(card).toBeVisible()
  await expect(card).toContainText('Мой QR участника')
  await expect(card).toContainText(student.displayName)
  await expect(card).toContainText('Показан сохранённый код')
  await expect(card.locator('img')).toBeInViewport({ ratio: 1 })
  expect(await codeOnScreen(page, 'offline-card')).toEqual([token])

  await context.setOffline(false)
  await page.reload()
  await expect(page.getByTestId('participant-qr').locator('svg')).toBeVisible()
})

test('Z1 · the decoder of the scanner is served from our own address', async ({ request }) => {
  const response = await request.get(DECODER)
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('application/wasm') // compiled while it downloads
  const body = await response.body()
  expect(body.equals(await readFile(`public${DECODER}`))).toBe(true)
})

test('«Обновить код»: a new picture, a new saved copy, and the old code opens nothing', async ({ page }) => {
  const [teacher, student] = await Promise.all([createTeacher('verified'), createParticipant()])
  const action = await createAction(teacher)
  await signUp(action, [student])
  await openQr(page, student)
  const old = await tokenOf(student)
  await expect.poll(() => saved(page)).toMatchObject({ payload: old })

  await page.getByTestId('participant-qr-rotate').click()
  const sheet = page.getByRole('dialog', { name: 'Обновить QR-код?' })
  await expect(sheet).toContainText('Старый код перестанет работать.')
  await page.getByTestId('confirm-sheet-cancel').click()
  await expect(sheet).toBeHidden()
  expect(await tokenOf(student)).toBe(old) // asked, not done
  await page.getByTestId('participant-qr-rotate').click()
  await page.getByTestId('confirm-sheet-confirm').click()
  await expect(page.getByTestId('toast')).toHaveText('Код обновлён.')
  await expect(sheet).toBeHidden()

  const fresh = await tokenOf(student)
  expect(fresh).toMatch(TOKEN)
  expect(fresh).not.toBe(old)
  await expect.poll(() => saved(page)).toMatchObject({ payload: fresh })
  await expect.poll(() => codeOnScreen(page)).toEqual([fresh])
  const drawn = await page.getByTestId('participant-qr').locator('path').last().getAttribute('d')
  expect((await saved(page))!.qr_svg).toContain(drawn!)

  const curator = await clientFor(teacher)
  const scan = async (token: string) =>
    (await curator.rpc('mark_attendance', { p_initiative_id: action.id, p_participant_token: token })).data
  expect(await scan(old)).toMatchObject([{ result: 'invalid_token', user_id: null, display_name: null }])
  expect(await signupOf(action, student)).toMatchObject({ status: 'registered' })
  expect(await scan(fresh)).toMatchObject([{ result: 'marked', user_id: student.id }])
})

test('signing out removes the saved code from the phone', async ({ page, context, browserName }) => {
  const student = await createParticipant()
  await openQr(page, student)
  await expect.poll(() => saved(page)).toMatchObject({ display_name: student.displayName })
  await page.goto('/me/settings')
  await hydrated(page)
  await page.getByTestId('settings-sign-out').click()
  await expect(page).toHaveURL(/:\d+\/$/)
  expect(await saved(page)).toBeNull()

  if (browserName !== 'chromium') return // as in Q1
  await underServiceWorker(page)
  await context.setOffline(true)
  await page.goto('/me/qr')
  await expect(page.getByTestId('offline-title')).toBeVisible()
  await expect(page.getByTestId('offline-card')).toHaveCount(0)
  await expect(page.getByTestId('offline-show-qr')).toHaveCount(0)
  expect(await page.content()).not.toContain(student.displayName)
  await context.setOffline(false)
})
