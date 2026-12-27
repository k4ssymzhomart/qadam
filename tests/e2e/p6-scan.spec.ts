import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { randomInt } from 'node:crypto'
import { createAction, grantCoordinator, scan, signupOf } from './fixtures/attendance'
import {
  campaignRow,
  changeCampaign,
  couponRow,
  createCampaign,
  giveCoupon,
  makeScanner,
  redeem,
  revokeScanner,
  scansOf,
} from './fixtures/campaigns'
import { shortName, takeBreak } from './fixtures/committee'
import { join } from './fixtures/moderation'
import {
  addToQueue,
  addVolunteer,
  dropBuffet,
  endScanner,
  endSessions,
  enter,
  giveCamera,
  holdAnswers,
  inOneMoment,
  keepGreen,
  loseNextAnswer,
  NOBODYS,
  openBuffet,
  printCode,
  typeTooMuch,
  usedEarlier,
  watchQuestions,
  watchResults,
  watchVibrations,
} from './fixtures/scan'
import { account, clientFor, service, type TestUser } from './fixtures/users'
import { BASE_URL, hydrated, overflows, smallTargets, squeezed } from './helpers'

// P6-S12 to S17 · FLOW1, ROLE5, L4, L5, N2, N6: the volunteers at the buffet. One coupon is one item, and a phone is green
// only for what the database has answered. Every test has a campaign, a school and people of its own.
test.afterEach(dropBuffet)

const open = async (page: Page, path: string) => {
  await page.goto(path)
  await hydrated(page)
}
/** What the QR on a student's phone holds */
const qrOf = ({ token }: { token: string }) => `${BASE_URL}/coupon/${token}`
/** `XXXX-XXXX`, as it stands under the QR */
const printed = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`
/** «08:44» in Almaty */
const clock = (iso: string) => new Date(Date.parse(iso) + 5 * 3_600_000).toISOString().slice(11, 16)
const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString()

const checkScreen = async (page: Page) => {
  expect(await overflows(page)).toEqual([])
  expect(await smallTargets(page)).toEqual([])
  expect(await squeezed(page)).toEqual([])
  const { violations } = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
  const serious = violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')
  expect(serious.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(' | ')}`)).toEqual([])
}

// Who may scan -------------------------------------------------------------------------------------------------------

const lock = (page: Page) => page.getByTestId('scan-no-grant')

// P6-S12, §9 step 6 · ROLE5
test('a student without the right reads where to get it, and no camera is asked for', async ({ page, isMobile }) => {
  const { campaign, student } = await openBuffet()
  const camera = await giveCamera(page)
  await enter(page, student)
  await open(page, '/scan')
  await expect(lock(page)).toContainText('Сканер только для координаторов')
  await expect(lock(page)).toContainText(
    'Попроси организатора акции выдать тебе статус координатора, затем обнови страницу.',
  )
  await expect(lock(page).getByRole('link', { name: 'На главную' })).toHaveAttribute('href', '/home')
  expect(await camera.asked()).toBe(0)
  await checkScreen(page)

  await makeScanner(campaign, student)
  await page.getByRole('button', { name: 'Обновить' }).click()
  await expect(page.getByTestId(isMobile ? 'scan-explainer' : 'scan-desktop')).toBeVisible()
  await expect(lock(page)).toHaveCount(0)
})

// P6-S12 · ROLE2, ROLE3: the right to scan lives in the account of a student
for (const [who, role] of [
  ['a teacher', 'teacher'],
  ['a deputy head', 'school_admin'],
] as const)
  test(`${who} of the same school does not scan, neither on the page nor past it`, async ({ page }) => {
    const { school, coupon } = await openBuffet()
    const person = await join(school, { role })
    await enter(page, person)
    await open(page, '/scan')
    await expect(lock(page)).toContainText('Сканер только для координаторов')
    await lock(page).getByRole('link', { name: 'На главную' }).click()
    await expect(page).toHaveURL('/teacher')

    expect(await redeem(person, coupon.token)).toMatchObject({
      result: 'not_authorized',
      reason: 'no_grant',
      holder_first_name: null,
    })
    expect(await couponRow(coupon.id)).toMatchObject({ status: 'active', redeemed_by: null })
  })

// §9 step 6 · N6
test('the address of a coupon that nobody has says so, and is neither kept nor found by a search engine', async ({
  page,
}) => {
  const answer = await page.goto(`/coupon/${NOBODYS.token}`)
  await expect(page.getByTestId('coupon-info-not-found')).toBeVisible()
  expect(answer!.headers()).toMatchObject({
    'x-robots-tag': expect.stringContaining('noindex'),
    'cache-control': expect.stringContaining('no-store'),
  })
})

// docs/02 §7.26
test('at a computer the page shows the way to the phone', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone has the scanner itself')
  const { volunteer } = await openBuffet()
  const camera = await giveCamera(page)
  await enter(page, volunteer)
  await open(page, '/scan')
  const hint = page.getByTestId('scan-desktop')
  await expect(hint).toContainText('Сканер работает на телефоне')
  await expect(hint).toContainText('Открой эту страницу на телефоне')
  await expect(hint.getByRole('img', { name: 'QR-код этой страницы' })).toBeVisible()
  expect(await camera.asked()).toBe(0)
  await checkScreen(page)
})

// The scanner --------------------------------------------------------------------------------------------------------

test.describe('on a phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'from 1200 px the page shows the way to the phone')
  // A phone may believe to be anywhere: the times on it are those of the school
  test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York' })

  type Login = Pick<TestUser, 'email' | 'password'>
  const explainer = (page: Page) => page.getByTestId('scan-explainer')
  /** The scanner of this volunteer. Green waits for a tap, unless its own way back to the camera is what a test is about. */
  async function openScanner(page: Page, volunteer: Login, { path = '/scan', autoReturn = false } = {}) {
    if (!autoReturn) await keepGreen(page)
    await enter(page, volunteer)
    await open(page, path)
    await expect(explainer(page)).toBeVisible()
  }
  const allowCamera = (page: Page) => page.getByRole('button', { name: 'Разрешить' }).click()
  const counters = (page: Page) => page.getByTestId('scan-counters')
  /** The clock of this phone stands still, and `page.clock.runFor` moves it. Needs `page.clock.install()` before the page. */
  const stopClock = async (page: Page) => page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))

  const result = (page: Page, name: string) => page.getByTestId(`scan-result-${name}`)
  const noResult = (page: Page) => expect(page.locator('[role="alert"][data-testid^="scan-result-"]')).toHaveCount(0)
  /** «Сканировать дальше» or «Понятно» */
  async function goOn(page: Page, name: string, words: string) {
    const button = result(page, name).getByTestId('scan-result-button')
    await expect(button).toHaveText(words)
    await expect(button).toBeFocused() // so it is read out at once
    await button.click()
    await noResult(page)
  }

  /** What the QR of `/me/qr` holds: the attendance scanner reads it, the one at the buffet does not */
  async function participantQr(student: Login) {
    const { data, error } = await (await clientFor(student)).rpc('get_my_participant_token')
    if (error) throw error
    return data
  }

  const codeField = (page: Page) => page.getByTestId('scan-manual-input')
  async function typeCode(page: Page, code: string) {
    await page.getByTestId('scan-manual-open').click()
    await codeField(page).fill(code)
    await page.getByTestId('scan-manual-submit').click()
  }

  // One coupon, one item -----------------------------------------------------------------------------------------------

  // P6-S12, S13, §9 step 3 · FLOW1, L4
  test('from Home to the first green screen: what to hand out and to whom, then the camera again by itself', async ({
    page,
  }) => {
    const { campaign, volunteer, student, coupon } = await openBuffet()
    const asked = watchQuestions(page)
    const camera = await giveCamera(page)
    await enter(page, volunteer)
    await page.clock.install()
    await open(page, '/home')
    await page.getByTestId('home-pill').getByRole('link', { name: 'Открыть сканер' }).click()
    await expect(explainer(page)).toContainText('Разреши доступ к камере')
    await expect(explainer(page)).toContainText('Видео не сохраняется и никуда не отправляется.')
    expect(await camera.asked()).toBe(0)
    await allowCamera(page)
    await expect(counters(page)).toHaveText('Выдано: 1 · ты: 0')

    await stopClock(page)
    await scan(page, qrOf(coupon))
    const green = result(page, 'valid')
    await expect(green).toContainText('Купон действителен — выдать позицию')
    await expect(green).toContainText('1 позиция в буфете')
    await expect(green.getByTestId('scan-test-pill')).toHaveText('ТЕСТ')
    const { redeemed_at, ...used } = await couponRow(coupon.id)
    expect(used).toMatchObject({ status: 'redeemed', redeemed_by: volunteer.id })
    await expect(green).toContainText(`${clock(redeemed_at!)} · ${student.firstName}, 9 класс`)

    await page.clock.runFor(2_400)
    await expect(green).toBeVisible()
    await page.clock.runFor(100)
    await noResult(page)
    await expect(counters(page)).toHaveText('Выдано: 1 · ты: 1')
    expect(asked).toEqual([coupon.token])
    await expect
      .poll(() => scansOf(campaign))
      .toMatchObject([
        {
          result: 'redeemed',
          coupon_id: coupon.id,
          scanned_by: volunteer.id,
          input_kind: 'token',
          is_test: true,
          client_latency_ms: expect.any(Number),
        },
      ])
  })

  // P6-S14, §9 step 3 · L5
  test('the same coupon again: for four seconds only the next one counts, then «Уже выдано тобой», which waits for a tap', async ({
    page,
  }) => {
    const { school, campaign, volunteer, student, coupon } = await openBuffet()
    const next = await addToQueue(school, campaign)
    const asked = watchQuestions(page)
    await page.clock.install()
    await openScanner(page, volunteer, { autoReturn: true })
    await stopClock(page)
    const green = result(page, 'valid')
    await scan(page, qrOf(coupon))
    await expect(green).toContainText(student.firstName)
    await page.clock.runFor(2_500)
    await noResult(page)

    await page.clock.runFor(3_999)
    await scan(page, qrOf(coupon)) // still in front of the camera
    await scan(page, qrOf(next.coupon))
    await expect(green).toContainText(next.student.firstName)
    await page.clock.runFor(2_500)
    await noResult(page)

    await scan(page, qrOf(coupon))
    const again = result(page, 'given-by-you')
    const { redeemed_at } = await couponRow(coupon.id)
    await expect(again).toContainText(`Уже выдано тобой в ${clock(redeemed_at!)}`)
    await expect(again).toContainText('Позиция по этому купону — одна. Если ещё не выдана — выдай.')
    await expect(again).toContainText(`${student.firstName} · 9 класс`)
    await page.clock.runFor(60_000)
    await goOn(page, 'given-by-you', 'Сканировать дальше')

    expect(asked).toEqual([coupon.token, next.coupon.token, coupon.token])
    expect(await scansOf(campaign)).toMatchObject([
      { result: 'redeemed', self_repeat: false },
      { result: 'redeemed', self_repeat: false },
      { result: 'already_used', self_repeat: true },
    ])
    expect(await couponRow(coupon.id)).toMatchObject({ redeemed_at, redeemed_by: volunteer.id })
    expect(await campaignRow(campaign)).toMatchObject({ redeemed_count: 2 })
  })

  // P6-S14 · L5: after a minute it is somebody who comes back, not a phone that was held too long
  test('my own repeat is green for a minute, then red with my name and the time, but not whose it was', async ({
    page,
  }) => {
    const { campaign, volunteer, student, coupon } = await openBuffet()
    await redeem(volunteer, coupon.token)
    await usedEarlier(coupon, 40)
    await openScanner(page, volunteer)
    await scan(page, qrOf(coupon))
    await goOn(page, 'given-by-you', 'Сканировать дальше')

    const at = await usedEarlier(coupon, 20)
    await typeCode(page, coupon.short_code)
    const red = result(page, 'used')
    await expect(red).toContainText('Уже использован')
    await expect(red).toContainText(`Погашен в ${clock(at)} · Сканер: ${shortName(volunteer)}`)
    await expect(red).not.toContainText(student.firstName)
    await goOn(page, 'used', 'Понятно')
    expect(await scansOf(campaign)).toMatchObject([
      { result: 'redeemed' },
      { result: 'already_used', self_repeat: true },
      { result: 'already_used', self_repeat: false },
    ])
  })

  // P6-S14, §9 step 4 · L4, L5, N6
  test('a coupon that another volunteer has used stays red until it is read, and names the scanner, not the student', async ({
    page,
  }) => {
    const { school, campaign, volunteer, student, coupon } = await openBuffet()
    const colleague = await addVolunteer(school, campaign)
    await redeem(colleague, coupon.token)
    const before = await couponRow(coupon.id)
    await page.clock.install()
    await openScanner(page, volunteer, { autoReturn: true })
    const answer = page.waitForResponse(
      (r) => r.url().endsWith('/rpc/redeem_coupon') && r.request().method() === 'POST',
    )
    await scan(page, qrOf(coupon))
    const red = result(page, 'used')
    await expect(red).toContainText('Уже использован')
    await expect(red).toContainText(`Погашен в ${clock(before.redeemed_at!)} · Сканер: ${shortName(colleague)}`)
    await expect(red).toContainText('Позицию не выдавай. Если это ошибка — позови организатора.')
    await expect(red).not.toContainText(student.firstName)
    expect(await (await answer).json()).toMatchObject([
      { result: 'already_used', redeemed_by_me: false, holder_first_name: null, holder_grade: null },
    ])

    await page.clock.fastForward(60_000)
    await goOn(page, 'used', 'Понятно')
    expect(await couponRow(coupon.id)).toEqual(before)
    expect(await scansOf(campaign)).toMatchObject([
      { result: 'redeemed', scanned_by: colleague.id },
      { result: 'already_used', scanned_by: volunteer.id, self_repeat: false },
    ])
  })

  // What is no coupon -------------------------------------------------------------------------------------------------

  // P6-S15, §9 step 4 · docs/04 §5.3
  test('other QR codes are refused on the phone itself: a payment, the Wi-Fi, a participant, the poster', async ({
    page,
  }) => {
    const { campaign, volunteer, student } = await openBuffet()
    const participant = await participantQr(student)
    const asked = watchQuestions(page)
    await openScanner(page, volunteer)
    for (const other of ['https://pay.kaspi.kz/x', 'WIFI:S:school;T:WPA;P:12345678;;', participant]) {
      await scan(page, other)
      await expect(result(page, 'unknown')).toContainText('Код не найден')
      await expect(result(page, 'unknown')).toContainText(
        'Это не купон Qadam. Попроси открыть купон: Qadam → Мой купон.',
      )
      await goOn(page, 'unknown', 'Понятно')
    }
    await scan(page, participant) // still in front of the camera
    await scan(page, `${BASE_URL}/go/launch`)
    await expect(result(page, 'registration-qr')).toContainText('Это QR регистрации, а не купон.')
    await goOn(page, 'registration-qr', 'Понятно')
    expect(asked).toEqual([])
    expect(await scansOf(campaign)).toEqual([])
  })

  // P6-S15 · N6: of a code that nobody has only the first characters are kept
  test('a made-up coupon is red, and the campaign counts it', async ({ page }) => {
    const { campaign, volunteer } = await openBuffet()
    await openScanner(page, volunteer)
    await scan(page, qrOf(NOBODYS))
    await expect(result(page, 'unknown')).toContainText('Код не найден')
    await goOn(page, 'unknown', 'Понятно')
    expect(await scansOf(campaign)).toMatchObject([
      {
        result: 'invalid',
        reason: 'unknown_code',
        input_kind: 'token',
        coupon_id: null,
        token_prefix: NOBODYS.token.slice(0, 6),
        scanned_by: volunteer.id,
      },
    ])
  })

  // P6-S15 · docs/04 §4.10
  test('a coupon that the deputy head has cancelled is red', async ({ page }) => {
    const { school, campaign, volunteer, coupon } = await openBuffet()
    const deputy = await clientFor(await join(school, { role: 'school_admin' }))
    const { error } = await deputy.rpc('void_coupon', { p_coupon_id: coupon.id, p_reason: 'Потерян телефон' })
    expect(error).toBeNull()
    await openScanner(page, volunteer)
    await scan(page, qrOf(coupon))
    await expect(result(page, 'void')).toContainText('Купон аннулирован')
    await expect(result(page, 'void')).toContainText('Позицию не выдавай. Отправь к организатору.')
    await goOn(page, 'void', 'Понятно')
    expect(await couponRow(coupon.id)).toMatchObject({ status: 'void', redeemed_at: null })
    expect(await scansOf(campaign)).toMatchObject([{ result: 'invalid', reason: 'void' }])
  })

  // A typed code ------------------------------------------------------------------------------------------------------

  // P6-S16
  test('a typed code with one wrong letter is red and still there to be corrected, then green', async ({ page }) => {
    const { campaign, volunteer, student, coupon } = await openBuffet()
    const code = coupon.short_code
    const wrong = code.slice(0, 7) + (code.endsWith('Z') ? 'Y' : 'Z')
    await openScanner(page, volunteer)
    await typeCode(page, wrong)
    await expect(result(page, 'unknown')).toContainText('Код не найден')
    await goOn(page, 'unknown', 'Понятно')

    await page.getByTestId('scan-manual-open').click()
    await expect(codeField(page)).toHaveValue(printed(wrong))
    const { width, height } = (await codeField(page).boundingBox())!
    await codeField(page).click({ position: { x: width - 8, y: height / 2 } }) // behind the last letter
    await page.keyboard.press('Backspace')
    await page.keyboard.type(code.slice(-1))
    await expect(codeField(page)).toHaveValue(printed(code))
    await page.getByTestId('scan-manual-submit').click()
    await expect(result(page, 'valid')).toContainText(student.firstName)
    await goOn(page, 'valid', 'Сканировать дальше')
    await page.getByTestId('scan-manual-open').click()
    await expect(codeField(page)).toHaveValue('')
    expect(await scansOf(campaign)).toMatchObject([
      { result: 'invalid', reason: 'unknown_code', input_kind: 'short', coupon_id: null },
      { result: 'redeemed', input_kind: 'short', coupon_id: coupon.id },
    ])
  })

  // P6-S16 · docs/04 §5.3
  test('a code may be typed as it is read: small letters, spaces, O for zero, I and L for one', async ({ page }) => {
    const { campaign, volunteer, coupon } = await openBuffet()
    const some = (n: number) => Array.from({ length: n }, () => 'ABCDEFGHJKMNPQRSTVWXYZ'[randomInt(22)]).join('')
    const [first, last] = [some(2), some(2)]
    await printCode(coupon, `0${first}01${last}1`)
    const asked = watchQuestions(page)
    await openScanner(page, volunteer)
    await page.getByTestId('scan-manual-open').click()
    const sheet = page.getByTestId('scan-manual-sheet')
    await expect(sheet).toContainText('8 символов под QR-кодом')

    // The second «о» comes from a Russian keyboard
    await codeField(page).pressSequentially(`o${first}\u043e i${last}`.toLowerCase())
    await page.getByTestId('scan-manual-submit').click()
    await expect(sheet).toContainText('В коде 8 символов. Проверь, все ли введены.')
    expect(asked).toEqual([])
    await codeField(page).pressSequentially('l')
    await expect(codeField(page)).toHaveValue(`0${first}0-1${last}1`)
    await codeField(page).press('Enter')
    await expect(result(page, 'valid')).toBeVisible()
    expect(await couponRow(coupon.id)).toMatchObject({ status: 'redeemed', redeemed_by: volunteer.id })
    expect(await scansOf(campaign)).toMatchObject([{ result: 'redeemed', input_kind: 'short' }])
  })

  // P6-S15, S16 · N2
  test('too many typed codes in a minute: amber without a word about the code, and the camera goes on', async ({
    page,
  }) => {
    const { volunteer, coupon } = await openBuffet()
    await openScanner(page, volunteer)
    const slow = result(page, 'slow-down')
    // Every full minute begins a new count: when that happens in between, once more
    await expect(async () => {
      await typeTooMuch(volunteer)
      await typeCode(page, NOBODYS.code)
      await expect(page.getByTestId('scan-result-button')).toBeVisible()
      const refused = await slow.isVisible()
      if (!refused) await goOn(page, 'unknown', 'Понятно')
      expect(refused).toBe(true)
    }).toPass()
    await expect(slow).toContainText('Слишком много проверок')
    await expect(slow).toContainText('Подожди минуту и продолжай.')
    await goOn(page, 'slow-down', 'Понятно')
    await scan(page, qrOf(coupon))
    await expect(result(page, 'valid')).toBeVisible()
  })

  // Not this one, not now ---------------------------------------------------------------------------------------------

  // P6-S12, S15
  test('a coupon of another campaign is refused, until this volunteer may scan for that one too', async ({ page }) => {
    const { school, campaign, volunteer } = await openBuffet()
    const other = await createCampaign({
      school_id: school,
      mode: 'live',
      prize_label: { ru: 'Чай и булочка', kk: 'Шай мен тоқаш', en: 'Tea and a bun' },
    })
    const { student, coupon } = await addToQueue(school, other)
    await openScanner(page, volunteer)
    await scan(page, qrOf(coupon))
    const amber = result(page, 'no-access')
    await expect(amber).toContainText('Нет доступа к сканеру')
    await expect(amber).toContainText('Это купон другой акции.')
    await expect(amber).not.toContainText(student.firstName)
    await goOn(page, 'no-access', 'Понятно')
    expect(await couponRow(coupon.id)).toMatchObject({ status: 'active', redeemed_by: null })

    await makeScanner(other, volunteer)
    await open(page, `/scan?c=${campaign.slug}`)
    await scan(page, qrOf(coupon))
    const green = result(page, 'valid')
    await expect(green).toContainText('Чай и булочка')
    await expect(green.getByTestId('scan-test-pill')).toHaveCount(0) // that campaign is not a rehearsal
    expect(await couponRow(coupon.id)).toMatchObject({ status: 'redeemed', redeemed_by: volunteer.id })
    expect(await campaignRow(campaign)).toMatchObject({ redeemed_count: 0 })
  })

  // P6-S15
  test('a campaign that is stopped takes no more coupons, also on a scanner that is open, until it goes on', async ({
    page,
  }) => {
    const { campaign, volunteer, coupon } = await openBuffet()
    await page.clock.install()
    await openScanner(page, volunteer)
    await changeCampaign(campaign, { status: 'closed' })
    await scan(page, qrOf(coupon))
    await expect(result(page, 'closed')).toContainText('Акция завершена')
    await expect(result(page, 'closed')).toContainText('Организатор остановил акцию.')
    await goOn(page, 'closed', 'Понятно')
    expect(await couponRow(coupon.id)).toMatchObject({ status: 'active' })

    await changeCampaign(campaign, { status: 'live' })
    await page.clock.fastForward(4_000)
    await scan(page, qrOf(coupon))
    await expect(result(page, 'valid')).toBeVisible()
    expect(await scansOf(campaign)).toMatchObject([
      { result: 'campaign_closed', reason: 'stopped' },
      { result: 'redeemed' },
    ])
  })

  // P6-S15
  test('outside the time of redemption a coupon is left alone and the screen says when, however wrong the clock of the phone', async ({
    page,
  }) => {
    const { campaign, volunteer, coupon } = await openBuffet({ registration: [-1, 24], redeem: [1, 2] })
    const { redeem_starts_at: start } = await campaignRow(campaign)
    await page.clock.install({ time: Date.parse(inHours(2)) })
    await openScanner(page, volunteer)
    await scan(page, qrOf(coupon))
    await expect(result(page, 'closed')).toContainText('Акция ещё не началась')
    await expect(result(page, 'closed')).toContainText(`Приём купонов начнётся в ${clock(start!)}.`)
    await goOn(page, 'closed', 'Понятно')

    const end = inHours(-1)
    await changeCampaign(campaign, { redeem_starts_at: inHours(-2), redeem_ends_at: end })
    await open(page, '/scan')
    await scan(page, qrOf(coupon))
    await expect(result(page, 'closed')).toContainText('Акция завершена')
    await expect(result(page, 'closed')).toContainText(`Купоны принимались до ${clock(end)}.`)
    await goOn(page, 'closed', 'Понятно')
    expect(await scansOf(campaign)).toMatchObject([
      { result: 'campaign_closed', reason: 'not_started' },
      { result: 'campaign_closed', reason: 'ended' },
    ])
    expect(await couponRow(coupon.id)).toMatchObject({ status: 'active' })
  })

  // P6-S15
  test('a start that is put off while the scanner is open: the queue is told the new hour', async ({ page }) => {
    const { campaign, volunteer, coupon } = await openBuffet({ registration: [-1, 24], redeem: [1, 24] })
    const { redeem_starts_at: before } = await campaignRow(campaign)
    await openScanner(page, volunteer)
    await changeCampaign(campaign, { redeem_starts_at: inHours(3) })
    await scan(page, qrOf(coupon))
    await expect(result(page, 'closed')).toContainText('Акция ещё не началась')
    await expect(result(page, 'closed')).not.toContainText(clock(before!))
  })

  // P6-S15 · L5
  test('nobody redeems their own coupon, a colleague does', async ({ page }) => {
    const { school, campaign, volunteer } = await openBuffet()
    const [colleague, own] = await Promise.all([addVolunteer(school, campaign), giveCoupon(campaign, volunteer)])
    await openScanner(page, volunteer)
    await scan(page, qrOf(own))
    await expect(result(page, 'no-access')).toContainText('Свой купон погасить нельзя — попроси другого волонтёра.')
    await goOn(page, 'no-access', 'Понятно')
    expect(await couponRow(own.id)).toMatchObject({ status: 'active' })
    expect(await scansOf(campaign)).toMatchObject([{ result: 'not_authorized', reason: 'self_redeem' }])
    expect(await redeem(colleague, own.token)).toMatchObject({
      result: 'redeemed',
      holder_first_name: volunteer.firstName,
    })
  })

  // P6-S12, S15 · ROLE5
  for (const [how, end] of [
    ['has run out', endScanner],
    ['was taken back', revokeScanner],
  ] as const)
    test(`a right that ${how} while the scanner is open: no more green, and the way home`, async ({ page }) => {
      const { school, campaign, volunteer, grant, coupon } = await openBuffet()
      const next = await addToQueue(school, campaign)
      await openScanner(page, volunteer)
      await scan(page, qrOf(coupon))
      await goOn(page, 'valid', 'Сканировать дальше')

      await end(grant)
      await scan(page, qrOf(next.coupon))
      const amber = result(page, 'no-access')
      await expect(amber).toContainText('Нет доступа к сканеру')
      await expect(amber).toContainText('Твой статус координатора не активен для этой акции. Обратись к организатору.')
      await expect(amber).not.toContainText(next.student.firstName)
      expect(await couponRow(next.coupon.id)).toMatchObject({ status: 'active', redeemed_by: null })
      await amber.getByRole('link', { name: 'На главную' }).click()
      await expect(page).toHaveURL('/home')
      await open(page, '/scan')
      await expect(lock(page)).toBeVisible()
    })

  // P6-S12 · ROLE1
  test('the admin tries any campaign that runs, without being made a coordinator', async ({ page }) => {
    const { campaign, coupon } = await openBuffet()
    await openScanner(page, account('admin@qadam.test'), { path: `/scan?c=${campaign.slug}` })
    await expect(page.getByRole('heading', { level: 1, name: campaign.title })).toBeVisible()
    await scan(page, qrOf(coupon))
    await goOn(page, 'valid', 'Сканировать дальше')
    await page.getByRole('link', { name: 'Закрыть' }).click()
    await expect(page).toHaveURL('/admin')
    expect(await couponRow(coupon.id)).toMatchObject({ status: 'redeemed' })
  })

  // The network -------------------------------------------------------------------------------------------------------

  // P6-S15 · L5: no queue
  test('without network the scanner stops, keeps nothing for later, and goes on by itself', async ({
    page,
    context,
  }) => {
    const { volunteer, coupon } = await openBuffet()
    const asked = watchQuestions(page)
    const camera = await giveCamera(page)
    await openScanner(page, volunteer)
    await allowCamera(page)
    await expect(counters(page)).toBeVisible()
    expect(await camera.isOn()).toBe(true)

    await context.setOffline(true)
    const pause = page.getByTestId('scan-offline')
    await expect(pause).toContainText('Нет сети — сканер на паузе')
    await expect(pause).toContainText('Без зелёного экрана позицию не выдавай.')
    await expect.poll(camera.isOn).toBe(false)
    await scan(page, qrOf(coupon))
    await noResult(page)

    await context.setOffline(false)
    await expect(counters(page)).toBeVisible()
    await expect.poll(camera.isOn).toBe(true)
    await noResult(page)
    expect(await couponRow(coupon.id)).toMatchObject({ status: 'active' })
    await scan(page, qrOf(coupon))
    await goOn(page, 'valid', 'Сканировать дальше')
    expect(asked).toEqual([coupon.token])

    await page.getByRole('link', { name: 'Закрыть' }).click()
    await expect(page).toHaveURL('/home')
    expect(await camera.isOn()).toBe(false)
  })

  // P6-S15 · docs/04 §5.9 rule 8
  test('a phone that lay in a pocket for an hour renews its access by itself', async ({ page }) => {
    const { volunteer, coupon } = await openBuffet()
    await openScanner(page, volunteer)
    const renewed = await takeBreak(page)
    await scan(page, qrOf(coupon))
    await expect(result(page, 'valid')).toBeVisible()
    expect(await renewed()).toBe(true)
  })

  test('a session that has ended in the middle of the shift: sign in, and on with the same campaign', async ({
    page,
  }) => {
    const { campaign, volunteer, coupon } = await openBuffet()
    await openScanner(page, volunteer)
    await endSessions(volunteer)
    await takeBreak(page)
    await scan(page, qrOf(coupon))
    const sheet = page.getByTestId('scan-signed-out-sheet')
    await expect(sheet).toContainText('Нужно войти снова')
    await expect(sheet).toContainText('Позицию пока не выдавай. Войди и отсканируй купон ещё раз.')
    await checkScreen(page)
    expect(await couponRow(coupon.id)).toMatchObject({ status: 'active' })

    await sheet.getByRole('link', { name: 'Войти' }).click()
    await expect(page.getByTestId('auth-with-password')).toBeVisible()
    await hydrated(page)
    await page.getByTestId('auth-with-password').click()
    await page.getByTestId('auth-email').fill(volunteer.email)
    await page.getByTestId('auth-password').fill(volunteer.password)
    await page.getByTestId('auth-sign-in').click()
    await expect(page).toHaveURL(`/scan?c=${campaign.slug}`)
    await expect(explainer(page)).toBeVisible()
    await scan(page, qrOf(coupon))
    await expect(result(page, 'valid')).toBeVisible()
  })

  test.describe('whose answers are held up or lost', () => {
    // In WebKit `page.route` sees nothing of a page that a worker controls
    test.use({ serviceWorkers: 'block' })

    // P6-S13 · L5, N2
    test('two volunteers and one coupon in the same moment: exactly one phone turns green', async ({
      page,
      browser,
    }) => {
      const { school, campaign, volunteer, coupon } = await openBuffet()
      const colleague = await addVolunteer(school, campaign)
      const other = await browser.newPage()
      const phones = [
        { page, person: volunteer, seen: await watchResults(page) },
        { page: other, person: colleague, seen: await watchResults(other) },
      ]
      await Promise.all(phones.map((phone) => openScanner(phone.page, phone.person)))
      await inOneMoment(phones.map((phone) => phone.page))
      // One reads the QR, the other the code below it
      await Promise.all([scan(page, qrOf(coupon)), scan(other, coupon.short_code)])
      await Promise.all(phones.map((phone) => expect(phone.page.getByTestId('scan-result-button')).toBeVisible()))

      const seen = await Promise.all(phones.map((phone) => phone.seen()))
      expect(seen.flat().sort()).toEqual(['used', 'valid'])
      const [green, red] = seen[0]![0] === 'valid' ? phones : phones.toReversed()
      expect(await couponRow(coupon.id)).toMatchObject({ status: 'redeemed', redeemed_by: green!.person.id })
      await expect(result(red!.page, 'used')).toContainText(`Сканер: ${shortName(green!.person)}`)
      expect((await scansOf(campaign)).map((row) => row.result).sort()).toEqual(['already_used', 'redeemed'])
      expect(await campaignRow(campaign)).toMatchObject({ redeemed_count: 1 })
    })

    const noAnswer = (page: Page) => page.getByTestId('scan-timeout-sheet')

    // P6-S15 · «no optimistic green»
    test('while the server is slow the phone says so, looks at no other coupon, and is green only when the answer is there', async ({
      page,
    }) => {
      const { school, campaign, volunteer, student, coupon } = await openBuffet()
      const next = await addToQueue(school, campaign)
      const asked = watchQuestions(page)
      await giveCamera(page)
      await page.clock.install()
      await openScanner(page, volunteer)
      await allowCamera(page)
      await expect(counters(page)).toBeVisible()
      const answers = await holdAnswers(page)
      await stopClock(page)
      const checking = page.getByTestId('scan-checking')

      await scan(page, qrOf(coupon))
      await expect.poll(answers.count).toBe(1)
      await page.clock.runFor(299)
      await expect(checking).toHaveCount(0) // a quick answer needs no word
      await page.clock.runFor(1)
      await expect(checking).toHaveText('Проверяем…')
      await page.clock.runFor(3_700)
      await expect(checking).toHaveText('Сервер отвечает медленно…')
      await scan(page, qrOf(next.coupon))
      await noResult(page)
      await answers.deliver()
      await expect(result(page, 'valid')).toContainText(student.firstName)
      await expect(checking).toHaveCount(0)
      expect(asked).toEqual([coupon.token])
      expect(await couponRow(next.coupon.id)).toMatchObject({ status: 'active' })
    })

    // P6-S15, S16
    test('a typed code on a slow network: the sheet says that it is being checked, and it is asked once', async ({
      page,
    }) => {
      const { volunteer, coupon } = await openBuffet()
      const asked = watchQuestions(page)
      await page.clock.install()
      await openScanner(page, volunteer)
      const answers = await holdAnswers(page)
      await page.getByTestId('scan-manual-open').click()
      await codeField(page).fill(coupon.short_code)
      await stopClock(page)
      await codeField(page).press('Enter')
      await expect.poll(answers.count).toBe(1)
      await page.clock.runFor(300)
      await expect(page.getByTestId('scan-manual-sheet').getByTestId('scan-checking')).toHaveText('Проверяем…')
      await codeField(page).press('Enter')
      await noResult(page)
      await answers.deliver()
      await expect(result(page, 'valid')).toBeVisible()
      expect(asked).toEqual([coupon.short_code])
    })

    // P6-S15 · L5
    test('no answer in three tries is no colour, a late one is not heard, and «Повторить» finds the one item', async ({
      page,
    }) => {
      const { campaign, volunteer, coupon } = await openBuffet()
      const [asked, seen] = [watchQuestions(page), await watchResults(page)]
      await page.clock.install()
      await openScanner(page, volunteer)
      const answers = await holdAnswers(page)
      await stopClock(page)
      await scan(page, qrOf(coupon))
      for (const [attempt, pause] of [500, 1_000, 0].entries()) {
        await expect.poll(answers.count).toBe(attempt + 1)
        await page.clock.runFor(7_999)
        await expect(noAnswer(page)).toBeHidden()
        await page.clock.runFor(1)
        await page.clock.runFor(pause)
      }
      await expect(noAnswer(page)).toContainText('Нет ответа от сервера')
      await expect(noAnswer(page)).toContainText('Позицию пока не выдавай. Повтори проверку.')
      expect(await couponRow(coupon.id)).toMatchObject({ status: 'redeemed' }) // what nobody at the buffet knows

      await answers.deliver()
      await expect(noAnswer(page)).toBeVisible()
      await page.getByTestId('scan-retry').click()
      await expect(result(page, 'given-by-you')).toContainText('Позиция по этому купону — одна.')
      expect(await seen()).toEqual(['given-by-you'])
      expect(asked).toEqual(Array(4).fill(coupon.token))
      expect((await scansOf(campaign)).map((row) => row.result)).toEqual([
        'redeemed',
        'already_used',
        'already_used',
        'already_used',
      ])
      expect(await campaignRow(campaign)).toMatchObject({ redeemed_count: 1 })
    })

    // P6-S15 · L5
    test('an answer that is lost on its way does not make a second green: the phone asks again by itself', async ({
      page,
    }) => {
      const { campaign, volunteer, coupon } = await openBuffet()
      const [asked, seen] = [watchQuestions(page), await watchResults(page)]
      await openScanner(page, volunteer)
      await loseNextAnswer(page)
      await scan(page, qrOf(coupon))
      await expect(result(page, 'given-by-you')).toContainText('Если ещё не выдана — выдай.')
      expect(await seen()).toEqual(['given-by-you'])
      expect(asked).toEqual([coupon.token, coupon.token])
      expect(await scansOf(campaign)).toMatchObject([
        { result: 'redeemed' },
        { result: 'already_used', self_repeat: true },
      ])
      expect(await campaignRow(campaign)).toMatchObject({ redeemed_count: 1 })
    })

    // P6-S15 · L5
    test('the network goes while a coupon is being checked: no colour, and the question is still there afterwards', async ({
      page,
      context,
    }) => {
      const { volunteer, coupon } = await openBuffet()
      const [asked, seen] = [watchQuestions(page), await watchResults(page)]
      await openScanner(page, volunteer)
      const answers = await holdAnswers(page)
      await scan(page, qrOf(coupon))
      await expect.poll(answers.count).toBe(1)
      await context.setOffline(true)
      await expect(page.getByTestId('scan-offline')).toBeVisible()
      await answers.lose()
      await expect.poll(() => asked.length).toBe(3)
      await expect(noAnswer(page)).toBeHidden() // the pause is what counts

      await context.setOffline(false)
      await expect(noAnswer(page)).toBeVisible()
      await checkScreen(page)
      await page.getByTestId('scan-retry').click()
      await expect(result(page, 'given-by-you')).toBeVisible()
      expect(await seen()).toEqual(['given-by-you'])
    })
  })

  // The shift ---------------------------------------------------------------------------------------------------------

  // P6-S17 · N6
  test('«Моя смена» counts what I and the others have handed out, and names no student', async ({ page }) => {
    const { school, campaign, volunteer, student, coupon } = await openBuffet()
    const colleague = await addVolunteer(school, campaign)
    const queue = await Promise.all([1, 2, 3].map(() => addToQueue(school, campaign)))
    const [second, third] = queue
    for (const { coupon } of [second!, third!]) await redeem(colleague, coupon.token)
    await giveCamera(page)
    await page.clock.install()
    await openScanner(page, volunteer)
    await allowCamera(page)
    await expect(counters(page)).toHaveText('Выдано: 4 · ты: 0')

    await scan(page, qrOf(coupon))
    await goOn(page, 'valid', 'Сканировать дальше')
    await expect(counters(page)).toHaveText('Выдано: 4 · ты: 1') // at once, not with the next count
    await scan(page, qrOf(second!.coupon))
    await goOn(page, 'used', 'Понятно')
    await scan(page, 'https://pay.kaspi.kz/x')
    await goOn(page, 'unknown', 'Понятно')
    await page.clock.fastForward(4_000)
    await scan(page, qrOf(coupon))
    await goOn(page, 'given-by-you', 'Сканировать дальше')

    await page.getByTestId('scan-shift-open').click()
    const sheet = page.getByTestId('scan-shift-sheet')
    await expect(sheet.getByRole('heading', { name: 'Моя смена' })).toBeVisible()
    const numbers = sheet.getByTestId('scan-shift-numbers')
    const number = (label: string): Locator =>
      numbers.locator('dl > div').filter({ hasText: label }).getByRole('definition')
    await expect(number('Повторов отклонено')).toHaveText('1') // my own repeat within a minute is none
    await expect(number('Всего погашено')).toHaveText('3')
    await expect(number('Выдано купонов')).toHaveText('4')
    await expect(numbers).toContainText(/^1\s+погашено тобой/)
    await expect(numbers).toContainText('Погашено 3 из 4')
    const team = sheet.getByTestId('scan-shift-team').getByRole('listitem')
    await expect(team).toHaveCount(2)
    await expect(team.nth(0)).toContainText(new RegExp(`${shortName(colleague)}.*2$`))
    await expect(team.nth(1)).toContainText(new RegExp(`${shortName(volunteer)}.*1$`))
    const recent = sheet.getByTestId('scan-shift-recent').getByRole('listitem')
    await expect(recent).toContainText(['Повтор (твой)', 'Не найден', 'Повтор', 'Погашен'])
    for (const { firstName } of [student, ...queue.map((one) => one.student)])
      await expect(sheet).not.toContainText(firstName)

    await page.getByTestId('scan-shift-back').click()
    await expect(sheet).toBeHidden()
    await addToQueue(school, campaign)
    await page.clock.fastForward(10_000)
    await expect(counters(page)).toHaveText('Выдано: 5 · ты: 1')
  })

  // P6-S13 · N6, N9: the names of students, their tokens and codes are for the counter only
  test('a green screen names the student by first name and class only, and none of it stays on the phone or is sent on', async ({
    page,
  }) => {
    const { volunteer, student, coupon } = await openBuffet()
    await openScanner(page, volunteer)
    const isQuestion = (url: string) => url.endsWith('/rpc/redeem_coupon')
    const sent: string[] = []
    page.on('request', (r) => {
      if (!isQuestion(r.url())) sent.push(`${r.url()} ${r.postData() ?? ''}`)
    })
    const answer = page.waitForResponse((r) => isQuestion(r.url()) && r.request().method() === 'POST')
    const counted = page.waitForRequest((r) => r.method() === 'POST' && new URL(r.url()).pathname === '/scan')
    await scan(page, qrOf(coupon))
    await expect(result(page, 'valid')).toContainText(`${student.firstName}, 9 класс`)
    const told = await (await answer).text()
    for (const secret of [student.lastName, student.pseudonym, student.email, student.id, coupon.id])
      expect(told).not.toContain(secret)

    await goOn(page, 'valid', 'Сканировать дальше')
    await counted
    const left = await page.evaluate(() =>
      [document.documentElement.outerHTML, document.title, location.href, { ...localStorage }, { ...sessionStorage }]
        .map((part) => (typeof part === 'string' ? part : JSON.stringify(part)))
        .join('\n'),
    )
    expect(left).toContain('scan-manual-open')
    expect(sent.join('\n')).toContain('latencyMs')
    for (const secret of [student.firstName, coupon.token, coupon.short_code]) {
      expect(left).not.toContain(secret)
      expect(sent.join('\n')).not.toContain(secret)
    }
  })

  // docs/02 §7.26
  test('without «Автопереход к камере» green waits for the button, also after a reload', async ({ page }) => {
    const { volunteer, coupon } = await openBuffet()
    await giveCamera(page)
    await page.clock.install()
    await openScanner(page, volunteer, { autoReturn: true })
    await allowCamera(page)
    await page.getByTestId('scan-settings-open').click()
    const back = page.getByTestId('scan-auto-return')
    await expect(back).toBeChecked()
    await back.click()
    await expect(back).not.toBeChecked()

    await open(page, '/scan')
    await scan(page, qrOf(coupon))
    await expect(result(page, 'valid')).toBeVisible()
    await page.clock.fastForward(60_000)
    await goOn(page, 'valid', 'Сканировать дальше')
  })

  // Several campaigns, and the other scanner -----------------------------------------------------------------------------

  // P6-S12
  test('who scans for two campaigns finds both in the profile and chooses one; a link to one opens it', async ({
    page,
  }) => {
    const { school, campaign, volunteer } = await openBuffet()
    const other = await createCampaign({ school_id: school })
    await makeScanner(other, volunteer)
    await enter(page, volunteer)
    await open(page, '/me')
    const row = page.getByTestId('me-scanner-row')
    for (const { title } of [campaign, other]) await expect(row).toContainText(`Ты координатор акции «${title}» до `)
    await row.click()
    const picker = page.getByTestId('scan-picker')
    await expect(picker.getByRole('heading', { name: 'Выбери акцию' })).toBeVisible()
    await expect(picker.getByRole('listitem')).toHaveCount(2)
    await expect(picker).toContainText(`Ты координатор акции «${other.title}» до `)
    await picker.getByRole('link', { name: other.title }).click()
    await expect(page).toHaveURL(`/scan?c=${other.slug}`)
    await expect(page.getByRole('heading', { level: 1, name: other.title })).toBeVisible()

    await open(page, `/scan?c=${campaign.slug}`)
    await expect(page.getByRole('heading', { level: 1, name: campaign.title })).toBeVisible()
    await open(page, '/scan?c=nobody-knows-it')
    await expect(picker).toBeVisible()
  })

  // P6-S12, P3-S13 · F2.3
  test('a volunteer of the buffet who also helps at an action marks its participants with the other scanner', async ({
    page,
  }) => {
    const { school, campaign, volunteer, student, coupon } = await openBuffet()
    const teacher = await join(school, { role: 'teacher' })
    const action = await createAction(teacher, { school_id: school })
    await grantCoordinator(await clientFor(teacher), action, volunteer)
    const signup = { initiative_id: action.id, user_id: student.id, status: 'registered' } as const
    expect((await service.from('initiative_signups').insert(signup)).error).toBeNull()

    await openScanner(page, volunteer)
    await page.getByTestId('scan-attendance').filter({ visible: true }).click()
    await expect(page).toHaveURL(`/scan?initiative=${action.id}`)
    await expect(page.getByTestId('attendance-board')).toBeVisible()
    await scan(page, qrOf(coupon))
    await expect(page.getByTestId('toast').filter({ hasText: 'Код не подходит' })).toBeVisible()
    await scan(page, await participantQr(student))
    await expect(page.getByTestId('toast').filter({ hasText: `${shortName(student)} — на месте` })).toBeVisible()
    expect(await signupOf(action, student)).toMatchObject({ status: 'attended', attendance_marked_by: volunteer.id })
    expect(await couponRow(coupon.id)).toMatchObject({ status: 'active' })
    expect(await scansOf(campaign)).toEqual([])
  })

  // The camera --------------------------------------------------------------------------------------------------------

  // P6-S12, S13, §9 steps 3 and 5 · FLOW1
  test('the QR on the phone of the student is read by the camera of the volunteer, and the coupon there is used', async ({
    page,
    browser,
  }) => {
    test.slow()
    const { campaign, volunteer, student, coupon } = await openBuffet()
    const phone = await browser.newPage()
    await enter(phone, student)
    await phone.goto(`/me/coupon?c=${campaign.slug}`)
    const card = phone.getByTestId('coupon-card')
    await expect(card).toHaveAttribute('data-status', 'active')
    const qr = await phone.getByTestId('coupon-qr').screenshot()

    const camera = await giveCamera(page)
    await openScanner(page, volunteer)
    await allowCamera(page)
    await expect(counters(page)).toBeVisible()
    await camera.show(qr)
    // The first look loads the decoder, and Chromium on a Mac takes 3 s to notice that its own one is silent
    await expect(result(page, 'valid')).toContainText(student.firstName, { timeout: 20_000 })
    expect(await couponRow(coupon.id)).toMatchObject({ status: 'redeemed', redeemed_by: volunteer.id })
    await expect(card).toHaveAttribute('data-status', 'redeemed', { timeout: 10_000 })
    await expect(card).toContainText('Купон использован')
  })

  // P6-S12, S16
  test('a camera that was refused: how to allow it, a typed code meanwhile, and a second try', async ({
    page,
    browserName,
  }) => {
    const { volunteer, coupon } = await openBuffet()
    const camera = await giveCamera(page, { fault: 'NotAllowedError' })
    await openScanner(page, volunteer)
    await allowCamera(page)
    const problem = page.getByRole('alert').filter({ hasText: 'Нет доступа к камере' })
    await expect(problem).toContainText(
      browserName === 'webkit' ? 'iPhone: aA в адресной строке' : 'Android: значок слева от адреса',
    )
    await typeCode(page, coupon.short_code)
    await goOn(page, 'valid', 'Сканировать дальше')

    await camera.repair()
    await page.getByRole('button', { name: 'Попробовать снова' }).click()
    await expect(counters(page)).toHaveText('Выдано: 1 · ты: 1')
    expect(await camera.asked()).toBe(2)
  })

  // P6-S12
  test('no camera, or one that another app holds: the screen says which, and a second try is there where it helps', async ({
    page,
  }) => {
    const { volunteer } = await openBuffet()
    await giveCamera(page, { fault: 'NotFoundError' })
    await openScanner(page, volunteer)
    await allowCamera(page)
    const problem = page.getByRole('alert').filter({ hasText: 'Камера' })
    const again = page.getByRole('button', { name: 'Попробовать снова' })
    await expect(problem).toContainText('Камера не найдена.')
    await expect(problem.getByTestId('scan-manual-open')).toHaveText('Ввести код вручную')
    await expect(again).toHaveCount(0)

    const camera = await giveCamera(page, { fault: 'NotReadableError' })
    await open(page, '/scan')
    await allowCamera(page)
    await expect(problem).toContainText('Камера занята другим приложением.')
    await camera.repair()
    await again.click()
    await expect(counters(page)).toBeVisible()
  })

  // P6-S12
  test('the torch is offered only when the camera has one', async ({ page }) => {
    const { volunteer } = await openBuffet()
    const torch = page.getByRole('button', { name: 'Фонарик' })
    const scanning = page.locator('section[data-status="scanning"]')
    await giveCamera(page)
    await openScanner(page, volunteer)
    await allowCamera(page)
    await expect(scanning).toBeVisible()
    await expect(torch).toHaveCount(0)

    const camera = await giveCamera(page, { torch: true })
    await open(page, '/scan')
    await allowCamera(page)
    await expect(torch).toHaveAttribute('aria-pressed', 'false')
    await torch.click()
    await expect(torch).toHaveAttribute('aria-pressed', 'true')
    expect(await camera.torch()).toBe(true)
  })

  // P6-S13 · docs/04 §4.8
  test('the hand feels it too: one vibration for green, two for a refusal', async ({ page }) => {
    const { volunteer, coupon } = await openBuffet()
    const felt = await watchVibrations(page)
    await openScanner(page, volunteer)
    await typeCode(page, coupon.short_code) // a phone that nobody has touched may not vibrate
    await goOn(page, 'valid', 'Сканировать дальше')
    await scan(page, 'https://pay.kaspi.kz/x')
    await goOn(page, 'unknown', 'Понятно')
    expect(await felt()).toEqual([60, [80, 60, 80]])
  })

  // Every screen ------------------------------------------------------------------------------------------------------

  // P6 §6.12, §8 · N7, N8
  test('what comes before a scan fits a phone and can be read out', async ({ page }) => {
    test.slow()
    const { school, campaign, volunteer } = await openBuffet()
    await makeScanner(await createCampaign({ school_id: school }), volunteer)
    await giveCamera(page, { fault: 'NotAllowedError' })
    await enter(page, volunteer)
    await open(page, '/scan')
    await expect(page.getByTestId('scan-picker')).toBeVisible()
    await checkScreen(page)
    await open(page, `/scan?c=${campaign.slug}`)
    await expect(explainer(page)).toBeVisible()
    await checkScreen(page)
    await typeCode(page, '7K2')
    await expect(page.getByTestId('scan-manual-sheet')).toContainText('В коде 8 символов.')
    await checkScreen(page)
    await page.getByRole('button', { name: 'Отмена' }).click()
    await allowCamera(page)
    await expect(page.getByRole('alert').filter({ hasText: 'Нет доступа к камере' })).toBeVisible()
    await checkScreen(page)
  })

  test('the picture of the camera and what opens over it fit a phone and can be read out', async ({
    page,
    context,
  }) => {
    test.slow()
    const { school, campaign, volunteer, coupon } = await openBuffet()
    await redeem(await addVolunteer(school, campaign), (await addToQueue(school, campaign)).coupon.token)
    await giveCamera(page)
    await openScanner(page, volunteer)
    await allowCamera(page)
    await expect(counters(page)).toBeVisible()
    await checkScreen(page)
    await scan(page, qrOf(coupon))
    await goOn(page, 'valid', 'Сканировать дальше')
    await page.getByTestId('scan-shift-open').click()
    await expect(page.getByTestId('scan-shift-recent')).toBeVisible()
    await checkScreen(page)
    await page.getByTestId('scan-shift-back').click()
    await page.getByTestId('scan-settings-open').click()
    await expect(page.getByTestId('scan-sound')).toBeVisible()
    await checkScreen(page)
    await page.keyboard.press('Escape')
    await context.setOffline(true)
    await expect(page.getByTestId('scan-offline')).toBeVisible()
    await checkScreen(page)
    await context.setOffline(false)
  })

  test('every result fits a phone and can be read out', async ({ page }) => {
    test.slow()
    const { school, campaign, volunteer, coupon } = await openBuffet()
    const colleague = await addVolunteer(school, campaign)
    const [mine, theirs, last] = await Promise.all([1, 2, 3].map(() => addToQueue(school, campaign)))
    const own = await giveCoupon(campaign, volunteer)
    await redeem(colleague, theirs!.coupon.token)
    await openScanner(page, volunteer)
    const look = async (code: string, name: string, button: string) => {
      await scan(page, code)
      await expect(result(page, name)).toBeVisible()
      await checkScreen(page)
      await goOn(page, name, button)
    }
    await look(qrOf(coupon), 'valid', 'Сканировать дальше')
    await redeem(volunteer, mine!.coupon.token) // a moment ago, on another phone
    await look(qrOf(mine!.coupon), 'given-by-you', 'Сканировать дальше')
    await look(qrOf(theirs!.coupon), 'used', 'Понятно')
    await look(`${BASE_URL}/go/launch`, 'registration-qr', 'Понятно')
    await look(qrOf(own), 'no-access', 'Понятно')
    await changeCampaign(campaign, { status: 'closed' })
    await look(qrOf(last!.coupon), 'closed', 'Понятно')
  })
})
