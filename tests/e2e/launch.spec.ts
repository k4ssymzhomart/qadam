import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import kk from '../../messages/kk.json'
import ru from '../../messages/ru.json'
import {
  campaignRow,
  changeCampaign,
  couponOf,
  couponRow,
  createCampaign,
  giveCoupon,
  redeem,
  scansOf,
  type Campaign,
  type CampaignOptions,
} from './fixtures/campaigns'
import { createOfficer } from './fixtures/committee'
import {
  codesOn,
  createNewcomer,
  dropLaunch,
  IN_APP,
  LATE_RETURN,
  launchCookieOf,
  meetGoogle,
  ON_ITS_OWN,
  openHall,
  profileOf,
  savedCoupons,
  underServiceWorker,
  watchPosts,
} from './fixtures/launch'
import { needsMail } from './fixtures/mail'
import { createSchool, join } from './fixtures/moderation'
import { addToQueue, enter, NOBODYS, openBuffet, watchVibrations } from './fixtures/scan'
import { signIn } from './fixtures/sign-in'
import { BINOM, service, type TestUser } from './fixtures/users'
import { BASE_URL, hydrated, overflows, smallTargets, squeezed } from './helpers'

// P6-S7 to S11, S21 · F1.1, L1, L2, L5, L6, N2, N3, N6: a student on the way from the big screen to the buffet. Google is
// not automated: a stand-in sends people back through the real callback (fixtures/launch.ts). The volunteers are in
// p6-scan.spec.ts, with the coupon that nobody has and the phone that is scanned by a real camera.
test.use({ serviceWorkers: 'block' }) // it would answer in the place of `page.route`; «without network» lets it in
test.afterEach(({ context }) => dropLaunch(context))

const open = async (page: Page, path: string) => {
  await page.goto(path)
  await hydrated(page)
}
const HOUR = 3_600_000
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString()
/** The time of Almaty: `2026-12-27T08:44:10.000Z` */
const almaty = (iso: string) => new Date(Date.parse(iso) + 5 * HOUR).toISOString()
const clock = (iso: string) => almaty(iso).slice(11, 16)
/** «28.12», or nothing when it is today */
const otherDay = (iso: string) => {
  const day = almaty(iso).slice(0, 10)
  return day === almaty(new Date().toISOString()).slice(0, 10) ? '' : `${day.slice(8)}.${day.slice(5, 7)}`
}
const moment = (iso: string) => (otherDay(iso) ? `${otherDay(iso)}, ${clock(iso)}` : clock(iso))
/** `XXXX-XXXX`, as it stands under the QR */
const printed = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`

/** Inside the sentence of the consent, so they are as high as its lines */
const IN_A_SENTENCE = [ru, kk].flatMap(({ launch: { go } }) => [`${go.terms} (`, `${go.privacy} (`])
/** Once for every screen: at 390 × 844, and in the wide layout of Desktop Chrome */
const checkScreen = async (page: Page) => {
  if (page.viewportSize()!.width < 768) await page.setViewportSize({ width: 390, height: 844 })
  expect(await overflows(page)).toEqual([])
  const small = await smallTargets(page)
  expect(small.filter((target) => !IN_A_SENTENCE.some((link) => target.startsWith(link)))).toEqual([])
  expect(await squeezed(page)).toEqual([])
  const { violations } = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
  const serious = violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')
  expect(serious.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(' | ')}`)).toEqual([])
}

const state = (page: Page) => page.getByTestId('go-state')
const form = (page: Page) => page.getByTestId('go-form')
const firstName = (page: Page) => page.getByTestId('go-first-name')
const lastName = (page: Page) => page.getByTestId('go-last-name')
const toGoogle = (page: Page) => page.getByTestId('go-google-submit')
const notice = (page: Page) => page.getByTestId('go-auth-notice')
const claiming = (page: Page) => page.getByTestId('go-claiming')
const card = (page: Page) => page.getByTestId('coupon-card')
const cardStatus = (page: Page) => page.getByTestId('coupon-card-status')
const refusal = (page: Page) => page.getByTestId('coupon-state')
/** The coupon that is on the screen, by its code */
const code = (page: Page) => page.getByTestId('coupon-short-code')

const openCoupon = async (page: Page, { slug }: Campaign) => {
  await open(page, `/me/coupon?c=${slug}`)
  await expect(card(page)).toBeVisible()
}

const REQUIRED = 'Заполни имя, фамилию и выбери класс.'
const CONSENT = 'Чтобы продолжить, отметь согласие.'
const fillIn = async (page: Page, { first = 'Аружан', last = 'Сейтқали', grade = 9 } = {}) => {
  await firstName(page).fill(first)
  await lastName(page).fill(last)
  await page.getByTestId(`go-grade-${grade}`).check()
  await page.getByTestId('go-consent').check()
}

// The page behind the QR of the big screen -------------------------------------------------------------------------------

// P6-S7, S8, §9 step 1 · F1.1, L1, N3
test('a guest finds one short form, one button for Google, and nowhere a field for an e-mail', async ({ page }) => {
  await open(page, '/go/launch')
  await expect(page).toHaveTitle('Купон в буфет · Qadam')
  await expect(state(page)).toHaveAttribute('data-state', 'open')
  await expect(state(page)).toContainText('Купон в буфет за 30 секунд')
  await expect(state(page)).toContainText('появится в твоём кабинете. Один купон на человека.')
  await expect(page.getByTestId('go-remaining')).toHaveText(/^Остал(ся|ось) \d+ купон(а|ов)?$/)
  await expect(page.getByTestId('go-test-ribbon')).toHaveText('Тестовый режим — купоны не настоящие')

  await expect(form(page).getByRole('textbox')).toHaveCount(2)
  await expect(form(page).getByRole('radio')).toHaveCount(7) // 5 to 11
  await expect(form(page).getByRole('checkbox')).toHaveCount(1)
  await expect(form(page)).toContainText('Школа BINOM')
  await expect(form(page).getByRole('button')).toHaveText(['Продолжить с Google'])
  await expect(toGoogle(page)).toBeVisible()
  await expect(form(page)).toContainText('Google покажет адрес …supabase.co — это наш сервер входа, всё в порядке.')
  await expect(
    page.locator('input').and(page.locator('[type="email"], [name*="mail"], [autocomplete="email"]')),
  ).toHaveCount(0)
  await expect(page.getByTestId('go-landing')).not.toContainText(/почт|письм|e-?mail/i)

  await expect(page.getByTestId('go-have-account')).toHaveAttribute('href', '/login?next=/go/launch')
  await expect(page.getByRole('link', { name: 'Я учитель' })).toHaveAttribute('href', '/signup?role=teacher')
  await expect(page.getByRole('link', { name: 'Я не из этой школы' })).toHaveAttribute('href', '/signup')
  await checkScreen(page)
})

// P6-S7, §9 step 1 · F1.1, L1
test('an empty form says what is missing, leads there, and nobody is sent to Google', async ({ page, context }) => {
  const { slug } = await createCampaign()
  const visits = await meetGoogle(context, 'refused')
  const net = await watchPosts(page)
  await open(page, `/go/${slug}`)
  await toGoogle(page).click()
  await expect(form(page).getByText(REQUIRED)).toHaveCount(1)
  await expect(form(page).getByText(CONSENT)).toBeVisible()
  await expect(firstName(page)).toBeFocused()
  await expect(firstName(page)).toHaveAttribute('aria-invalid', 'true')
  await checkScreen(page)

  await firstName(page).fill('Аружан')
  await expect(form(page).getByText(REQUIRED)).toHaveCount(1) // surname and class are still missing
  await lastName(page).fill('Сейтқали')
  await page.getByTestId('go-grade-9').check()
  await expect(form(page).getByText(REQUIRED)).toHaveCount(0)
  await toGoogle(page).click()
  await expect(form(page).getByText(CONSENT)).toBeVisible()
  await expect(page.getByTestId('go-consent')).toBeFocused()
  await page.getByTestId('go-consent').check()
  await expect(form(page).getByText(CONSENT)).toHaveCount(0)
  expect(net.count).toBe(0)
  expect(visits).toEqual([])
})

// P6-S7 · F1.1, docs/02 §7.24
test('the rules and the privacy policy open over the form, and nothing that was typed is lost', async ({ page }) => {
  const { slug } = await createCampaign()
  await open(page, `/go/${slug}`)
  await firstName(page).fill('Аружан')
  await page.getByTestId('go-grade-9').check()
  const sheet = page.getByTestId('go-legal-sheet')
  for (const [link, words] of [
    ['Правила', /Правила/],
    ['Политику конфиденциальности', /персональн/i],
  ] as const) {
    await form(page).getByRole('link', { name: link }).click()
    await expect(sheet).toContainText(words)
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
  }
  await expect(page).toHaveURL(`/go/${slug}`)
  await expect(firstName(page)).toHaveValue('Аружан')
  await expect(page.getByTestId('go-grade-9')).toBeChecked()
})

// P6 §6 · N1, N2
test('in Kazakh the form, its errors and the coupon are in Kazakh and fit the screen', async ({ page }) => {
  const { go, profile, coupon } = kk.launch
  const { campaign, student } = await openHall()
  await open(page, `/go/${campaign.slug}`)
  await page.getByTestId('lang-option-kk').filter({ visible: true }).first().click() // the footer has them again
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(go.title)
  await toGoogle(page).click()
  await expect(form(page).getByText(profile.errRequired)).toHaveCount(1)
  await expect(form(page).getByText(profile.errConsent)).toBeVisible()
  await checkScreen(page)
  await enter(page, student)
  await page.goto(`/go/${campaign.slug}`)
  await expect(card(page)).toContainText(coupon.activeBody)
  await checkScreen(page)
})

// P6-S7 · L1, docs/04 §3.7: a hall full of phones on one mast
test('what is typed while the scripts are still on their way stays in the form and goes to Google', async ({
  page,
  context,
}) => {
  const { slug } = await createCampaign()
  const visits = await meetGoogle(context, 'refused')
  let release = () => {}
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/_next/static/**/*.js', async (route) => {
    await released
    await route.continue()
  })
  await page.goto(`/go/${slug}`, { waitUntil: 'commit' })
  await fillIn(page, { first: 'Аружан', last: 'Сейтқали', grade: 10 })
  release()
  await hydrated(page)
  await expect(firstName(page)).toHaveValue('Аружан')
  await expect(lastName(page)).toHaveValue('Сейтқали')
  await expect(page.getByTestId('go-grade-10')).toBeChecked()
  await expect(page.getByTestId('go-consent')).toBeChecked()
  await toGoogle(page).click()
  await expect(page.getByRole('heading', { name: 'disallowed_useragent' })).toBeVisible()
  expect(visits).toHaveLength(1)
})

test.describe('without the scripts, or before they are there', () => {
  test.use({ javaScriptEnabled: false })

  // P6-S7 · F1.1, L1, N6
  test('the form says what is missing, keeps what was typed, and leads to Google with a cookie for 15 minutes', async ({
    page,
    browserName,
  }) => {
    const { slug } = await createCampaign()
    await page.goto(`/go/${slug}`)
    await firstName(page).fill('Аружан')
    await page.getByTestId('go-grade-8').check()
    await toGoogle(page).click()
    await expect(form(page).getByText(REQUIRED)).toHaveCount(1)
    await expect(form(page).getByText(CONSENT)).toBeVisible()
    await expect(page).toHaveURL(`/go/${slug}`)
    await expect(firstName(page)).toHaveValue('Аружан')
    await expect(page.getByTestId('go-grade-8')).toBeChecked()

    await lastName(page).fill('Сейтқали')
    await page.getByTestId('go-consent').check()
    const answer = page.waitForResponse((response) => response.request().method() === 'POST')
    await toGoogle(page).click()
    const cookie = await launchCookieOf(await answer)
    // Local Auth has no Google, so the way ends there
    await page.waitForURL('**/auth/v1/authorize?**')
    const asked = new URL(page.url())
    const back = new URL(asked.searchParams.get('redirect_to')!)
    expect(asked.searchParams.get('provider')).toBe('google')
    expect([back.origin, back.pathname, back.search]).toEqual([
      BASE_URL,
      '/auth/callback',
      `?next=${encodeURIComponent(`/go/${slug}`)}`,
    ])
    expect(decodeURIComponent(page.url())).not.toMatch(/Аружан|Сейтқали/) // the names are in the cookie alone
    // The answer is the same for every browser, only WebKit does not show the headers of one that leads on
    if (browserName === 'chromium')
      for (const part of [/; Path=\/;/i, /; Max-Age=900;/i, /; HttpOnly/i, /; SameSite=lax/i])
        expect(cookie).toMatch(part)
  })

  // P6-S9 · L2, L6
  test('the button that asks for the coupon comes by itself, and from an old page it gives the same coupon', async ({
    page,
    context,
  }) => {
    const { campaign, student } = await openHall()
    await enter(page, student)
    const old = await context.newPage()
    for (const tab of [page, old]) await tab.goto(`/go/${campaign.slug}`)
    for (const tab of [page, old]) {
      const button = claiming(tab).getByRole('button', { name: 'Получить купон' })
      await expect(button).toHaveCSS('opacity', '1') // it fades in after two seconds
      await button.click()
      await expect(tab).toHaveURL(`/me/coupon?c=${campaign.slug}`)
      const coupon = await couponOf(campaign, student)
      await expect(code(tab)).toHaveText(printed(coupon!.short_code))
    }
    expect((await campaignRow(campaign)).issued_count).toBe(1)
  })
})

// The states of a campaign ----------------------------------------------------------------------------------------------

type Shown = {
  what: string
  options: CampaignOptions
  /** Changed after it was made */
  then?: Parameters<typeof changeCampaign>[1]
  state: string
  title: string | ((row: Awaited<ReturnType<typeof campaignRow>>) => string)
  body: string
  /** The only action of a page without a form */
  action?: [name: string, href: string]
}
const opensAt = ({ registration_starts_at: at }: Awaited<ReturnType<typeof campaignRow>>) =>
  `Купоны откроются ${otherDay(at!) ? `${otherDay(at!)} ` : ''}в ${clock(at!)}`
const OVER = {
  title: 'Выдача купонов завершена',
  body: 'Но Qadam остаётся: записывайся на волонтёрские акции и собирай портфолио.',
  action: ['Открыть Qadam', '/'],
} satisfies Partial<Shown>
const STATES: readonly Shown[] = [
  {
    what: 'that is open, in earnest and without a limit',
    options: { mode: 'live', max_coupons: null },
    state: 'open',
    title: 'Купон в буфет за 30 секунд',
    body: 'Войди — и купон на «1 позиция в буфете» появится в твоём кабинете. Один купон на человека.',
  },
  {
    what: 'that begins later',
    options: { registration: [0.4, 24] },
    state: 'not_started',
    title: opensAt,
    body: 'Зарегистрируйся сейчас — купон появится сам, когда акция начнётся.',
  },
  {
    what: 'that begins on another day',
    options: { registration: [48, 60] },
    state: 'not_started',
    title: opensAt,
    body: 'Зарегистрируйся сейчас — купон появится сам, когда акция начнётся.',
  },
  {
    what: 'that is paused',
    options: { issuance_paused: true },
    state: 'paused',
    title: 'Выдача на паузе',
    body: 'Организатор приостановил выдачу. Обнови страницу через пару минут.',
  },
  {
    what: 'that has no coupons left',
    options: { max_coupons: 5 },
    then: { issued_count: 5 },
    state: 'out_of_stock',
    title: 'Купоны закончились',
    body: 'Все 5 купонов уже разобрали. Регистрация открыта — в Qadam много других акций.',
    action: ['Зарегистрироваться', '/signup?role=student'],
  },
  {
    what: 'whose coupons are no longer given out',
    options: { registration: [-5, -1], redeem: [-5, 5] },
    state: 'issuing_ended',
    ...OVER,
  },
  { what: 'that was stopped', options: { status: 'closed' }, state: 'stopped', ...OVER },
]

// P6-S7, S3 · L1, docs/04 §4.2
for (const { what, options, then, state: name, title, body, action } of STATES)
  test(`a guest at a campaign ${what} reads what goes on and what to do`, async ({ page }) => {
    const campaign = await createCampaign(options)
    if (then) await changeCampaign(campaign, then)
    const row = await campaignRow(campaign)
    await open(page, `/go/${campaign.slug}`)
    await expect(state(page)).toHaveAttribute('data-state', name)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(typeof title === 'string' ? title : title(row))
    await expect(state(page)).toContainText(body)
    await expect(page.getByTestId('go-have-account')).toHaveAttribute('href', `/login?next=/go/${campaign.slug}`)

    const landing = page.getByTestId('go-landing')
    await expect(form(page)).toHaveCount(action ? 0 : 1)
    await expect(toGoogle(page)).toHaveCount(action ? 0 : 1)
    await expect(landing.getByText('Как это работает')).toHaveCount(action ? 0 : 1)
    if (action) await expect(landing.getByRole('link', { name: action[0] })).toHaveAttribute('href', action[1])
    await expect(page.getByTestId('go-remaining')).toHaveCount(action || row.max_coupons === null ? 0 : 1)
    await expect(page.getByTestId('go-test-ribbon')).toHaveCount(row.mode === 'test' ? 1 : 0)
    if (action) await checkScreen(page)
  })

// P6-S7 · L1, N6: a draft is nobody's business yet
test('an address without a campaign, or with one that is not published, is a page that does not exist', async ({
  page,
}) => {
  const draft = await createCampaign({ status: 'draft' })
  for (const slug of [`e2e-${randomUUID().slice(0, 8)}`, draft.slug]) {
    const answer = await page.goto(`/go/${slug}`)
    expect(answer!.status()).toBe(404)
    await expect(state(page)).toHaveAttribute('data-state', 'not_found')
    await expect(state(page)).toContainText('Акция не найдена')
    await expect(state(page)).toContainText('Возможно, она уже завершилась. Проверь ссылку.')
    await expect(page.getByRole('link', { name: 'На главную' }).first()).toHaveAttribute('href', '/')
    await expect(page.locator('body')).not.toContainText(draft.title)
  }
  await hydrated(page)
  await checkScreen(page)
})

// What nobody sees ------------------------------------------------------------------------------------------------------

// P6-S9, S11 · L2: the preview of a link, or a browser that reads ahead, opens these addresses too
test('opening the pages gives nobody a coupon', async ({ page, context }) => {
  const { campaign, student } = await openHall()
  await enter(page, student)
  for (const path of [`/go/${campaign.slug}`, `/me/coupon?c=${campaign.slug}`]) {
    const answer = await context.request.get(path)
    expect(answer.status()).toBe(200)
    expect(await answer.text()).toContain('data-testid="go-claiming"')
  }
  expect(await couponOf(campaign, student)).toBeNull()
  expect((await campaignRow(campaign)).issued_count).toBe(0)
})

// P6-S11 · N6, L5, docs/04 §5.11
test('neither a search engine nor a cache keeps these pages, and no other site learns the address of a coupon', async ({
  page,
  context,
  request,
  browserName,
  isMobile,
}) => {
  test.skip(browserName !== 'chromium' || isMobile, 'the same answer for every browser')
  const { campaign, student, coupon } = await openBuffet()
  const draft = await createCampaign({ status: 'draft' })
  const hidden = {
    'x-robots-tag': 'noindex, nofollow',
    'cache-control': expect.stringMatching(/^private\b.*\bno-store\b/), // `next dev` writes a line of its own
  }
  const secret = { ...hidden, 'referrer-policy': 'no-referrer' }
  await enter(page, student)
  for (const [visitor, path, headers] of [
    [request, `/go/${campaign.slug}`, hidden],
    [request, `/go/${draft.slug}`, hidden],
    [request, `/coupon/${coupon.token}`, secret],
    [request, `/coupon/${NOBODYS.token}`, secret],
    [request, '/coupon/x', secret],
    [context.request, `/me/coupon?c=${campaign.slug}`, secret],
  ] as const) {
    const answer = await visitor.get(path)
    expect(answer.headers(), path).toMatchObject(headers)
    expect(await answer.text(), path).toMatch(/<meta name="robots" content="noindex[^"]*"/)
  }
})

test.describe('the first visit of a phone', () => {
  test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || !isMobile, 'measured once, by Chrome')

  /** Everything that `/go/launch` loads before anybody touches it, with its size on the way */
  const load = async (page: Page) => {
    const devtools = await page.context().newCDPSession(page)
    await devtools.send('Network.enable')
    const files = new Map<string, { url: string; bytes: number }>()
    devtools.on('Network.requestWillBeSent', ({ requestId, request }) =>
      files.set(requestId, { url: request.url, bytes: 0 }),
    )
    devtools.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
      const file = files.get(requestId)
      if (file) file.bytes = encodedDataLength
    })
    await page.goto('/go/launch', { waitUntil: 'networkidle' })
    await hydrated(page)
    return [...files.values()].filter(({ url }) => url.startsWith('http'))
  }

  // docs/04 §3.7 · N3, N6
  test('it asks nobody but this site, and the picture of the gift is small', async ({ page }) => {
    const files = await load(page)
    expect([...new Set(files.map(({ url }) => new URL(url).origin))]).toEqual([BASE_URL])
    const gift = files.filter(({ url }) => /gift/.test(url))
    expect(gift).toHaveLength(1)
    expect(gift[0]!.bytes).toBeLessThanOrEqual(25 * 1024)
  })

  // docs/04 §3.7, P6 §6: 349 KB with brotli and 381 KB with the gzip of `next start`, a known gap (PROGRESS.md). About 286 KB of
  // it is what every page loads.
  test.fixme('it weighs at most 150 KB', async ({ page }) => {
    const files = await load(page)
    expect(files.reduce((sum, { bytes }) => sum + bytes, 0)).toBeLessThanOrEqual(150 * 1024)
  })
})

// Google and back -------------------------------------------------------------------------------------------------------

// P6-S7, S9 · F1.1, L1, L2, N6
test('from the form through Google to the coupon: name and class come along in a cookie that is gone afterwards', async ({
  page,
  context,
  request,
}) => {
  test.slow()
  await needsMail(request)
  const campaign = await createCampaign()
  const person = await createNewcomer()
  const visits = await meetGoogle(context, { person })
  await open(page, `/go/${campaign.slug}`)
  await fillIn(page, { first: 'Аружан', last: 'Сейтқали', grade: 9 })
  await toGoogle(page).click()
  await expect(page).toHaveURL(`/me/coupon?c=${campaign.slug}`)
  await expect(cardStatus(page)).toHaveAttribute('data-status', 'active')
  await expect(page.getByTestId('coupon-holder')).toHaveText('Аружан · 9 класс')

  expect(visits.map((url) => url.searchParams.get('provider'))).toEqual(['google'])
  // Google shows its accounts: on a phone that is handed on, the next student is somebody else (docs/04 FM-24, FM-42)
  expect(visits[0]!.searchParams.get('prompt')).toBe('select_account')
  const coupon = await couponOf(campaign, person)
  expect(coupon).toMatchObject({ status: 'active', is_test: true })
  await expect(code(page)).toHaveText(printed(coupon!.short_code))
  expect((await campaignRow(campaign)).issued_count).toBe(1)
  expect(await profileOf(person)).toMatchObject({
    role: 'student',
    school_id: BINOM,
    school_verified_via: 'campaign',
    grade: 9,
    first_name: 'Аружан',
    last_name: 'Сейтқали',
  })
  expect((await context.cookies()).map(({ name }) => name)).not.toContain('qadam_launch')
})

// P6-S7, S9 · F1.1, L6, N6
test('who has an account already and fills in the form gets the coupon, and the account stays as it was', async ({
  page,
  context,
  request,
}) => {
  test.slow()
  await needsMail(request)
  const { campaign, student } = await openHall()
  const before = await profileOf(student)
  await meetGoogle(context, { person: student })
  await open(page, `/go/${campaign.slug}`)
  await fillIn(page, { first: 'Другое', last: 'Имя', grade: 5 })
  await toGoogle(page).click()
  await expect(page).toHaveURL(`/me/coupon?c=${campaign.slug}`)
  await expect(page.getByTestId('coupon-holder')).toHaveText(`${student.firstName} · 9 класс`)
  expect(await profileOf(student)).toEqual(before)
  expect(await couponOf(campaign, student)).toMatchObject({ status: 'active' })
  expect((await context.cookies()).map(({ name }) => name)).not.toContain('qadam_launch')
})

// P6-S7 · F1.1, docs/04 §4.4
test('the cookie has expired while the person was at Google: «Последний шаг» asks once more, and the coupon is there', async ({
  page,
  context,
  request,
}) => {
  test.slow()
  await needsMail(request)
  const campaign = await createCampaign()
  const person = await createNewcomer()
  await meetGoogle(context, { person, meanwhile: () => context.clearCookies({ name: 'qadam_launch' }) })
  await open(page, `/go/${campaign.slug}`)
  await fillIn(page)
  await toGoogle(page).click()
  await expect(page.getByTestId('go-last-step')).toContainText('Последний шаг')
  await expect(page).toHaveURL(`/go/${campaign.slug}`)
  await hydrated(page)
  expect(await couponOf(campaign, person)).toBeNull()

  await fillIn(page, { first: 'Дана', last: 'Ахметова', grade: 7 })
  await page.getByTestId('go-last-step-submit').click()
  await expect(page).toHaveURL(`/me/coupon?c=${campaign.slug}`)
  await expect(page.getByTestId('coupon-holder')).toHaveText('Дана · 7 класс')
  expect(await couponOf(campaign, person)).toMatchObject({ status: 'active' })
})

// P6-S7, S3 · L1, docs/04 §3.8
test('who signs up before the campaign begins has an account, and the coupon comes by itself at the start', async ({
  page,
  context,
  request,
}) => {
  test.slow()
  await needsMail(request)
  const campaign = await createCampaign({ registration: [1, 24] })
  const person = await createNewcomer()
  await meetGoogle(context, { person })
  await open(page, `/go/${campaign.slug}`)
  await fillIn(page, { grade: 6 })
  await toGoogle(page).click()
  await expect(claiming(page)).toHaveAttribute('data-phase', 'countdown')
  await expect(claiming(page)).toContainText('купон появится здесь сам')
  expect(await profileOf(person)).toMatchObject({ role: 'student', school_id: BINOM, grade: 6 })

  await changeCampaign(campaign, { registration_starts_at: inHours(8 / 3600) })
  await page.reload()
  await expect(page.getByRole('timer')).toHaveText(/^Откроется через 00:0\d$/)
  expect(await couponOf(campaign, person)).toBeNull()
  await expect(page).toHaveURL(`/me/coupon?c=${campaign.slug}`, { timeout: 30_000 })
  await expect(cardStatus(page)).toHaveAttribute('data-status', 'active')
  expect((await campaignRow(campaign)).issued_count).toBe(1)
})

// P6-S8 · L1, N6
test('Google was cancelled: the form is there again with a word about it, and nothing of the last person in it', async ({
  page,
  context,
}) => {
  const campaign = await createCampaign()
  const visits = await meetGoogle(context, 'cancelled')
  await open(page, `/go/${campaign.slug}`)
  await fillIn(page)
  await toGoogle(page).click()
  await expect(page).toHaveURL(`/go/${campaign.slug}?auth_error=google`)
  await expect(notice(page)).toHaveAttribute('data-reason', 'google')
  await expect(notice(page)).toContainText(
    'Вход через Google не завершился. Попробуй ещё раз или открой страницу в Safari или Chrome.',
  )
  await hydrated(page)
  await expect(firstName(page)).toHaveValue('')
  await expect(page.getByTestId('go-consent')).not.toBeChecked()
  expect(visits).toHaveLength(1)
  expect((await campaignRow(campaign)).issued_count).toBe(0)
  await checkScreen(page)

  await notice(page).getByRole('button', { name: 'Открыть в браузере' }).click()
  await expect(page.getByTestId('go-inapp-sheet')).toContainText('Скопировать ссылку')
})

// P6-S8 · L1, docs/04 §3.6: Auth keeps a sign-in for five minutes and then knows no other way back than the start page
test('who needs longer than five minutes at Google comes back to the campaign and reads what to do', async ({
  page,
  context,
}) => {
  const { slug } = await createCampaign()
  await meetGoogle(context, 'late')
  await open(page, `/go/${slug}`)
  await fillIn(page)
  await toGoogle(page).click()
  await expect(page).toHaveURL(`/go/${slug}?auth_error=google`)
  await expect(notice(page)).toHaveAttribute('data-reason', 'google')
  await hydrated(page)
  await expect(firstName(page)).toHaveValue('')

  // Nothing of the form is left, so another return like this one is nobody's
  await page.goto(LATE_RETURN)
  await expect(page).toHaveURL('/login?error=auth_callback')
  await expect(page.getByRole('alert').filter({ visible: true }).first()).toContainText('Не получилось войти')
})

// P6-S8 · L1
test('a sign-in that began in another browser: the page says so, and «Начать заново» leads into the empty form', async ({
  page,
  context,
}) => {
  const { slug } = await createCampaign()
  // Google comes back to a browser that has never sent anybody there
  const back = `/auth/callback?code=${randomUUID()}&next=${encodeURIComponent(`/go/${slug}`)}`
  const hop = await context.request.get(back, { maxRedirects: 0 })
  const { pathname, search } = new URL(hop.headers().location!)
  expect(pathname + search).toBe(`/go/${slug}?auth_error=other_browser`)
  await open(page, pathname + search)
  await expect(notice(page)).toHaveAttribute('data-reason', 'other_browser')
  await expect(notice(page)).toContainText('Вход начался в другом браузере. Начни заново здесь.')
  await notice(page).getByRole('link', { name: 'Начать заново' }).click()
  await expect(page).toHaveURL(`/go/${slug}`)
  await expect(notice(page)).toHaveCount(0)
  await expect(firstName(page)).toBeFocused()
})

// P6-S8 · L1, docs/04 §3.6: Google has a page for the browsers that it refuses, and no way on from there
test('who comes back from Google by «Back» reads what to try, and the form can be sent again', async ({
  page,
  context,
}) => {
  const { slug } = await createCampaign()
  const visits = await meetGoogle(context, 'refused')
  await open(page, `/go/${slug}`)
  await expect(notice(page)).toHaveCount(0)
  for (const times of [1, 2]) {
    await fillIn(page)
    await toGoogle(page).click()
    await expect(page.getByRole('heading', { name: 'disallowed_useragent' })).toBeVisible()
    await page.goBack()
    await expect(notice(page)).toHaveAttribute('data-reason', 'google')
    await hydrated(page)
    expect(visits).toHaveLength(times)
  }
})

// P6-S7 · L1, docs/04 §3.7
test('on a slow network the form goes once, however often it is sent, and says that it takes long', async ({
  page,
  context,
}) => {
  const { slug } = await createCampaign()
  const visits = await meetGoogle(context, 'refused')
  const net = await watchPosts(page, 'hangs')
  await page.clock.install()
  await open(page, `/go/${slug}`)
  await fillIn(page)
  await toGoogle(page).click()
  await expect(toGoogle(page)).toContainText('Открываем Google…')
  await toGoogle(page).click()
  await toGoogle(page).click()
  await lastName(page).press('Enter')
  await page.clock.fastForward(10_000)
  await expect(form(page).getByText('Сеть медленная — не закрывай страницу.')).toBeVisible()
  await expect.poll(() => net.count).toBe(1)
  net.release()
  await expect(page.getByRole('heading', { name: 'disallowed_useragent' })).toBeVisible()
  expect(net.count).toBe(1)
  expect(visits).toHaveLength(1)
})

// P6-S7 · docs/04 §3.7
test('a connection that breaks loses nothing of what was typed', async ({ page, context }) => {
  const { slug } = await createCampaign()
  const visits = await meetGoogle(context, 'refused')
  await watchPosts(page, 'breaks')
  await open(page, `/go/${slug}`)
  await fillIn(page, { first: 'Аружан', last: 'Сейтқали', grade: 11 })
  await toGoogle(page).click()
  await expect(form(page).getByRole('alert')).toHaveText('Не получилось. Попробуй ещё раз.')
  await expect(firstName(page)).toHaveValue('Аружан')
  await expect(lastName(page)).toHaveValue('Сейтқали')
  await expect(page.getByTestId('go-grade-11')).toBeChecked()
  await expect(page.getByTestId('go-consent')).toBeChecked()
  expect(visits).toEqual([])
  await toGoogle(page).click()
  await expect(page.getByRole('heading', { name: 'disallowed_useragent' })).toBeVisible()
})

// Browsers that Google refuses ------------------------------------------------------------------------------------------

for (const { app, os, userAgent } of IN_APP)
  test.describe(`a link opened inside ${app} on ${os}`, () => {
    test.use({ userAgent })
    test.skip(
      ({ browserName, isMobile }) => !isMobile || (browserName === 'webkit') !== (os === 'iPhone'),
      'apps on an iPhone have the engine of Safari, on Android that of Chrome',
    )

    // P6-S8, §9 · L1, docs/04 §3.6
    test('there is no form, because Google would refuse, but the way out of the app', async ({ page, context }) => {
      const { slug } = await createCampaign()
      const first = await context.request.get(`/go/${slug}`)
      expect(await first.text()).not.toContain('data-testid="go-form"') // before the scripts neither

      await open(page, `/go/${slug}`)
      const sheet = page.getByTestId('go-inapp-sheet')
      await expect(sheet).toContainText('Открой страницу в браузере')
      await expect(sheet).toContainText(`Вход через Google не работает внутри ${app}.`)
      await expect(sheet).toContainText('Нажми ⋯ или ↗ в углу экрана → «Открыть в браузере»')
      await expect(sheet.getByRole('button', { name: 'Открыть в Chrome' })).toHaveCount(os === 'Android' ? 1 : 0)
      await expect(page.locator('form, input')).toHaveCount(0)
      await expect(toGoogle(page)).toHaveCount(0)
      await expect(page.getByText('это наш сервер входа')).toHaveCount(0)
      await checkScreen(page)

      await page.keyboard.press('Escape')
      await expect(sheet).toBeHidden()
      await expect(page.getByTestId('go-have-account')).toBeVisible()
      await page.getByTestId('go-inapp-reopen').click()
      await expect(sheet).toBeVisible()
    })
  })

test.describe('the way out of an app', () => {
  test.skip(({ isMobile }) => !isMobile, 'apps are on phones')
  test.use({
    userAgent: ({ browserName }, provide) =>
      provide(IN_APP.find(({ os }) => (os === 'iPhone') === (browserName === 'webkit'))!.userAgent),
  })
  const sheet = (page: Page) => page.getByTestId('go-inapp-sheet')

  // P6-S8 · L1, docs/04 §3.6
  test('on Android one tap opens the same page in Chrome', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'an iPhone has no such button')
    const { slug } = await createCampaign()
    await open(page, `/go/${slug}?src=poster`)
    const devtools = await context.newCDPSession(page)
    await devtools.send('Page.enable')
    const asked = new Promise<string>((resolve) =>
      devtools.once('Page.frameRequestedNavigation', ({ url }) => resolve(url)),
    )
    await sheet(page).getByRole('button', { name: 'Открыть в Chrome' }).click()
    const address = `${new URL(BASE_URL).host}/go/${slug}`
    expect(await asked).toBe(
      `intent://${address}?src=inapp#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`${BASE_URL}/go/${slug}`)};end`,
    )
  })

  // P6-S8 · L1
  test('the link can be copied, and is there to be typed where an app does not allow that', async ({ page }) => {
    const { slug } = await createCampaign()
    await page.addInitScript(() => {
      const copied: string[] = []
      const writeText = async (text: string) => {
        if (location.search === '?denied') throw new DOMException('denied', 'NotAllowedError')
        copied.push(text)
      }
      Object.defineProperty(navigator, 'clipboard', { value: { writeText } })
      Object.assign(window, { __copied: copied })
    })
    await open(page, `/go/${slug}?src=poster`)
    await sheet(page).getByRole('button', { name: 'Скопировать ссылку' }).click()
    await expect(sheet(page).getByTestId('sheet-message')).toHaveText(
      'Ссылка скопирована — вставь её в Safari или Chrome',
    )
    const copied = await page.evaluate(() => (window as unknown as { __copied: string[] }).__copied)
    expect(copied).toEqual([`${BASE_URL}/go/${slug}`])

    await open(page, `/go/${slug}?denied`)
    await sheet(page).getByRole('button', { name: 'Скопировать ссылку' }).click()
    await expect(sheet(page).getByRole('alert')).toContainText(`Адрес страницы: ${BASE_URL}/go/${slug}`)
  })
})

// P6-S8, §9 · L1
test('the browsers of a phone, and the Safari inside iPhone apps, get the form', async ({ browser, isMobile }) => {
  test.skip(!isMobile, 'these are phones')
  const { slug } = await createCampaign()
  for (const [name, userAgent] of Object.entries(ON_ITS_OWN)) {
    const page = await browser.newPage({ userAgent })
    await open(page, `/go/${slug}`)
    await expect(toGoogle(page), name).toBeVisible()
    await expect(page.getByTestId('go-inapp-sheet'), name).toBeHidden()
    await page.close()
  }
})

// Somebody who is signed in ----------------------------------------------------------------------------------------------

// P6-S9, §9 step 2 · L2, L6
test('a student with an account gets the coupon without a tap, and the same one whenever the page is opened again', async ({
  page,
}) => {
  const { campaign, student } = await openHall()
  await enter(page, student)
  const net = await watchPosts(page, 'hangs')
  await page.goto(`/go/${campaign.slug}`)
  await expect(claiming(page)).toHaveAttribute('data-phase', 'asking')
  await expect(claiming(page)).toContainText('Готовим купон…')
  await expect(form(page)).toHaveCount(0)
  await checkScreen(page)
  net.release()
  await expect(page).toHaveURL(`/me/coupon?c=${campaign.slug}`)
  await expect(cardStatus(page)).toHaveAttribute('data-status', 'active')
  const coupon = await couponOf(campaign, student)
  await expect(code(page)).toHaveText(printed(coupon!.short_code))

  await page.goto(`/go/${campaign.slug}`)
  await expect(page).toHaveURL(`/me/coupon?c=${campaign.slug}`)
  await expect(code(page)).toHaveText(printed(coupon!.short_code))
  expect((await campaignRow(campaign)).issued_count).toBe(1)
})

// P6-S7, §9 QA 6 · F1.1, L2
test('«Уже есть аккаунт? Войти» leads through the sign-in to the coupon', async ({ page }) => {
  const { campaign, student } = await openHall()
  await open(page, `/go/${campaign.slug}`)
  await page.getByTestId('go-have-account').click()
  await expect(page).toHaveURL(/\/login\?/)
  await signIn(page, student, new URL(page.url()).search)
  await expect(page).toHaveURL(`/me/coupon?c=${campaign.slug}`)
  await expect(cardStatus(page)).toHaveAttribute('data-status', 'active')
  expect(await couponOf(campaign, student)).toMatchObject({ status: 'active' })
})

// P6-S9 · L6
test('two tabs in the same moment get one coupon', async ({ page, context }) => {
  const { campaign, student } = await openHall()
  await enter(page, student)
  const tabs = [page, await context.newPage()]
  await Promise.all(tabs.map((tab) => tab.goto(`/go/${campaign.slug}`)))
  for (const tab of tabs) await expect(tab).toHaveURL(`/me/coupon?c=${campaign.slug}`)
  const coupon = await couponOf(campaign, student)
  for (const tab of tabs) await expect(code(tab)).toHaveText(printed(coupon!.short_code))
  expect((await campaignRow(campaign)).issued_count).toBe(1)
})

// P6-S9, docs/04 §3.8 · L6: three hundred phones in one hall
test('an answer that gets lost costs nobody the coupon: the page asks again by itself', async ({ page }) => {
  const { campaign, student } = await openHall()
  await enter(page, student)
  const net = await watchPosts(page, 'loses')
  await page.goto(`/go/${campaign.slug}`)
  await expect(page).toHaveURL(`/me/coupon?c=${campaign.slug}`, { timeout: 15_000 }) // up to 3 s later
  await expect(cardStatus(page)).toHaveAttribute('data-status', 'active')
  expect(net.count).toBe(2)
  expect((await campaignRow(campaign)).issued_count).toBe(1)
})

// P6-S9, docs/04 §3.8 · L2
test('without network the page tries four times and then says so; «Повторить» brings the coupon', async ({ page }) => {
  test.slow()
  const { campaign, student } = await openHall()
  await enter(page, student)
  const net = await watchPosts(page, 'breaks', 'breaks', 'breaks', 'breaks')
  await page.goto(`/go/${campaign.slug}`)
  await expect(claiming(page)).toContainText('Много желающих — ещё пара секунд…')
  await expect(claiming(page)).toHaveAttribute('data-phase', 'failed', { timeout: 30_000 })
  await expect(claiming(page)).toContainText('Купон пока не получен. Проверь интернет и попробуй ещё раз.')
  expect(net.count).toBe(4)
  await claiming(page).getByRole('button', { name: 'Повторить' }).click()
  await expect(page).toHaveURL(`/me/coupon?c=${campaign.slug}`)
  expect(await couponOf(campaign, student)).toMatchObject({ status: 'active' })
})

// P6-S7, S9 · F1.1, docs/04 §4.4
test('«Последний шаг»: what is missing is named, and pressed again after a lost answer it gives the same coupon', async ({
  page,
}) => {
  const campaign = await createCampaign()
  const person = await createNewcomer()
  await enter(page, person)
  const net = await watchPosts(page, 'loses')
  await open(page, `/go/${campaign.slug}`)
  const step = page.getByTestId('go-last-step')
  await expect(step).toContainText('Последний шаг')
  await expect(page.getByRole('link', { name: 'Я учитель' })).toHaveAttribute('href', '/onboarding?role=teacher')
  await page.getByTestId('go-last-step-submit').click()
  await expect(step.getByText(REQUIRED)).toHaveCount(1)
  await expect(step.getByText(CONSENT)).toBeVisible()
  await expect(firstName(page)).toBeFocused()
  expect(net.count).toBe(0)
  await checkScreen(page)

  await fillIn(page, { first: 'Дана', last: 'Ахметова', grade: 7 })
  await page.getByTestId('go-last-step-submit').click()
  await expect(step.getByRole('alert')).toHaveText('Не получилось. Попробуй ещё раз.')
  const coupon = await couponOf(campaign, person) // the server had heard it
  await page.getByTestId('go-last-step-submit').click()
  await expect(page).toHaveURL(`/me/coupon?c=${campaign.slug}`)
  await expect(code(page)).toHaveText(printed(coupon!.short_code))
  expect((await campaignRow(campaign)).issued_count).toBe(1)
  expect(await profileOf(person)).toMatchObject({ first_name: 'Дана', grade: 7, school_verified_via: 'campaign' })
})

// P6-S7 · F1.1, docs/04 §3.8
test('a new account that comes through «Войти» gets to «Последний шаг» too, with the name that is known', async ({
  page,
}) => {
  const campaign = await createCampaign()
  const person = await createNewcomer()
  const names = { first_name: 'Мирас', last_name: 'Тестов' }
  const { error } = await service.from('profile_private').update(names).eq('user_id', person.id)
  if (error) throw error
  await signIn(page, person, `?next=/go/${campaign.slug}`)
  await expect(page.getByTestId('go-last-step')).toBeVisible()
  await hydrated(page)
  await expect(firstName(page)).toHaveValue('Мирас')
  await expect(lastName(page)).toHaveValue('Тестов')
  await page.getByTestId('go-grade-8').check()
  await page.getByTestId('go-consent').check()
  await page.getByTestId('go-last-step-submit').click()
  await expect(page.getByTestId('coupon-holder')).toHaveText('Мирас · 8 класс')
  expect(await couponOf(campaign, person)).toMatchObject({ status: 'active' })
})

const NOT_FOR_THEM: Record<string, (school: string) => Promise<TestUser>> = {
  'a teacher': (school) => join(school, { role: 'teacher' }),
  'somebody of an admissions committee': createOfficer,
  'a student of another school': async () => join(await createSchool()),
}
// P6-S9, §9 QA 10 · L1, L6
for (const [who, create] of Object.entries(NOT_FOR_THEM))
  test(`${who} gets no coupon and reads what to do`, async ({ page }) => {
    const { school, campaign } = await openHall()
    const person = await create(school)
    await enter(page, person)
    for (const path of [`/go/${campaign.slug}`, `/me/coupon?c=${campaign.slug}`]) {
      await open(page, path)
      await expect(refusal(page)).toHaveAttribute('data-state', 'not_eligible')
      await expect(refusal(page)).toContainText('Если ты ученик, проверь школу и роль в профиле.')
      const profile = refusal(page).getByRole('link', { name: 'Проверить профиль' })
      await expect(profile).toHaveAttribute('href', '/me/settings')
      await checkScreen(page)
    }
    expect(await couponOf(campaign, person)).toBeNull()
    expect((await campaignRow(campaign)).issued_count).toBe(0)
  })

// P6-S9 · L6, docs/04 §4.5
for (const [mailbox, name, title, address] of [
  [
    'the mailbox of somebody who has one',
    'duplicate',
    'На эту почту купон уже выдан',
    ({ email }) => email.replace('@', '+2@'),
  ],
  ['a throwaway mailbox', 'blocked', 'Временные ящики не подходят', () => `e2e-${randomUUID()}@mailinator.com`],
] as [string, string, string, (holder: TestUser) => string][])
  test(`an account on ${mailbox} gets no coupon, and «Выйти» leads to the form`, async ({ page }) => {
    const { school, campaign, student } = await openHall()
    await giveCoupon(campaign, student)
    const other = await join(school)
    other.email = address(student)
    const { error } = await service.auth.admin.updateUserById(other.id, { email: other.email, email_confirm: true })
    if (error) throw error
    await enter(page, other)
    await open(page, `/go/${campaign.slug}`)
    await expect(refusal(page)).toHaveAttribute('data-state', name)
    await expect(refusal(page)).toContainText(title)
    expect(await couponOf(campaign, other)).toBeNull()
    expect((await campaignRow(campaign)).issued_count).toBe(1)
    await page.getByTestId('coupon-sign-out').click()
    await expect(form(page)).toBeVisible()
    await expect(page).toHaveURL(`/go/${campaign.slug}`)
  })

// P6-S3, S7, S9 · L1, docs/04 §4.2, §4.5
test('a student without a coupon reads why there is none', async ({ page }) => {
  const { school, campaign: full, student } = await openHall({ max_coupons: 5 })
  await changeCampaign(full, { issued_count: 5 })
  const [late, stopped, telegram] = await Promise.all([
    createCampaign({ school_id: school, registration: [-5, -1], redeem: [-5, 5] }),
    createCampaign({ school_id: school, status: 'closed' }),
    createCampaign({ school_id: school, require_telegram: true }),
  ])
  await enter(page, student)
  for (const [campaign, name, title, body] of [
    [
      full,
      'out_of_stock',
      'Купоны закончились',
      'Все 5 купонов уже разобрали. Но ты уже в Qadam — записывайся на акции',
    ],
    [late, 'issuing_ended', OVER.title, OVER.body],
    [stopped, 'issuing_ended', OVER.title, OVER.body],
    [telegram, 'telegram', 'Привяжи Telegram', 'Для этой акции купон выдаётся после привязки Telegram.'],
  ] as const)
    for (const path of [`/go/${campaign.slug}`, `/me/coupon?c=${campaign.slug}`]) {
      await open(page, path)
      await expect(refusal(page)).toHaveAttribute('data-state', name)
      await expect(refusal(page)).toContainText(title)
      await expect(refusal(page)).toContainText(body)
      expect(await couponOf(campaign, student)).toBeNull()
    }
})

// P6-S3, S7 · F1.1, L1, docs/04 §4.2
test('during a pause a new student can sign up but gets no coupon; «Обновить» after the pause brings it', async ({
  page,
}) => {
  const campaign = await createCampaign({ issuance_paused: true })
  const person = await createNewcomer()
  await enter(page, person)
  await open(page, `/go/${campaign.slug}`)
  await fillIn(page, { grade: 8 })
  await page.getByTestId('go-last-step-submit').click()
  await expect(refusal(page)).toHaveAttribute('data-state', 'paused')
  await expect(refusal(page)).toContainText('Выдача на паузе')
  expect(await profileOf(person)).toMatchObject({ role: 'student', school_id: BINOM, grade: 8 })
  expect(await couponOf(campaign, person)).toBeNull()
  await changeCampaign(campaign, { issuance_paused: false })
  await page.getByTestId('coupon-reload').click()
  await expect(page).toHaveURL(`/me/coupon?c=${campaign.slug}`)
  await expect(cardStatus(page)).toHaveAttribute('data-status', 'active')
})

// P6-S9 · L2: the screen is scanned again in the queue
test('who has a coupon comes to it also when no more are given out', async ({ page }) => {
  const { campaign, student, coupon } = await openBuffet({ max_coupons: 1, mode: 'live' })
  await changeCampaign(campaign, { issuance_paused: true })
  await enter(page, student)
  await page.goto(`/go/${campaign.slug}`)
  await expect(page).toHaveURL(`/me/coupon?c=${campaign.slug}`)
  await expect(code(page)).toHaveText(printed(coupon.short_code))
  await expect(page.getByTestId('coupon-test-ribbon')).toHaveCount(0) // a campaign in earnest
})

// docs/04 §3.8: what the rehearsal looks at
test('the coupon knows where its owner came from and how long it took', async ({ page }) => {
  const { campaign, student } = await openHall()
  await open(page, `/go/${campaign.slug}?src=poster`)
  // People need longer than a test: this visit has begun 40 seconds ago
  await page.evaluate((key) => {
    const visit = JSON.parse(localStorage.getItem(key)!)
    localStorage.setItem(key, JSON.stringify({ ...visit, t0: visit.t0 - 40_000 }))
  }, `qadam:go:${campaign.slug}`)
  await enter(page, student)
  await page.goto(`/go/${campaign.slug}`)
  await expect(cardStatus(page)).toHaveAttribute('data-status', 'active')
  await expect.poll(async () => (await couponOf(campaign, student))!.entry_source).toBe('poster')
  expect((await couponOf(campaign, student))!.time_to_coupon_ms).toBeGreaterThanOrEqual(40_000)
})

// The coupon ------------------------------------------------------------------------------------------------------------

// P6-S10 · L2, docs/04 §4.5, §5.10
test('the coupon has all that the buffet asks for: a code for the camera, the same in letters, whose it is, until when and where', async ({
  page,
}) => {
  const { campaign, student, coupon } = await openBuffet()
  const { redeem_ends_at } = await campaignRow(campaign)
  await enter(page, student)
  await openCoupon(page, campaign)
  await expect(page).toHaveTitle('Мой купон · Qadam')
  await expect(cardStatus(page)).toHaveAttribute('data-status', 'active')
  await expect(page.getByTestId('coupon-holder')).toHaveText(`${student.firstName} · 9 класс`)
  await expect(page.getByTestId('coupon-test-ribbon')).toHaveText('Тестовый купон')
  await expect(card(page)).toContainText(`Действует до ${moment(redeem_ends_at!)} · Буфет, 1 этаж`)
  await expect(code(page)).toHaveText(printed(coupon.short_code))
  const qr = page.getByTestId('coupon-qr')
  expect((await codesOn(qr)).map((address) => new URL(address).pathname)).toEqual([`/coupon/${coupon.token}`])
  expect((await qr.locator('svg').first().boundingBox())!.width).toBeGreaterThanOrEqual(240)
  // A picture of a coupon stands still
  const now = page.getByTestId('coupon-clock')
  const before = await now.innerText()
  await expect(now).not.toHaveText(before)
  await checkScreen(page)
})

// P6-S10, §9 step 5 · L5
test('a volunteer has scanned the coupon: within five seconds the phone of the student says so by itself', async ({
  page,
}) => {
  const { campaign, volunteer, student, coupon } = await openBuffet()
  const vibrations = await watchVibrations(page)
  await enter(page, student)
  await openCoupon(page, campaign)
  await expect(cardStatus(page)).toHaveAttribute('data-status', 'active')
  await redeem(volunteer, coupon.token)
  await expect(cardStatus(page)).toHaveAttribute('data-status', 'redeemed', { timeout: 5_000 })
  const { redeemed_at } = await couponRow(coupon.id)
  await expect(card(page)).toContainText('Купон использован')
  await expect(card(page)).toContainText(`Погашен сегодня в ${clock(redeemed_at!)}. Приятного аппетита!`)
  await expect(page.getByTestId('coupon-qr')).toHaveCount(0)
  expect(await vibrations()).toEqual([60])
  await checkScreen(page)

  await page.reload()
  await expect(cardStatus(page)).toHaveAttribute('data-status', 'redeemed')
  await expect(page.getByTestId('coupon-qr')).toHaveCount(0)
  await expect(card(page).getByRole('link', { name: 'Посмотреть волонтёрские акции' })).toHaveAttribute(
    'href',
    '/volunteer',
  )
})

// P6-S10, S5 · docs/04 §4.5
test('a coupon that the organiser takes back says so on the open phone, and its code is gone', async ({ page }) => {
  const { campaign, student, coupon } = await openBuffet()
  await enter(page, student)
  await openCoupon(page, campaign)
  await expect(code(page)).toBeVisible()
  const taken = { status: 'void', voided_at: new Date().toISOString() } as const
  const { error } = await service.from('coupons').update(taken).eq('id', coupon.id)
  if (error) throw error
  await expect(card(page)).toHaveAttribute('data-status', 'void', { timeout: 10_000 }) // it asks every four seconds
  await expect(refusal(page)).toContainText('Купон аннулирован')
  await expect(refusal(page)).toContainText('Если это ошибка, подойди к организатору акции.')
  await expect(page.getByTestId('coupon-qr')).toHaveCount(0)
  await expect(code(page)).toHaveCount(0)
})

// P6-S10 · L2, docs/04 §5.10
for (const [what, hours] of [
  ['three hours fast', 3],
  ['three hours slow', -3],
] as const)
  test(`on a phone whose clock is ${what} the coupon ends when the campaign does`, async ({ page }) => {
    test.slow()
    const { campaign, student } = await openBuffet()
    await page.clock.install({ time: new Date(Date.now() + hours * HOUR) })
    await enter(page, student)
    const end = inHours(12 / 3600)
    await changeCampaign(campaign, { registration_ends_at: end, redeem_ends_at: end })
    await openCoupon(page, campaign)
    await expect(cardStatus(page)).toHaveAttribute('data-status', 'active')
    await expect(card(page)).toHaveAttribute('data-status', 'ended', { timeout: 30_000 })
    expect(Date.now()).toBeGreaterThan(Date.parse(end) - 1000)
    await expect(refusal(page)).toContainText('Акция завершена')
    await expect(refusal(page)).toContainText(`Купон действовал до ${clock(end)}. Следи за новыми акциями в Qadam.`)
    await expect(page.getByTestId('coupon-qr')).toHaveCount(0)
  })

// P6-S10 · docs/04 §5.10
test('the network goes while the coupon is open: it stays, says that it is the saved one, and is right again afterwards', async ({
  page,
  context,
}) => {
  const { campaign, volunteer, student, coupon } = await openBuffet()
  await enter(page, student)
  await openCoupon(page, campaign)
  await context.setOffline(true)
  await expect(page.getByTestId('coupon-offline-banner')).toHaveText('Нет интернета — показан сохранённый купон')
  await expect(code(page)).toHaveText(printed(coupon.short_code))
  await checkScreen(page)
  await redeem(volunteer, coupon.token)
  await context.setOffline(false)
  await expect(cardStatus(page)).toHaveAttribute('data-status', 'redeemed')
  await expect(page.getByTestId('coupon-offline-banner')).toHaveCount(0)
})

test.describe('without network', () => {
  test.use({ serviceWorkers: 'allow' })
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'Playwright takes only Chromium off the network with a worker',
  )

  // P6-S10, §9 QA 3 · docs/03 §11.4
  test('a coupon that was seen once is there with a code that a camera reads, from any page', async ({
    page,
    context,
  }) => {
    test.slow()
    const { campaign, student, coupon } = await openBuffet()
    await enter(page, student)
    await openCoupon(page, campaign)
    await underServiceWorker(page)
    await expect(code(page)).toBeVisible()
    await context.setOffline(true)
    const saved = page.getByTestId('offline-card')
    const isThere = async () => {
      await expect(page.getByTestId('coupon-offline-banner')).toHaveText('Нет интернета — показан сохранённый купон')
      await expect(saved).toContainText(printed(coupon.short_code))
      await expect(saved).toContainText(student.firstName)
      const read = await codesOn(saved)
      expect(read.map((address) => new URL(address).pathname)).toEqual([`/coupon/${coupon.token}`])
    }
    await page.reload()
    await isThere()
    await checkScreen(page)
    await page.goto('/home')
    await page.getByTestId('offline-show-coupon').click()
    await isThere()

    await page.goto(`/me/coupon?c=${campaign.slug}`)
    await context.setOffline(false)
    await expect(cardStatus(page)).toHaveAttribute('data-status', 'active', { timeout: 15_000 }) // by itself, 2 s later
  })

  // P6-S10 · L5
  test('a used coupon has no code any more, also in the copy on the phone', async ({ page, context }) => {
    test.slow()
    const { campaign, volunteer, student, coupon } = await openBuffet()
    await enter(page, student)
    await openCoupon(page, campaign)
    await underServiceWorker(page)
    await redeem(volunteer, coupon.token)
    await expect(cardStatus(page)).toHaveAttribute('data-status', 'redeemed', { timeout: 10_000 })
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByTestId('offline-card')).toContainText('Купон использован')
    expect(await codesOn(page.locator('body'))).toEqual([])
  })

  // P6-S10 · N6
  test('after signing out the phone has no coupon to show', async ({ page, context }) => {
    test.slow()
    const { campaign, student, coupon } = await openBuffet()
    await enter(page, student)
    await openCoupon(page, campaign)
    await underServiceWorker(page)
    await page.getByTestId('coupon-sign-out').click()
    await expect(page).toHaveURL(`/go/${campaign.slug}`)
    await context.setOffline(true)
    await page.goto(`/me/coupon?c=${campaign.slug}`)
    await expect(page.getByTestId('offline-title')).toHaveText('Нет сети')
    await expect(page.getByTestId('offline-card')).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText(printed(coupon.short_code))
  })
})

// P6-S10 · N6
test('signing out takes the coupon off the phone, and «Back» does not bring it', async ({ page }) => {
  const { campaign, student, coupon } = await openBuffet()
  await enter(page, student)
  await openCoupon(page, campaign)
  await expect.poll(() => savedCoupons(page)).toMatchObject({ [campaign.slug]: { token: coupon.token } })
  await page.getByTestId('coupon-sign-out').click()
  await expect(page).toHaveURL(`/go/${campaign.slug}`)
  await expect(form(page)).toBeVisible()
  await expect(firstName(page)).toHaveValue('')
  expect(await savedCoupons(page)).toEqual({})
  await page.goBack()
  await expect(page).toHaveURL(/\/login/)
  await expect(card(page)).toHaveCount(0)
})

// P6-S9, S10 · L6, N6: one phone for two friends
test('after «Выйти» the second friend finds an empty form, and Google brings a coupon of their own', async ({
  page,
  context,
  request,
}) => {
  test.slow()
  await needsMail(request)
  const campaign = await createCampaign()
  const coupons: string[] = []
  await open(page, `/go/${campaign.slug}`)
  for (const [first, grade] of [
    ['Аружан', 9],
    ['Дана', 7],
  ] as const) {
    const person = await createNewcomer()
    await meetGoogle(context, { person })
    await expect(firstName(page)).toHaveValue('')
    await expect(notice(page)).toHaveCount(0) // the last one was at Google a moment ago, and came back
    await fillIn(page, { first, grade })
    await toGoogle(page).click()
    await expect(page.getByTestId('coupon-holder')).toHaveText(`${first} · ${grade} класс`)
    const { short_code } = (await couponOf(campaign, person))!
    await expect(code(page)).toHaveText(printed(short_code))
    coupons.push(short_code)
    await hydrated(page)
    await page.getByTestId('coupon-sign-out').click()
    await expect(form(page)).toBeVisible()
    await hydrated(page)
  }
  expect(new Set(coupons).size).toBe(2)
  expect((await campaignRow(campaign)).issued_count).toBe(2)
})

// P6-S9 · F1.1, N6. What was typed on /go waits in `qadam_launch` for the way back from Google. If that way was cancelled or
// left, the next person must not come back with it: with the name, the class and the consent of the last one.
test('who signs in after somebody has cancelled at Google is asked for the own name', async ({
  page,
  context,
  request,
}) => {
  test.slow()
  await needsMail(request)
  const campaign = await createCampaign()
  const friend = await createNewcomer()
  await meetGoogle(context, 'cancelled')
  await open(page, `/go/${campaign.slug}`)
  await fillIn(page, { first: 'Аружан', last: 'Сейтқали', grade: 9 })
  await toGoogle(page).click()
  await expect(notice(page)).toHaveAttribute('data-reason', 'google')

  await meetGoogle(context, { person: friend })
  await hydrated(page)
  await page.getByTestId('go-have-account').click()
  await expect(page).toHaveURL(/\/login\?/)
  await hydrated(page)
  await page.getByTestId('auth-google').click()
  await expect(page.getByTestId('go-last-step')).toBeVisible()
  await expect(firstName(page)).toHaveValue('')
  expect((await profileOf(friend)).onboarded_at).toBeNull()
})

// P6-S10 · N6, L6
test('the next person who signs in over the last one gets a coupon of their own and finds nothing of the other', async ({
  page,
}) => {
  const { school, campaign, student, coupon } = await openBuffet()
  const [earlier, friend] = await Promise.all([createCampaign({ school_id: school }), join(school)])
  await giveCoupon(earlier, student)
  await enter(page, student)
  for (const each of [earlier, campaign]) await openCoupon(page, each)
  await expect.poll(async () => Object.keys(await savedCoupons(page))).toHaveLength(2)

  await enter(page, friend) // nobody has pressed «Выйти»
  await page.goto(`/go/${campaign.slug}`)
  await expect(page.getByTestId('coupon-holder')).toHaveText(`${friend.firstName} · 9 класс`)
  const own = await couponOf(campaign, friend)
  expect(own!.id).not.toBe(coupon.id)
  await expect(code(page)).toHaveText(printed(own!.short_code))
  await expect.poll(async () => Object.values(await savedCoupons(page)).map(({ token }) => token)).toEqual([own!.token])
})

// P6-S10 · L2, docs/02 §7.2
test('Home offers the coupon until it is used, and the notice still opens it afterwards', async ({ page }) => {
  const { campaign, volunteer, student, coupon } = await openBuffet()
  const title = page.getByTestId('home-title')
  await enter(page, student)
  await open(page, '/home')
  await expect(title).toHaveText('Твой купон в буфет готов')
  await page.getByTestId('home-cta').click()
  await expect(page).toHaveURL(`/me/coupon?c=${campaign.slug}`)
  await expect(code(page)).toHaveText(printed(coupon.short_code))

  await redeem(volunteer, coupon.token)
  await open(page, '/home')
  await expect(title).toBeVisible()
  await expect(title).not.toHaveText('Твой купон в буфет готов')
  await open(page, '/notifications')
  await page.getByTestId('notification-item').filter({ hasText: 'Купон в буфет готов' }).click()
  await expect(cardStatus(page)).toHaveAttribute('data-status', 'redeemed')
})

// P6-S10 · docs/02 §7.25: the notice does not name the campaign
test('without a campaign in the address the newest coupon opens, and without a coupon Home', async ({ page }) => {
  const { school, campaign: earlier, student } = await openBuffet()
  const newest = await giveCoupon(await createCampaign({ school_id: school }), student)
  await enter(page, student)
  await open(page, '/me/coupon')
  await expect(code(page)).toHaveText(printed(newest.short_code))
  expect(newest.campaign_id).not.toBe(earlier.id)

  await enter(page, await join(school))
  await page.goto('/me/coupon')
  await expect(page).toHaveURL('/home')
})

// P6-S21 · N3, N5, N9
test('who came through the launch is asked on Home for the rest of the profile, once; until then a pseudonym stands for the name', async ({
  page,
}) => {
  test.slow()
  const campaign = await createCampaign()
  const person = await createNewcomer()
  await enter(page, person)
  await open(page, `/go/${campaign.slug}`)
  await fillIn(page)
  await page.getByTestId('go-last-step-submit').click()
  await expect(card(page)).toBeVisible()
  expect(await profileOf(person)).toMatchObject({ author_display_default: 'pseudonym', committee_visible: false })

  await open(page, '/home')
  await expect(page.getByTestId('finish-profile-card')).toContainText('Закончи профиль — 30 секунд')
  await page.getByTestId('finish-profile').click()
  await expect(page.getByTestId('onb-step-4')).toBeVisible()
  await page.getByTestId('onb-interest-ecology').click()
  for (const step of [5, 6]) {
    await page.getByTestId('onb-next').click()
    await expect(page.getByTestId(`onb-step-${step}`)).toBeVisible()
  }
  await page.getByTestId('onb-next').click()
  await expect(page.getByTestId('onb-done')).toBeVisible()
  await open(page, '/home')
  await expect(page.getByTestId('home-title')).toHaveText('Твой купон в буфет готов')
  await expect(page.getByTestId('finish-profile-card')).toHaveCount(0)
})

// A coupon in the camera of somebody else -----------------------------------------------------------------------------------

// P6-S11 · L5, N6, docs/04 §4.6
test('who opens the code of somebody else learns nothing about the coupon and changes nothing', async ({ page }) => {
  const { school, campaign, volunteer, student, coupon } = await openBuffet()
  const [stranger, queue] = await Promise.all([join(school), addToQueue(school, campaign)])
  await redeem(volunteer, queue.coupon.token)
  const seen = new Set<string>()
  const info = page.getByTestId('coupon-info')
  for (const who of [null, stranger]) {
    if (who) await enter(page, who)
    for (const [owner, { token, short_code }] of [
      [student, coupon],
      [queue.student, queue.coupon],
    ] as const) {
      await open(page, `/coupon/${token}`)
      seen.add(await info.innerText())
      await expect(page).toHaveTitle('Это купон Qadam')
      const source = await page.content()
      for (const secret of [
        owner.firstName,
        owner.lastName,
        owner.pseudonym,
        short_code,
        printed(short_code),
        campaign.title,
        campaign.slug,
      ])
        expect(source).not.toContain(secret)
    }
  }
  expect(seen.size).toBe(1) // a good one and a used one look the same, to a guest and to a student
  await expect(info).toContainText('Погасить его может только волонтёр-координатор у буфета.')
  await expect(info.getByRole('link', { name: 'Открыть Qadam' })).toHaveAttribute('href', '/')
  await checkScreen(page)
  expect((await couponRow(coupon.id)).status).toBe('active')
  expect(await scansOf(campaign)).toHaveLength(1) // the one of the volunteer
})

// P6-S11 · L2
test('the holder who opens the own code comes to the coupon', async ({ page }) => {
  const { campaign, student, coupon } = await openBuffet()
  await enter(page, student)
  await page.goto(`/coupon/${coupon.token}`)
  await expect(page).toHaveURL(`/me/coupon?c=${campaign.slug}`)
  await expect(code(page)).toHaveText(printed(coupon.short_code))
  expect(await scansOf(campaign)).toEqual([])
})

// P6-S11 · N6: the eight characters are for the volunteer's scanner, nobody finds a coupon by trying them here
test('an address that is not the code of a coupon finds nothing, not even with the eight characters', async ({
  page,
}) => {
  const { coupon } = await openBuffet()
  for (const wrong of ['x', 'A'.repeat(23), 'купон', coupon.short_code, printed(coupon.short_code)]) {
    const answer = await page.goto(`/coupon/${encodeURIComponent(wrong)}`)
    expect(answer!.ok(), wrong).toBe(true)
    await expect(page.getByTestId('coupon-info-not-found'), wrong).toContainText('Купон не найден.')
  }
})
