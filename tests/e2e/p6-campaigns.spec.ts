import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { randomInt } from 'node:crypto'
import { PDFDocument } from 'pdf-lib'
import { createAction } from './fixtures/attendance'
import {
  ADMIN,
  almatyIn,
  auditOf,
  busyBuffet,
  couponsOf,
  dropOffice,
  fieldOf,
  fillCampaign,
  grantsOf,
  moveAway,
  newAddress,
  openOffice,
} from './fixtures/campaign-admin'
import {
  campaignRow,
  changeCampaign,
  couponRow,
  createCampaign,
  giveCoupon,
  makeScanner,
  redeem,
  scansOf,
  type Campaign,
  type CampaignOptions,
} from './fixtures/campaigns'
import { kept, legalName, shortName } from './fixtures/committee'
import { codesOn } from './fixtures/launch'
import { createSchool, join, newsOf, type Member } from './fixtures/moderation'
import { addToQueue, addVolunteer, enter, NOBODYS, openBuffet, printCode } from './fixtures/scan'
import { account, BINOM, clientFor, service } from './fixtures/users'
import { BASE_URL, hydrated, overflows, pick, smallTargets, squeezed } from './helpers'

// P6-S1 to S6 · F5.3, F5.4, L1 to L5, D7, N6: the people who run a launch. The platform admin sets it up, the deputy head of
// the school looks after it on the day, and the hall sees the big screen. Every test has a campaign, a school and people of its
// own; the seeded `launch` is only looked at. What students and volunteers see is in launch.spec.ts and p6-scan.spec.ts.
test.use({ serviceWorkers: 'block' }) // it would answer in the place of `page.route`
test.afterEach(({ context }) => dropOffice(context))

const open = async (page: Page, path: string) => {
  await page.goto(path)
  await hydrated(page)
}
const HOUR = 3_600_000
/** «08:44» in Almaty */
const clock = (iso: string) => new Date(Date.parse(iso) + 5 * HOUR).toISOString().slice(11, 16)
/** `XXXX-XXXX`, as it stands under the QR */
const printed = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`

/** A sheet that fades in has pale words, and axe would measure those */
const still = (page: Page) =>
  page.evaluate(async () => {
    const ending = document.getAnimations().filter(({ effect }) => effect?.getComputedTiming().endTime !== Infinity)
    await Promise.allSettled(ending.map(({ finished }) => finished))
  })

/** Once for every screen: at 390 × 844, and in the wide layout of Desktop Chrome */
const checkScreen = async (page: Page) => {
  if (page.viewportSize()!.width < 768) await page.setViewportSize({ width: 390, height: 844 })
  await still(page)
  expect(await overflows(page)).toEqual([])
  expect(await smallTargets(page)).toEqual([])
  expect(await squeezed(page)).toEqual([])
  const { violations } = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
  const serious = violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')
  expect(serious.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(' | ')}`)).toEqual([])
}

const LIST = '/admin/campaigns'
const HUB = '/teacher/school?view=campaigns'
const pageOf = ({ slug }: Campaign) => `${LIST}/${slug}`
const screenOf = (campaign: Campaign) => `${pageOf(campaign)}/screen`
const csvOf = ({ slug }: Campaign) => `/api/export/campaigns/${slug}?format=csv`

const openCampaign = async (page: Page, campaign: Campaign) => {
  await open(page, pageOf(campaign))
  await expect(page.getByTestId('campaign')).toBeVisible()
}
const openScreen = async (page: Page, campaign: Campaign) => {
  await open(page, screenOf(campaign))
  await expect(page.getByTestId('presenter-screen')).toBeVisible()
}

/** Rows on a phone, a table on a laptop: both are in the page, one is seen */
const rows = (page: Page) => page.getByTestId('campaign-row').filter({ visible: true })
const rowOf = (page: Page, { id }: Campaign) => rows(page).and(page.locator(`[data-id="${id}"]`))
const noAccess = (page: Page) => page.getByTestId('no-access')
const status = (page: Page) => page.getByTestId('campaign-status')
const toggle = (page: Page, name: 'start' | 'pause' | 'resume' | 'stop' | 'reopen') =>
  page.getByTestId(`campaign-switch-${name}`)
const anyToggle = (page: Page) => page.locator('button[data-testid^="campaign-switch-"]')
const numbers = (page: Page) => page.getByTestId('campaign-live-stats')
/** A number of the page, by the words under it */
const number = (page: Page, words: string) => numbers(page).locator(`div:has(> p:text-is("${words}")) > p`).first()
/** A line of the page: words on the left, the value on the right */
const line = (part: Locator, words: string) =>
  part.locator('div', { has: part.page().locator(`span:text-is("${words}")`) }).last()
const scans = (page: Page) => page.getByTestId('campaign-scan')
const coordinator = (page: Page, { id }: Pick<Member, 'id'>) =>
  page.locator(`[data-testid="campaign-coordinator"][data-id="${id}"]`)
/** The last message may still stand when the next one comes */
const toast = (page: Page, words: string) => page.getByTestId('toast').filter({ hasText: words })
const confirm = (page: Page) => page.getByTestId('confirm-sheet-confirm')

/** Taps the button, reads these words in its question, and says yes. */
const decide = async (page: Page, button: Locator, ...words: string[]) => {
  await button.click()
  const question = page.getByRole('dialog').filter({ has: confirm(page) })
  for (const text of words) await expect(question).toContainText(text)
  await confirm(page).click()
  await expect(question).toHaveCount(0)
}

/** What the database says to somebody who asks it past the page */
const refusal = async (question: PromiseLike<{ error: { message: string } | null }>) => (await question).error?.message

// Who sees a campaign ---------------------------------------------------------------------------------------------------

// P6-S1 · N6
test('the admin sees the campaigns of all schools, a deputy head those of the own school', async ({
  page,
  browser,
}) => {
  const [own, other] = await Promise.all([openOffice(), openOffice()])
  const draft = await createCampaign({ school_id: own.school, status: 'draft' })

  await enter(page, own.deputy)
  for (const path of [LIST, HUB]) {
    await open(page, path)
    await expect(rows(page)).toHaveCount(2)
    await expect(rowOf(page, own.campaign)).toContainText(own.campaign.title)
    await expect(rowOf(page, draft)).toContainText(draft.title)
    await expect(page.getByTestId('campaign-new')).toHaveCount(0)
  }

  const admin = await browser.newPage()
  await enter(admin, ADMIN)
  await open(admin, LIST)
  await expect(admin).toHaveTitle('Кампании · Qadam')
  await expect(admin.getByTestId('campaign-new')).toBeVisible()
  for (const campaign of [own.campaign, draft, other.campaign])
    await expect(rowOf(admin, campaign)).toContainText(`/go/${campaign.slug}`)
})

// P6-S1 · L1, L2
test('the list says how every campaign stands', async ({ page }) => {
  const school = await createSchool()
  const deputy = await join(school, { role: 'school_admin' })
  const stands: [options: CampaignOptions, words: string[]][] = [
    [{}, ['Запущена', 'Тестовый режим', 'Выдача идёт', '0 / 100']],
    [{ mode: 'live' }, ['Запущена', 'Боевой режим', 'Выдача идёт']],
    [{ status: 'draft' }, ['Черновик', 'Тестовый режим']],
    [{ registration: [1, 24] }, ['Запущена', 'Ещё не началась']],
    [{ issuance_paused: true }, ['Запущена', 'Выдача на паузе']],
    [{ max_coupons: 7, issued_count: 7 }, ['Запущена', 'Купоны закончились', '7 / 7']],
    [{ registration: [-2, -1], redeem: [-2, 5] }, ['Запущена', 'Выдача купонов завершена']],
    [{ status: 'closed' }, ['Остановлена']],
  ]
  const campaigns = await Promise.all(stands.map(([options]) => createCampaign({ school_id: school, ...options })))
  await enter(page, deputy)
  await open(page, LIST)
  await expect(rows(page)).toHaveCount(stands.length)
  for (const [i, [, words]] of stands.entries())
    for (const text of words) await expect(rowOf(page, campaigns[i]!)).toContainText(text)
  // What students would meet is nothing yet, or nothing any more
  for (const i of [2, 7]) await expect(rowOf(page, campaigns[i]!)).not.toContainText(/Выдача|Купоны закончились/)
  await checkScreen(page)
})

// P6-S1, S3, §9 manual step 9 · L3
test('a deputy head comes to the campaign from «Школа» and back, and finds neither settings nor what deletes', async ({
  page,
  isMobile,
}) => {
  const { campaign, deputy } = await openOffice()
  await enter(page, deputy)
  await open(page, '/teacher/school')
  await expect(page).toHaveURL(`${BASE_URL}/teacher/school?view=students`) // a page of its own, which leads on to a list
  await hydrated(page)
  await page.getByTestId('school-view-campaigns').filter({ visible: true }).click()
  await rowOf(page, campaign).getByRole('link').click()

  await expect(page).toHaveURL(BASE_URL + pageOf(campaign))
  await expect(page).toHaveTitle('Кампании · Qadam') // the name of a campaign does not stay in the history of the browser
  await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true })).toHaveText(campaign.title)
  for (const id of ['status', 'live-stats', 'coordinators', 'probe', 'find', 'export'])
    await expect(page.getByTestId(`campaign-${id}`)).toBeVisible()
  for (const id of ['settings', 'danger', 'go-live', 'reset'])
    await expect(page.getByTestId(`campaign-${id}`)).toHaveCount(0)

  await page.getByRole('link', { name: 'Назад' }).filter({ visible: true }).click()
  await expect(page.getByTestId('school-campaigns')).toBeVisible()
  await expect(page).toHaveURL(BASE_URL + HUB)
  await expect(rowOf(page, campaign)).toBeVisible()
  await checkScreen(page)

  if (!isMobile) return // a laptop does not scan
  await open(page, '/scan') // whoever runs the campaign does not hand anything out (L3)
  await expect(page.getByTestId('scan-no-grant')).toBeVisible()
})

// P6-S1
test('a school without a campaign reads who makes one', async ({ page }) => {
  const deputy = await join(await createSchool(), { role: 'school_admin' })
  await enter(page, deputy)
  for (const path of [LIST, HUB]) {
    await open(page, path)
    await expect(page.getByTestId('campaigns-empty')).toContainText('Кампаний пока нет.')
    await expect(page.getByTestId('campaigns-empty')).toContainText('Кампанию создаёт администратор Qadam.')
    await checkScreen(page)
  }
})

// P6-S1, S6, §9 step 7 · R3
test('the deputy head of BINOM runs its launch, without the settings and without the overview of the admin', async ({
  page,
}) => {
  await enter(page, account('zavuch@binom.test'))
  await open(page, '/admin')
  await expect(noAccess(page)).toBeVisible()
  await open(page, `${LIST}/launch`)
  await expect(status(page)).toContainText('Тестовый режим')
  await expect(page.getByTestId('campaign-settings')).toHaveCount(0)
  await expect(page.getByTestId('campaign-danger')).toHaveCount(0)
})

// P6-S1 · N6, N9, R3
test('the deputy head of another school finds nothing of the campaign and moves nothing in it', async ({ page }) => {
  const [{ school, campaign, volunteer, grant, student, coupon }, { deputy: stranger }] = await Promise.all([
    openBuffet(),
    openOffice(),
  ])
  const draft = await createCampaign({ school_id: school, status: 'draft' })

  await enter(page, stranger)
  await open(page, LIST)
  await expect(rows(page)).toHaveCount(1) // the own one
  for (const path of [pageOf(campaign), screenOf(campaign), `${screenOf(campaign)}?print=1`]) {
    await open(page, path)
    await expect(noAccess(page)).toContainText('Эта страница для другой роли.')
    await expect(page).toHaveURL(BASE_URL + path)
    expect(await page.content()).not.toContain(campaign.title)
  }
  await open(page, pageOf(draft)) // nobody is told that it exists
  await expect(page.getByText('Страница не найдена')).toBeVisible()
  const file = await page.request.get(csvOf(campaign))
  expect([file.status(), await file.json()]).toEqual([403, { error: 'errors.forbidden' }])

  const db = await clientFor(stranger)
  const p_campaign_id = campaign.id
  const questions = [
    db.rpc('staff_set_campaign_switches', { p_campaign_id, p_status: 'closed' }),
    db.rpc('staff_issue_probe_coupon', { p_campaign_id }),
    db.rpc('staff_find_coupons', { p_campaign_id, p_query: student.firstName }),
    db.rpc('staff_export_campaign', { p_campaign_id }),
    db.rpc('void_coupon', { p_coupon_id: coupon.id, p_reason: 'Дубликат' }),
    db.rpc('grant_coordinator', { p_user_id: student.id, p_scope: 'campaign', p_scope_id: campaign.id }),
    db.rpc('revoke_coordinator', { p_grant_id: grant }),
  ]
  expect(await Promise.all(questions.map(refusal))).toEqual(questions.map(() => 'forbidden'))
  expect((await db.rpc('campaign_live_stats', { p_campaign_id })).data).toBeNull()
  expect((await db.from('coupons').select('id').eq('campaign_id', campaign.id)).data).toEqual([])

  expect(await campaignRow(campaign)).toMatchObject({ status: 'live', issued_count: 1 })
  expect(await couponRow(coupon.id)).toMatchObject({ status: 'active' })
  expect(await grantsOf(campaign)).toEqual([expect.objectContaining({ user_id: volunteer.id, revoked_at: null })])
})

// P6-S1 · N6
test('teachers and students do not get in, and a guest is asked to sign in', async ({ page, browser }) => {
  const { school, campaign } = await openOffice()
  const [teacher, student] = await Promise.all([join(school, { role: 'teacher' }), join(school)])
  const paths = [LIST, pageOf(campaign), screenOf(campaign)]
  for (const person of [teacher, student]) {
    await enter(page, person)
    for (const path of paths) {
      await open(page, path)
      await expect(noAccess(page)).toContainText('Эта страница для другой роли.')
      await expect(page).toHaveURL(BASE_URL + path)
      expect(await page.content()).not.toContain(campaign.title)
    }
  }
  const guest = await browser.newPage()
  for (const path of paths) {
    await guest.goto(path)
    await expect(guest).toHaveURL((url) => url.pathname === '/login' && url.searchParams.get('next') === path)
  }
  await guest.close()
})

// P6-S1 · R3
test('a deputy head can neither make a campaign nor change its settings past the page', async () => {
  const { school, campaign, deputy } = await openOffice()
  const before = await campaignRow(campaign)
  const db = await clientFor(deputy)
  const mine = { slug: newAddress(), title: 'Своя кампания', prize_label: { ru: 'Сок' }, school_id: school }
  expect((await db.from('campaigns').insert(mine)).error?.code).toBe('42501')
  for (const columns of [
    { title: 'Другая' },
    { max_coupons: 100_000 },
    { redeem_ends_at: new Date(Date.now() + 90 * HOUR).toISOString() },
    { issued_count: 0 },
    { mode: 'live' as const },
    { status: 'closed' as const },
  ]) {
    const { data, error } = await db.from('campaigns').update(columns).eq('id', campaign.id).select('id')
    expect(error?.code ?? data).toEqual(error ? '42501' : [])
  }
  expect(await campaignRow(campaign)).toEqual(before)
})

// «Новая кампания» --------------------------------------------------------------------------------------------------------

const form = (page: Page) => page.getByTestId('campaign-form')
const save = (page: Page) => form(page).getByTestId('campaign-save')
const mistakes = (page: Page) => form(page).getByTestId('error-summary')
const field = (page: Page, name: string) => fieldOf(form(page), name)
const openForm = async (page: Page) => {
  await enter(page, ADMIN)
  await open(page, LIST)
  await page.getByTestId('campaign-new').click()
  await expect(form(page)).toBeVisible()
}

const BAD_ADDRESS = 'От 2 до 40 символов: строчные латинские буквы, цифры, дефис.'
const NO_TITLE = 'Название: от 3 до 120 символов'
const NO_RUSSIAN = 'Нужен текст на русском, до 80 символов.'
const NO_TIME = 'Укажите дату и время.'
const NO_STOCK = 'Укажите число от 1 до 100 000.'
const WRONG_WAY = 'Окончание должно быть позже начала.'
const refusedAt = async (page: Page, refused: Record<string, string>) => {
  for (const [name, words] of Object.entries(refused)) {
    await expect(field(page, name)).toHaveAttribute('aria-invalid', 'true')
    await expect(field(page, name)).toHaveAccessibleDescription(new RegExp(words))
  }
  await expect(form(page).locator('input[aria-invalid="true"]')).toHaveCount(Object.keys(refused).length)
}

// P6-S1 · L1
test('an empty form names every field that is missing, in its place and in a list that leads there', async ({
  page,
}) => {
  await openForm(page)
  await save(page).click()
  await refusedAt(page, {
    slug: BAD_ADDRESS,
    title: NO_TITLE,
    'prize_label.ru': NO_RUSSIAN,
    'redeem_location.ru': NO_RUSSIAN,
    registration_starts_at: NO_TIME,
    registration_ends_at: NO_TIME,
    redeem_starts_at: NO_TIME,
    redeem_ends_at: NO_TIME,
    max_coupons: NO_STOCK,
  })
  await expect(mistakes(page)).toContainText('Проверьте поля: 9')
  await expect(field(page, 'slug')).toBeFocused()
  await mistakes(page).getByRole('link', { name: 'Сколько купонов' }).click()
  await expect(field(page, 'max_coupons')).toBeFocused()
  await checkScreen(page)
})

// P6-S1, §9 manual step 1 · L1
test('a wrong address, a time the wrong way round, half a time, a stock of nothing: each is refused at its field, and what was typed stays', async ({
  page,
}) => {
  const slug = newAddress()
  const title = `Запуск ${slug}`
  const good = {
    title,
    'prize_label.ru': 'Выпечка и сок',
    'redeem_location.ru': 'Буфет, 1 этаж',
    registration_starts_at: almatyIn(1),
    registration_ends_at: almatyIn(3),
    redeem_starts_at: almatyIn(1),
    redeem_ends_at: almatyIn(5),
    max_coupons: '300',
  }
  const made = () => service.from('campaigns').select('id', { count: 'exact', head: true }).eq('title', title)

  await openForm(page)
  await fillCampaign(form(page), {
    ...good,
    slug: 'Наш Запуск',
    title: ' да ',
    'prize_label.ru': '   ',
    registration_starts_at: almatyIn(1).slice(0, 10), // the hour is missing
    redeem_ends_at: almatyIn(0.5),
    max_coupons: '0',
  })
  await save(page).click()
  await refusedAt(page, {
    slug: BAD_ADDRESS,
    title: NO_TITLE,
    'prize_label.ru': NO_RUSSIAN,
    'registration_starts_at-time': NO_TIME,
    redeem_ends_at: WRONG_WAY,
    max_coupons: NO_STOCK,
  })
  await expect(mistakes(page)).toContainText('Проверьте поля: 6')

  // One window ends before it begins, the other one in the same minute, and nobody bakes that much
  await fillCampaign(form(page), {
    ...good,
    slug: 'launch',
    registration_ends_at: almatyIn(0.5),
    redeem_ends_at: good.redeem_starts_at,
    max_coupons: '100001',
  })
  await save(page).click()
  await refusedAt(page, { registration_ends_at: WRONG_WAY, redeem_ends_at: WRONG_WAY, max_coupons: NO_STOCK })

  // Only the server knows whose address it is
  await fillCampaign(form(page), { ...good, slug: 'launch' })
  await save(page).click()
  await refusedAt(page, { slug: 'Такой адрес уже занят.' })
  await expect(field(page, 'slug')).toBeFocused()
  await expect(field(page, 'title')).toHaveValue(title)
  await expect(field(page, 'redeem_location.ru')).toHaveValue('Буфет, 1 этаж')
  await expect(field(page, 'redeem_ends_at-time')).toHaveValue(good.redeem_ends_at.slice(11))
  expect((await made()).count).toBe(0)

  await field(page, 'slug').fill(slug)
  await save(page).click()
  await expect(page).toHaveURL(`${BASE_URL}${LIST}/${slug}`)
  expect((await made()).count).toBe(1)
})

test.describe('on a laptop with the clock of another country', () => {
  test.use({ timezoneId: 'America/New_York' })

  // P6-S1, S4, §9 manual step 1 · L1, L2, L3, D7
  test('a new campaign is a draft in test mode with what was typed, by the clock of Almaty', async ({ page }) => {
    const slug = newAddress()
    const times = {
      registration_starts_at: '2027-02-10T08:30',
      registration_ends_at: '2027-02-10T12:00',
      redeem_starts_at: '2027-02-10T09:00',
      redeem_ends_at: '2027-02-10T17:30',
    }
    await openForm(page)
    await expect(field(page, 'school_id')).toContainText('Школа BINOM') // the only active one is chosen already
    await expect(page.getByTestId('campaign-field-eligible_roles-student')).toBeChecked()
    await expect(page.getByTestId('campaign-field-eligible_roles-teacher')).not.toBeChecked()
    await fillCampaign(form(page), {
      slug: ` ${slug} `,
      title: '  Запуск   в BINOM ',
      'prize_label.ru': 'Выпечка и сок',
      'prize_label.kk': 'Тоқаш пен шырын',
      'redeem_location.ru': 'Буфет, 1 этаж',
      'redeem_location.en': 'Buffet, 1st floor',
      ...times,
      max_coupons: '285',
    })
    await save(page).click()

    await expect(page).toHaveURL(`${BASE_URL}${LIST}/${slug}`)
    await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true })).toHaveText('Запуск в BINOM')
    await expect(status(page)).toContainText('Черновик')
    await expect(status(page)).toContainText('Тестовый режим')
    await expect(anyToggle(page)).toHaveText(['Запустить'])
    await expect(page.getByTestId('campaign-probe-create')).toBeDisabled()
    await expect(page.getByTestId('campaign-probe')).toContainText('Сначала запустите кампанию.')
    const settings = page.getByTestId('campaign-settings')
    for (const text of ['Тоқаш пен шырын', '10 февр., 08:30 — 10 февр., 12:00', '10 февр., 17:30', '285', 'Без акции'])
      await expect(settings).toContainText(text)

    const { data, error } = await service.from('campaigns').select().eq('slug', slug).single()
    if (error) throw error
    expect(data).toMatchObject({
      school_id: BINOM,
      title: 'Запуск в BINOM',
      status: 'draft',
      mode: 'test',
      issuance_paused: false,
      registration_starts_at: '2027-02-10T03:30:00+00:00',
      registration_ends_at: '2027-02-10T07:00:00+00:00',
      redeem_starts_at: '2027-02-10T04:00:00+00:00',
      redeem_ends_at: '2027-02-10T12:30:00+00:00',
      max_coupons: 285,
      issued_count: 0,
      eligible_roles: ['student'],
      require_telegram: false,
      initiative_id: null,
    })
    // A language that is missing is left out: its readers get the Russian text
    expect(data.prize_label).toEqual({ ru: 'Выпечка и сок', kk: 'Тоқаш пен шырын' })
    expect(data.redeem_location).toEqual({ ru: 'Буфет, 1 этаж', en: 'Buffet, 1st floor' })
    const me = (await (await clientFor(ADMIN)).auth.getUser()).data.user!.id
    expect(await auditOf(data, 'campaign.create')).toEqual([
      { by: me, details: { slug, status: 'draft', mode: 'test' } },
    ])

    await page.getByRole('link', { name: 'Назад' }).filter({ visible: true }).click()
    await expect(rowOf(page, data)).toContainText('Черновик')
  })
})

// P6-S1
test('a form that is closed by mistake asks first, and only when something was typed', async ({ page }) => {
  const question = page.getByTestId('campaign-discard')
  const leave = form(page).getByRole('button', { name: 'Отмена' })
  await openForm(page)
  await leave.click()
  await expect(form(page)).toHaveCount(0)

  await page.getByTestId('campaign-new').click()
  await field(page, 'title').fill('Весенний запуск')
  await page.keyboard.press('Escape')
  await expect(question).toContainText('Закрыть без сохранения?')
  await question.getByRole('button', { name: 'Продолжить' }).click()
  await expect(question).toBeHidden()
  await expect(field(page, 'title')).toHaveValue('Весенний запуск')

  await leave.click()
  await confirm(page).click()
  await expect(form(page)).toHaveCount(0)
  await page.getByTestId('campaign-new').click()
  await expect(field(page, 'title')).toHaveValue('')
})

// P6-S1 · L2
test('the settings can be changed while the campaign runs, but never to less than what is already out', async ({
  page,
}) => {
  const { school, campaign } = await openBuffet()
  await addToQueue(school, campaign)
  const minute = (hours: number) => new Date(`${almatyIn(hours)}:00+05:00`).toISOString() // the form knows no seconds
  const [start, end] = [minute(-1), minute(24)]
  await changeCampaign(campaign, {
    registration_starts_at: start,
    registration_ends_at: end,
    redeem_starts_at: start,
    redeem_ends_at: end,
  })
  await enter(page, ADMIN)
  await openCampaign(page, campaign)

  await page.getByTestId('campaign-settings-edit').click()
  await expect(field(page, 'title')).toHaveValue(campaign.title)
  for (const name of ['slug', 'school_id']) await expect(field(page, name)).toHaveCount(0) // printed on posters
  await fillCampaign(form(page), { max_coupons: '1' })
  await save(page).click()
  await refusedAt(page, { max_coupons: 'Нельзя меньше уже выданных: 2.' })
  expect(await campaignRow(campaign)).toMatchObject({ max_coupons: 100, issued_count: 2 })

  await fillCampaign(form(page), { title: 'Большая перемена', max_coupons: '2' })
  await save(page).click()
  await expect(form(page)).toHaveCount(0)
  await expect(toast(page, 'Сохранено')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true })).toHaveText('Большая перемена')
  await expect(status(page)).toContainText('Купоны закончились')
  expect(await campaignRow(campaign)).toMatchObject({ title: 'Большая перемена', max_coupons: 2, issued_count: 2 })
  // Which fields, and never what stands in them
  const changes = await auditOf(campaign, 'campaign.update')
  expect(changes.at(-1)!.details).toEqual({ columns: ['max_coupons', 'title'] })
})

// P6-S1 · L1, L2, ROLE5
test('the admin gives coupons to teachers too, asks for Telegram, and links the action that counts the hours', async ({
  page,
}) => {
  const { school, campaign } = await openOffice()
  const action = await createAction(await join(school, { role: 'teacher' }), { school_id: school })
  await enter(page, ADMIN)
  await openCampaign(page, campaign)
  await page.getByTestId('campaign-settings-edit').click()
  const student = page.getByTestId('campaign-field-eligible_roles-student')
  await expect(student).toBeDisabled() // somebody has to get them
  await page.getByTestId('campaign-field-eligible_roles-teacher').check()
  await expect(student).toBeEnabled()
  await page.getByTestId('campaign-field-require_telegram').click()
  await page.getByTestId('campaign-field-initiative_id').click()
  await pick(page.getByRole('radio', { name: action.title }))
  await expect(page.getByTestId('campaign-field-initiative_id')).toContainText(action.title)
  await save(page).click()
  await expect(form(page)).toHaveCount(0)
  await expect(page.getByTestId('campaign-settings')).toContainText(action.title)
  expect(await campaignRow(campaign)).toMatchObject({
    eligible_roles: ['student', 'teacher'],
    require_telegram: true,
    initiative_id: action.id,
  })
})

// P6-S1
test('the form does not undo what a colleague has saved since the page was opened', async ({ page }) => {
  const { campaign } = await openOffice()
  await enter(page, ADMIN)
  await openCampaign(page, campaign)
  await changeCampaign(campaign, { max_coupons: 140, prize_label: { ru: 'Сок' } })
  await page.getByTestId('campaign-settings-edit').click()
  await expect(field(page, 'max_coupons')).toHaveValue('140')
  await field(page, 'title').fill('Вторая смена')
  await save(page).click()
  await expect(form(page)).toHaveCount(0)
  expect(await campaignRow(campaign)).toMatchObject({
    title: 'Вторая смена',
    max_coupons: 140,
    prize_label: { ru: 'Сок' },
  })
})

// The switches ------------------------------------------------------------------------------------------------------------

const switched = (from: [string, boolean], to: [string, boolean]) => ({
  old: { status: from[0], issuance_paused: from[1] },
  new: { status: to[0], issuance_paused: to[1] },
})

// P6-S3, §9 manual step 1 · L1
test('the start opens the page of the students, and not before the question is answered', async ({ page, request }) => {
  const { campaign, deputy } = await openOffice({ status: 'draft' })
  const go = async () => (await request.get(`/go/${campaign.slug}`)).status()
  await enter(page, deputy)
  await openCampaign(page, campaign)
  expect(await go()).toBe(404)

  await toggle(page, 'start').click()
  const question = page.getByTestId('campaign-switch-sheet')
  await expect(question).toContainText('Запустить кампанию?')
  await expect(question).toContainText(`Ссылка /go/${campaign.slug} откроется для учеников.`)
  await checkScreen(page)
  await question.getByTestId('confirm-sheet-cancel').click()
  await expect(question).toHaveCount(0)
  expect(await campaignRow(campaign)).toMatchObject({ status: 'draft' })

  await decide(page, toggle(page, 'start'))
  await expect(status(page)).toContainText('Запущена')
  await expect(status(page)).toContainText('Выдача идёт')
  await expect(anyToggle(page)).toHaveText(['Пауза выдачи', 'Остановить кампанию'])
  expect(await go()).toBe(200)
  expect(await auditOf(campaign, 'campaign.switch')).toEqual([
    { by: deputy.id, details: switched(['draft', false], ['live', false]) },
  ])
})

// P6-S3, §9 manual step 9 · L2, L4
test('a pause stops new coupons and not the buffet; afterwards coupons are given out again', async ({ page }) => {
  const { school, campaign, volunteer, coupon } = await openBuffet()
  const [deputy, late] = await Promise.all([join(school, { role: 'school_admin' }), join(school)])
  const ask = async () =>
    refusal((await clientFor(late)).rpc('issue_launch_coupon', { p_campaign_slug: campaign.slug }))
  const until = clock((await campaignRow(campaign)).redeem_ends_at!)
  await enter(page, deputy)
  await openCampaign(page, campaign)

  await decide(page, toggle(page, 'pause'), 'Остановить выдачу купонов?', 'Выданные можно погасить до', until)
  await expect(status(page)).toContainText('Выдача на паузе')
  await expect(anyToggle(page)).toHaveText(['Возобновить выдачу', 'Остановить кампанию'])
  await expect(toggle(page, 'resume')).toBeFocused() // the keyboard goes on where it was
  expect(await ask()).toBe('campaign_closed')
  expect(await redeem(volunteer, coupon.token)).toMatchObject({ result: 'redeemed' })

  await decide(page, toggle(page, 'resume'), 'Возобновить выдачу купонов?')
  await expect(status(page)).toContainText('Выдача идёт')
  await expect(anyToggle(page)).toHaveText(['Пауза выдачи', 'Остановить кампанию'])
  expect(await ask()).toBeUndefined()
  expect(await auditOf(campaign, 'campaign.switch')).toEqual([
    { by: deputy.id, details: switched(['live', false], ['live', true]) },
    { by: deputy.id, details: switched(['live', true], ['live', false]) },
  ])
})

/** The page is open here, and a colleague pauses the coupons on another device. */
const pausedElsewhere = async (page: Page, registration: [from: number, to: number]) => {
  const { campaign, deputy } = await openOffice({ registration })
  await page.clock.install()
  await enter(page, deputy)
  await openCampaign(page, campaign)
  await expect(anyToggle(page)).toHaveText(['Пауза выдачи', 'Остановить кампанию'])
  await changeCampaign(campaign, { issuance_paused: true })
  await page.clock.fastForward(6_000)
  await expect(anyToggle(page)).toHaveText(['Возобновить выдачу', 'Остановить кампанию'])
}

// P6-S1, S3 · L2
test('a pause that a colleague sets is on every open page a moment later', ({ page }) =>
  pausedElsewhere(page, [-1, 24]))

// Before the start neither the state nor a number moves
test('a pause that a colleague sets before the start is on every open page too', ({ page }) =>
  pausedElsewhere(page, [1, 24]))

// P6-S3, §9 manual step 9 · L2, L4
test('the stop closes the scanners too; a deputy head cannot take it back, the admin can', async ({
  page,
  browser,
}) => {
  test.slow() // two people, two browsers
  const { school, campaign, volunteer, coupon } = await openBuffet()
  const [deputy, late] = await Promise.all([join(school, { role: 'school_admin' }), join(school)])
  await enter(page, deputy)
  await openCampaign(page, campaign)
  await decide(
    page,
    toggle(page, 'stop'),
    'Остановить кампанию?',
    'Сканер перестанет принимать купоны, выдача тоже остановится. Возобновить может только администратор платформы.',
  )
  await expect(status(page)).toContainText('Остановлена')
  await expect(anyToggle(page)).toHaveCount(0)
  // The button has left the page: a title takes the focus, and the next Tab does not begin at the top of the page
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toMatch(/^H[1-3]$/)
  const db = await clientFor(deputy)
  const reopen = { p_campaign_id: campaign.id, p_status: 'live' as const }
  expect(await refusal(db.rpc('staff_set_campaign_switches', reopen))).toBe('forbidden')
  const ask = (await clientFor(late)).rpc('issue_launch_coupon', { p_campaign_slug: campaign.slug })
  expect(await refusal(ask)).toBe('campaign_closed')
  expect(await redeem(volunteer, coupon.token)).toMatchObject({ result: 'campaign_closed', reason: 'stopped' })
  expect(await couponRow(coupon.id)).toMatchObject({ status: 'active' })

  const admin = await browser.newPage()
  await enter(admin, ADMIN)
  await openCampaign(admin, campaign)
  await expect(anyToggle(admin)).toHaveText(['Возобновить кампанию'])
  await decide(admin, toggle(admin, 'reopen'), 'Возобновить кампанию?')
  await expect(status(admin)).toContainText('Выдача идёт')
  expect(await redeem(volunteer, coupon.token)).toMatchObject({ result: 'redeemed' })
  await expect(status(page)).toContainText('Выдача идёт', { timeout: 15_000 }) // on the page that was open all the time
  await expect(anyToggle(page)).toHaveText(['Пауза выдачи', 'Остановить кампанию'])
  expect((await auditOf(campaign, 'campaign.switch')).map(({ details }) => details)).toEqual([
    switched(['live', false], ['closed', false]),
    switched(['closed', false], ['live', false]),
  ])
})

// Who may scan ------------------------------------------------------------------------------------------------------------

const adding = (page: Page) => page.getByTestId('campaign-coordinator-sheet')
const student = (page: Page, { id }: Pick<Member, 'id'>) =>
  adding(page).locator(`[data-testid="campaign-student"][data-id="${id}"]`)
const lookFor = (page: Page, words: string) => page.getByTestId('campaign-student-search').fill(words)

// P6-S2, §9 manual step 1 · L3, ROLE5
test('six students are found by name, and each of them can scan from that moment and is told so', async ({ page }) => {
  test.slow() // six searches
  const { school, campaign } = await openOffice()
  const six = await Promise.all(Array.from({ length: 6 }, () => join(school)))
  const card = page.getByTestId('campaign-coordinators')
  await enter(page, ADMIN)
  await openCampaign(page, campaign)
  await expect(card).toContainText('Нужно 5 координаторов и 1 запасной.')

  await page.getByTestId('campaign-add-coordinator').click()
  for (const [i, one] of six.entries()) {
    await lookFor(page, [one.lastName, one.firstName, `${one.firstName} ${one.lastName}`][i % 3]!)
    await expect(student(page, one)).toContainText(legalName(one))
    await student(page, one).getByTestId('campaign-grant').click()
    await expect(student(page, one)).toContainText('Уже координатор')
  }
  await checkScreen(page)
  await adding(page).getByRole('button', { name: 'Закрыть' }).click()
  await expect(card).toContainText('Координаторы · 6')
  await expect(page.getByTestId('campaign-coordinators-hint')).toHaveCount(0)

  const { redeem_ends_at: end } = await campaignRow(campaign)
  const grants = await grantsOf(campaign)
  expect(grants).toHaveLength(6)
  for (const one of six) {
    await expect(coordinator(page, one)).toContainText(`${shortName(one)} · 9 класс`)
    await expect(coordinator(page, one)).toContainText('Пока нет сканов.')
    expect(await newsOf(one)).toEqual(['coordinator.granted'])
    const grant = grants.find(({ user_id }) => user_id === one.id)!
    expect(Date.parse(grant.expires_at!) - Date.parse(end!)).toBe(2 * HOUR)
  }
  const { coupon } = await addToQueue(school, campaign)
  expect(await redeem(six[5]!, coupon.token)).toMatchObject({ result: 'redeemed' })
})

// P6-S2 · ROLE5, N6
test('only a confirmed student of the school can be chosen', async ({ page }) => {
  const { school, campaign, deputy } = await openOffice()
  const [waiting, teacher, foreign] = await Promise.all([
    join(school, { waits: true }),
    join(school, { role: 'teacher' }),
    createSchool().then((other) => join(other)),
  ])
  await enter(page, deputy)
  await openCampaign(page, campaign)
  await page.getByTestId('campaign-add-coordinator').click()
  await lookFor(page, waiting.lastName)
  await expect(student(page, waiting)).toContainText('Ждёт подтверждения')
  await expect(student(page, waiting).getByRole('button')).toHaveCount(0)
  for (const { firstName } of [teacher, foreign]) {
    await lookFor(page, '')
    await expect(adding(page)).not.toContainText('Никого не нашли.')
    await lookFor(page, firstName)
    await expect(adding(page)).toContainText('Никого не нашли.')
  }
  const db = await clientFor(deputy)
  const right = { p_scope: 'campaign' as const, p_scope_id: campaign.id }
  for (const [{ id }, why] of [
    [waiting, 'target_must_be_verified_student'],
    [teacher, 'target_must_be_verified_student'],
    [foreign, 'target_other_school'],
  ] as const)
    expect(await refusal(db.rpc('grant_coordinator', { p_user_id: id, ...right }))).toBe(why)
  expect(await grantsOf(campaign)).toEqual([])
})

// P6-S2 · L3, ROLE5
test('«Отозвать» closes the scanner of one volunteer at once, and the others go on', async ({ page }) => {
  const { school, campaign, volunteer, coupon } = await openBuffet()
  const [deputy, second] = await Promise.all([join(school, { role: 'school_admin' }), addVolunteer(school, campaign)])
  await enter(page, deputy)
  await openCampaign(page, campaign)
  const revoke = coordinator(page, volunteer).getByTestId('campaign-revoke')
  await decide(page, revoke, 'Отозвать статус: ', 'Сканер у ученика сразу закроется.')
  await expect(coordinator(page, volunteer)).toHaveCount(0)
  await expect(coordinator(page, second)).toBeVisible()
  expect(await redeem(volunteer, coupon.token)).toMatchObject({ result: 'not_authorized', reason: 'no_grant' })
  expect(await redeem(second, coupon.token)).toMatchObject({ result: 'redeemed' })
  const grant = (await grantsOf(campaign)).find(({ user_id }) => user_id === volunteer.id)!
  expect(grant).toMatchObject({ revoked_by: deputy.id, revoked_at: expect.any(String) })
  expect(await auditOf(grant, 'coordinator.revoke')).toHaveLength(1)
})

// P6-S2 · ROLE5, N6
test('a volunteer who has left the school stands in the list without a name and can be taken off it', async ({
  page,
}) => {
  const { school, campaign, volunteer, coupon } = await openBuffet()
  const deputy = await join(school, { role: 'school_admin' })
  await moveAway(volunteer)
  await enter(page, deputy)
  await openCampaign(page, campaign)
  await expect(coordinator(page, volunteer)).toContainText('Не наш ученик')
  expect(await page.content()).not.toContain(volunteer.firstName)

  await decide(page, coordinator(page, volunteer).getByTestId('campaign-revoke'))
  await expect(coordinator(page, volunteer)).toHaveCount(0)
  expect(await redeem(volunteer, coupon.token)).toMatchObject({ result: 'not_authorized', reason: 'no_grant' })
})

// P6-S2 · ROLE5
test('a right that ends before the buffet closes stands out, and one tap makes it last', async ({ page }) => {
  const { school, campaign, deputy } = await openOffice()
  const volunteer = await join(school)
  await makeScanner(campaign, volunteer, 1)
  const early = (await grantsOf(campaign))[0]!.expires_at!
  await enter(page, deputy)
  await openCampaign(page, campaign)
  const row = coordinator(page, volunteer)
  await expect(row).toContainText(`${clock(early)}, раньше окончания приёма купонов`)

  await row.getByTestId('campaign-extend').click()
  await expect(row).not.toContainText('раньше окончания приёма купонов')
  await expect(row.getByTestId('campaign-extend')).toHaveCount(0)
  const { redeem_ends_at: end } = await campaignRow(campaign)
  const [grant] = await grantsOf(campaign)
  expect(Date.parse(grant!.expires_at!) - Date.parse(end!)).toBe(2 * HOUR)
})

// The trial coupon --------------------------------------------------------------------------------------------------------

const trial = (page: Page) => page.getByTestId('campaign-probe')
const makeTrial = (page: Page) => page.getByTestId('campaign-probe-create').click()
/** What the camera of a volunteer reads from it */
const tokenOn = async (page: Page) => {
  await expect(page.getByTestId('campaign-probe-qr')).toBeVisible()
  const [address] = await codesOn(page.getByTestId('campaign-probe-qr'))
  return address!.match(/\/coupon\/([\w-]{22})$/)![1]!
}

// P6-S4, §9 manual step 11 · D7, L4, L5
test('the trial coupon is green for the first volunteer and red for every other, and marked as a test', async ({
  page,
}) => {
  test.slow() // waits until the page has asked again
  const { school, campaign, volunteer } = await openBuffet()
  const second = await addVolunteer(school, campaign)
  await enter(page, ADMIN)
  await openCampaign(page, campaign)
  await makeTrial(page)
  const token = await tokenOn(page)
  const own = (await couponsOf(campaign)).find((coupon) => coupon.token === token)!
  await expect(trial(page)).toContainText(printed(own.short_code))
  expect(await page.content()).not.toContain(token) // it is in the picture only

  expect(await redeem(volunteer, token)).toMatchObject({ result: 'redeemed', is_test: true })
  expect(await redeem(second, token)).toMatchObject({ result: 'already_used', is_test: true })
  await expect(scans(page)).toHaveCount(2, { timeout: 15_000 }) // by itself, the newest first
  for (const [i, words] of [
    ['Повтор', shortName(second)],
    ['Погашен', shortName(volunteer)],
  ].entries())
    for (const text of [...words, 'ТЕСТ']) await expect(scans(page).nth(i)).toContainText(text)
})

// P6-S4 · D7
test('a new trial coupon takes the place of the last one and of its scans', async ({ page }) => {
  const { school, campaign, deputy } = await openOffice()
  const volunteer = await addVolunteer(school, campaign)
  await enter(page, deputy)
  await openCampaign(page, campaign)
  await makeTrial(page)
  const first = await tokenOn(page)
  const [old] = await couponsOf(campaign)
  await expect(trial(page)).toContainText(printed(old!.short_code))
  expect(await redeem(volunteer, first)).toMatchObject({ result: 'redeemed' })

  await makeTrial(page)
  await expect(trial(page)).not.toContainText(printed(old!.short_code))
  const token = await tokenOn(page)
  expect(await couponsOf(campaign)).toEqual([
    expect.objectContaining({ token, user_id: deputy.id, status: 'active', is_test: true }),
  ])
  expect(await scansOf(campaign)).toEqual([])
  expect(await campaignRow(campaign)).toMatchObject({ issued_count: 1, redeemed_count: 0 })
  expect(await redeem(volunteer, first)).toMatchObject({ result: 'invalid' })
  expect(await redeem(volunteer, token)).toMatchObject({ result: 'redeemed' })
})

// P6-S4 · D7, L2
test('on the day itself a trial coupon works and moves no number', async ({ page }) => {
  const { school, campaign, volunteer } = await openBuffet({ mode: 'live' })
  const deputy = await join(school, { role: 'school_admin' })
  await enter(page, deputy)
  await openCampaign(page, campaign)
  await makeTrial(page)
  expect(await redeem(volunteer, await tokenOn(page))).toMatchObject({ result: 'redeemed', is_test: true })
  expect(await campaignRow(campaign)).toMatchObject({ issued_count: 1, redeemed_count: 0 })
  await page.reload()
  await expect(number(page, 'Выдано купонов')).toHaveText('1')
  await expect(number(page, 'Погашено')).toHaveText('0')
  await expect(scans(page)).toContainText(['ТЕСТ'])
})

// P6-S4 · L2
test('when every coupon of the rehearsal is out there is no trial coupon either, and the page says why', async ({
  page,
}) => {
  const { school, campaign, coupon } = await openBuffet({ max_coupons: 1 })
  const deputy = await join(school, { role: 'school_admin' })
  await enter(page, deputy)
  await openCampaign(page, campaign)
  await makeTrial(page)
  await expect(toast(page, 'Купоны закончились — все уже выданы.')).toBeVisible()
  await expect(page.getByTestId('campaign-probe-qr')).toHaveCount(0)
  expect((await couponsOf(campaign)).map(({ id }) => id)).toEqual([coupon.id])
})

// «Найти купон» -----------------------------------------------------------------------------------------------------------

const finding = (page: Page) => page.getByTestId('campaign-find')
const ask = (page: Page, words: string) => page.getByTestId('campaign-find-input').fill(words)
const hits = (page: Page) => page.getByTestId('campaign-find-row')
const hit = (page: Page, { id }: { id: string }) => hits(page).and(page.locator(`[data-id="${id}"]`))
const voiding = (page: Page) => page.getByTestId('campaign-void-sheet')
const reason = (page: Page) => page.getByTestId('campaign-void-reason')

// P6-S5, §9 manual step 11 · F5.3, N6, N9
test('a coupon is found by name and by code, however the code is typed, and shows no address, surname or token', async ({
  page,
}) => {
  test.slow() // seven searches
  const { school, campaign, student: owner, coupon } = await openBuffet()
  const [deputy] = await Promise.all([join(school, { role: 'school_admin' }), addToQueue(school, campaign)])
  const digits = randomInt(1000, 10_000)
  await printCode(coupon, `HK01${digits}`)
  const queries = [
    owner.firstName,
    owner.lastName.toLowerCase(),
    `${owner.firstName} ${owner.lastName}`,
    owner.email.slice(0, 16),
    `hk01${digits}`,
    `нко1-${digits}`, // a Russian keyboard, and the letter for the zero
    'HKO',
  ]
  await enter(page, deputy)
  await openCampaign(page, campaign)
  for (const query of queries) {
    await ask(page, '')
    await expect(hits(page)).toHaveCount(0)
    await ask(page, query)
    await expect(hits(page)).toHaveCount(1)
    await expect(hit(page, coupon)).toBeVisible()
  }
  for (const text of [shortName(owner), '9 класс', `HK01-${digits}`, 'Активен', 'ТЕСТ', `, ${clock(coupon.issued_at)}`])
    await expect(hit(page, coupon)).toContainText(text)
  const source = await page.content()
  for (const secret of [owner.lastName, owner.email, coupon.token]) expect(source).not.toContain(secret)
  // Who has looked for somebody is written down, and not for whom
  expect(await auditOf(campaign, 'coupon.find')).toEqual(queries.map(() => ({ by: deputy.id, details: {} })))
})

// P6-S5 · N6
test('two letters are not enough to look for somebody, and nobody found is said so', async ({ page }) => {
  const { school, campaign, student: owner } = await openBuffet()
  const deputy = await join(school, { role: 'school_admin' })
  await enter(page, deputy)
  await openCampaign(page, campaign)
  await ask(page, owner.firstName.slice(0, 2))
  await expect(finding(page)).toContainText('Введите хотя бы 3 символа.')
  await ask(page, NOBODYS.code)
  await expect(finding(page)).toContainText('Ничего не нашли.')
  await expect(hits(page)).toHaveCount(0)
  expect(await auditOf(campaign, 'coupon.find')).toHaveLength(1)
})

// P6-S5, §9 manual step 11 · L2, L5
test('a coupon is taken back with a reason: its owner reads it, its place is free, and the admin can give it back', async ({
  page,
  browser,
}) => {
  test.slow() // two people, two browsers
  const { campaign, student: owner, coupon } = await openBuffet({ max_coupons: 1 })
  await enter(page, ADMIN)
  await openCampaign(page, campaign)
  await expect(status(page)).toContainText('Купоны закончились')
  await ask(page, owner.firstName)
  await hit(page, coupon).getByTestId('campaign-void').click()
  await expect(voiding(page)).toContainText(`Аннулировать купон ${printed(coupon.short_code)}?`)
  await reason(page).fill(' да ')
  await page.getByTestId('campaign-void-confirm').click()
  await expect(reason(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(reason(page)).toHaveAccessibleDescription(/От 3 до 300 символов\./)
  expect(await couponRow(coupon.id)).toMatchObject({ status: 'active' })
  await checkScreen(page)

  await reason(page).fill('Второй аккаунт одного ученика')
  await page.getByTestId('campaign-void-confirm').click()
  await expect(voiding(page)).toHaveCount(0)
  await expect(toast(page, 'Купон аннулирован')).toBeVisible()
  await expect(hit(page, coupon)).toContainText('Аннулирован')
  await expect(number(page, 'Выдано купонов')).toHaveText('0')
  await expect(status(page)).toContainText('Выдача идёт')
  expect(await couponRow(coupon.id)).toMatchObject({ status: 'void', void_reason: 'Второй аккаунт одного ученика' })
  expect((await auditOf(coupon, 'coupon.void')).map(({ details }) => details)).toEqual([
    { reason: 'Второй аккаунт одного ученика', is_test: true },
  ])
  const holder = await browser.newPage()
  await enter(holder, owner)
  await open(holder, `/me/coupon?c=${campaign.slug}`)
  await expect(holder.getByTestId('coupon-state')).toContainText('Купон аннулирован')

  await hit(page, coupon).getByTestId('campaign-reinstate').click()
  await expect(toast(page, 'Купон восстановлен')).toBeVisible()
  await expect(hit(page, coupon)).toContainText('Активен')
  await expect(number(page, 'Выдано купонов')).toHaveText('1')
  expect(await couponRow(coupon.id)).toMatchObject({ status: 'active', void_reason: null, voided_by: null })
  await holder.reload()
  await expect(holder.getByTestId('coupon-card')).toBeVisible()
})

// P6-S5 · L2
test('a coupon does not come back when its place has gone to somebody else', async ({ page }) => {
  const { school, campaign, student: owner, coupon } = await openBuffet({ max_coupons: 1 })
  const db = await clientFor(ADMIN)
  expect(await refusal(db.rpc('void_coupon', { p_coupon_id: coupon.id, p_reason: 'Дубликат' }))).toBeUndefined()
  await addToQueue(school, campaign)
  await enter(page, ADMIN)
  await openCampaign(page, campaign)
  await ask(page, owner.firstName)
  await hit(page, coupon).getByTestId('campaign-reinstate').click()
  await expect(toast(page, 'Купоны закончились — все уже выданы.')).toBeVisible()
  await expect(hit(page, coupon)).toContainText('Аннулирован')
  expect(await couponRow(coupon.id)).toMatchObject({ status: 'void' })
  expect(await campaignRow(campaign)).toMatchObject({ issued_count: 1 })
})

// P6-S5 · R3
test('a deputy head can take a coupon back and not give it back', async ({ page }) => {
  const { school, campaign, student: owner, coupon } = await openBuffet()
  const deputy = await join(school, { role: 'school_admin' })
  await enter(page, deputy)
  await openCampaign(page, campaign)
  await ask(page, owner.firstName)
  await hit(page, coupon).getByTestId('campaign-void').click()
  await reason(page).fill('Дубликат')
  await page.getByTestId('campaign-void-confirm').click()
  await expect(hit(page, coupon)).toContainText('Аннулирован')
  await expect(hit(page, coupon).getByRole('button')).toHaveCount(0)
  expect(await couponRow(coupon.id)).toMatchObject({ status: 'void', voided_by: deputy.id })
  const db = await clientFor(deputy)
  expect(await refusal(db.rpc('void_coupon', { p_coupon_id: coupon.id, p_reinstate: true }))).toBe('forbidden')
})

// P6-S5 · L4, L5
test('a coupon that was used while the question was open stays used, and the row says who scanned it', async ({
  page,
}) => {
  const { school, campaign, volunteer, student: owner, coupon } = await openBuffet()
  const deputy = await join(school, { role: 'school_admin' })
  await enter(page, deputy)
  await openCampaign(page, campaign)
  await ask(page, owner.firstName)
  await hit(page, coupon).getByTestId('campaign-void').click()
  await reason(page).fill('Дубликат')
  await redeem(volunteer, coupon.token)
  await page.getByTestId('campaign-void-confirm').click()
  await expect(voiding(page)).toHaveCount(0)
  await expect(toast(page, 'Статус уже изменился.')).toBeVisible()
  await expect(hit(page, coupon)).toContainText('Погашен: ')
  await expect(hit(page, coupon)).toContainText(`Сканер: ${shortName(volunteer)}`)
  await expect(hit(page, coupon).getByRole('button')).toHaveCount(0)
  expect(await couponRow(coupon.id)).toMatchObject({ status: 'redeemed', void_reason: null })
})

// «Опасная зона» ----------------------------------------------------------------------------------------------------------

// P6-S4 · D7
test('the reset says how much it deletes, deletes only the rehearsal, and people stay', async ({ page }) => {
  const { school, campaign, volunteer, student: tester, coupon } = await openBuffet()
  await addToQueue(school, campaign)
  await enter(page, ADMIN)
  await openCampaign(page, campaign)
  for (const code of [coupon.token, coupon.token, NOBODYS.token]) await redeem(volunteer, code) // after the page was opened
  await decide(
    page,
    page.getByTestId('campaign-reset'),
    'Сбросить тестовые данные?',
    'Удалим 2 тестовых купона и 3 скана. Аккаунты участников останутся.',
  )
  await expect(toast(page, 'Удалено: 2 купона и 3 скана.')).toBeVisible()
  await expect(number(page, 'Выдано купонов')).toHaveText('0')
  await expect(number(page, 'Погашено')).toHaveText('0')
  await expect(page.getByTestId('campaign-last-scans')).toContainText('Пока нет сканов.')
  await expect(coordinator(page, volunteer)).toBeVisible()
  expect([await couponsOf(campaign), await scansOf(campaign)]).toEqual([[], []])
  expect(await campaignRow(campaign)).toMatchObject({ mode: 'test', issued_count: 0, redeemed_count: 0 })
  expect(await auditOf(campaign, 'campaign.reset_test')).toHaveLength(1)
  expect(await giveCoupon(campaign, tester)).toMatchObject({ is_test: true, status: 'active' })
})

// P6-S4, §9 manual step 11 · D7, L2
test('going live deletes the rehearsal and starts at zero, and once a real coupon is out there is no way back', async ({
  page,
}) => {
  test.slow() // a rehearsal, the change and a real day
  const { school, campaign, volunteer, student: tester, coupon } = await openBuffet()
  const second = await addVolunteer(school, campaign)
  await enter(page, ADMIN)
  await openCampaign(page, campaign)
  for (const one of [volunteer, second]) await redeem(one, coupon.token)
  await decide(
    page,
    page.getByTestId('campaign-go-live'),
    'Перевести в боевой режим?',
    'Удалим тестовые данные: 1 купон и 2 скана. Счётчики начнутся с нуля. Это нельзя отменить.',
  )
  await expect(toast(page, 'Удалено: 1 купон и 2 скана.')).toBeVisible()
  await expect(status(page)).toContainText('Боевой режим')
  await expect(page.getByTestId('campaign-go-live')).toHaveCount(0)
  for (const words of ['Выдано купонов', 'Погашено', 'Повторов заблокировано'])
    await expect(number(page, words)).toHaveText('0')
  expect([await couponsOf(campaign), await scansOf(campaign)]).toEqual([[], []])
  expect(await campaignRow(campaign)).toMatchObject({
    mode: 'live',
    issued_count: 0,
    redeemed_count: 0,
    live_since: expect.any(String),
  })
  expect(await auditOf(campaign, 'campaign.mode_live')).toHaveLength(1)

  // The mailbox of the tester counts as new, and what comes now is real
  expect(await giveCoupon(campaign, tester)).toMatchObject({ is_test: false, status: 'active' })
  await expect(number(page, 'Выдано купонов')).toHaveText('1', { timeout: 15_000 })
  const db = await clientFor(ADMIN)
  const back = { p_campaign_id: campaign.id, p_mode: 'test' as const }
  expect(await refusal(db.rpc('admin_set_campaign_mode', back))).toBe('live_data_exists')
  expect(await campaignRow(campaign)).toMatchObject({ mode: 'live', issued_count: 1 })
})

// P6-S4 · D7
test('the reset on the day itself leaves real coupons and their scans alone', async ({ page }) => {
  const { campaign, volunteer, coupon } = await openBuffet({ mode: 'live' })
  await redeem(volunteer, coupon.token)
  const db = await clientFor(ADMIN)
  const { data } = await db.rpc('staff_issue_probe_coupon', { p_campaign_id: campaign.id }).single()
  await redeem(volunteer, data!.token)
  await enter(page, ADMIN)
  await openCampaign(page, campaign)
  await decide(page, page.getByTestId('campaign-reset'), 'Удалим 1 тестовый купон и 1 скан.')
  await expect(toast(page, 'Удалено: 1 купон и 1 скан.')).toBeVisible()
  await expect(number(page, 'Погашено')).toHaveText('1')
  expect(await couponsOf(campaign)).toEqual([expect.objectContaining({ id: coupon.id, status: 'redeemed' })])
  expect(await scansOf(campaign)).toEqual([expect.objectContaining({ coupon_id: coupon.id, is_test: false })])
  expect(await campaignRow(campaign)).toMatchObject({ issued_count: 1, redeemed_count: 1 })
})

// The numbers and the files -----------------------------------------------------------------------------------------------

// P6-S5 · F5.3, L4, L5
test('every number of the page is what the database holds, and the last scans say nothing about the students', async ({
  page,
}) => {
  const { campaign, volunteers, queue, people } = await busyBuffet()
  const [coupons, scanned] = await Promise.all([couponsOf(campaign), scansOf(campaign)])
  const answers = (wanted: string) => scanned.filter(({ result }) => result === wanted)
  const used = coupons.filter(({ status }) => status === 'redeemed')
  expect([coupons.length, used.length, scanned.length]).toEqual([5, 4, 13])

  await enter(page, ADMIN)
  await openCampaign(page, campaign)
  for (const [words, value] of [
    ['Регистраций', people.length],
    ['Выдано купонов', coupons.length],
    ['Погашено', used.length],
    ['Повторов заблокировано', answers('already_used').filter(({ self_repeat }) => !self_repeat).length],
    ['Сканов в минуту', Math.round(scanned.length / 5)],
    ['Осталось', 100 - coupons.length],
    ['Дошли до буфета', `${(used.length / coupons.length) * 100}%`],
    ['Погашений в минуту', Math.round(used.length / 5)],
    ['Неизвестных кодов', answers('invalid').length],
  ] as const)
    await expect(number(page, words)).toHaveText(String(value))
  await expect(numbers(page)).toContainText('Выдано купонов · 5 из 100')
  await expect(numbers(page)).toContainText('выдано купонов: 5.')
  for (const [words, value] of [
    ['Проверка купона p50 / p95', '240 / 456 мс'], // of 120, 240 and 480
    ['От QR до купона', '26 с'], // of 20, 26 and 41
    ['Google / почта', '0 / 5'],
    ['Откуда пришли', 'Экран 1 · Плакат 2 · Неизвестно 2'],
  ] as const)
    await expect(line(numbers(page), words)).toHaveText(words + value)

  for (const { id } of volunteers) {
    const own = scanned.filter(({ scanned_by }) => scanned_by === id)
    const given = own.filter(({ result }) => result === 'redeemed')
    await expect(coordinator(page, { id })).toContainText(
      `Последний скан: ${clock(own.at(-1)!.scanned_at)} · погашено: ${given.length}`,
    )
  }

  await expect(scans(page)).toHaveCount(5)
  await page.getByTestId('campaign-last-scans').getByRole('button', { name: 'Показать ещё' }).click()
  await expect(scans(page)).toHaveCount(scanned.length)
  const words = { redeemed: 'Погашен', already_used: 'Повтор', invalid: 'Не найден' } as Record<string, string>
  for (const [i, scan] of scanned.toReversed().entries()) {
    const by = volunteers.find(({ id }) => id === scan.scanned_by)!
    await expect(scans(page).nth(i)).toHaveAttribute('data-id', String(scan.id))
    for (const text of [clock(scan.scanned_at), `Сканер: ${shortName(by)}`, words[scan.result]!])
      await expect(scans(page).nth(i)).toContainText(text)
  }
  const source = await page.content()
  for (const { student, coupon } of queue)
    for (const secret of [student.firstName, student.lastName, student.email, coupon.token, printed(coupon.short_code)])
      expect(source).not.toContain(secret)

  await checkScreen(page)
  if (page.viewportSize()!.width < 1440) return
  await page.setViewportSize({ width: 768, height: 1024 })
  await checkScreen(page)
})

// P6-S5 · F5.3
test('without a network the numbers stay and say that they may be old, and go on when it is back', async ({
  page,
  context,
}) => {
  const { school, campaign, volunteer, coupon } = await openBuffet()
  const [deputy, late] = await Promise.all([join(school, { role: 'school_admin' }), addToQueue(school, campaign)])
  await enter(page, deputy)
  await page.clock.install()
  await openCampaign(page, campaign)
  const old = page.getByTestId('campaign-stale')
  await expect(number(page, 'Выдано купонов')).toHaveText('2')
  await expect(old).toHaveCount(0)

  await context.setOffline(true)
  await page.clock.fastForward(11_000)
  await expect(old).toHaveText('Нет связи — цифры могут отставать')
  await expect(number(page, 'Погашено')).toHaveText('0')
  for (const { token } of [coupon, late.coupon]) await redeem(volunteer, token)
  await page.clock.fastForward(60_000) // the page itself stands, however long it takes
  await expect(old).toBeVisible()

  await context.setOffline(false)
  await page.clock.fastForward(5_000)
  await expect(number(page, 'Погашено')).toHaveText('2')
  await expect(old).toHaveCount(0)
  await expect(scans(page)).toHaveCount(2)
  await expect(coordinator(page, volunteer)).toContainText('погашено: 2')
})

/** «2026-12-28 11:02:31» in Almaty */
const moment = (iso: string) => new Date(Date.parse(iso) + 5 * HOUR).toISOString().slice(0, 19).replace('T', ' ')

// P6-S5, §9 manual step 11 · F5.4, N6, N9
test('the table of the coupons opens in Cyrillic, row for row what the database holds, without a name, an address or a token of a student', async ({
  page,
}) => {
  const { campaign, volunteers, queue } = await busyBuffet()
  const db = await clientFor(ADMIN)
  const lost = { p_coupon_id: queue[4]!.coupon.id, p_reason: 'Дубликат' }
  expect(await refusal(db.rpc('void_coupon', lost))).toBeUndefined()

  await enter(page, ADMIN)
  await openCampaign(page, campaign)
  const { name, bytes } = await kept(page, () => page.getByTestId('campaign-export-csv').click())
  expect(name).toBe(`campaign-${campaign.slug}.csv`)
  await expect(toast(page, 'Файл скачан')).toBeVisible()

  const text = bytes.toString('utf8')
  const status = { active: 'Активен', redeemed: 'Погашен', void: 'Аннулирован' }
  const from = { screen: 'Экран', poster: 'Плакат' } as Record<string, string>
  const rows = (await couponsOf(campaign)).map((coupon) => [
    printed(coupon.short_code),
    status[coupon.status],
    'Тестовый режим',
    moment(coupon.issued_at),
    coupon.redeemed_at ? moment(coupon.redeemed_at) : '',
    volunteers.filter(({ id }) => id === coupon.redeemed_by).map(shortName)[0] ?? '',
    '9',
    from[coupon.entry_source ?? ''] ?? 'Неизвестно',
    coupon.time_to_coupon_ms ? String(coupon.time_to_coupon_ms / 1000) : '',
  ])
  const headers = 'Код,Статус,Режим,Выдан,Погашен,Волонтёр-координатор,Класс,Откуда пришли,"От QR до купона, с"'
  expect(text.charCodeAt(0)).toBe(0xfeff) // or Excel reads the Cyrillic as something else
  expect(text.slice(1).split('\r\n')).toEqual([headers, ...rows.map((row) => row.join(','))])
  expect(rows.map(([, state]) => state).sort()).toEqual(['Аннулирован', ...Array(4).fill('Погашен')])
  for (const { student, coupon } of queue)
    for (const secret of [student.firstName, student.lastName, student.email, coupon.token])
      expect(text).not.toContain(secret)
  expect(await auditOf(campaign, 'campaign.export')).toEqual([{ by: expect.any(String), details: {} }])
})

// P6-S5 · N6, N9
test('the table is given to nobody but the people who run the campaign, and is kept nowhere', async ({
  page,
  request,
}) => {
  const { school, campaign, volunteer } = await openBuffet()
  const deputy = await join(school, { role: 'school_admin' })
  const ask = async (from: { get: typeof request.get }, address: string) => {
    const answer = await from.get(address)
    return [answer.status(), await answer.json()]
  }
  expect(await ask(request, csvOf(campaign))).toEqual([401, { error: 'errors.not_authenticated' }])
  await enter(page, volunteer)
  expect(await ask(page.request, csvOf(campaign))).toEqual([403, { error: 'errors.forbidden' }])
  await enter(page, deputy)
  const nowhere = csvOf({ ...campaign, slug: `${campaign.slug}-2` })
  expect(await ask(page.request, nowhere)).toEqual([404, { error: 'errors.campaign_not_found' }])
  const sheet = csvOf(campaign).replace('csv', 'xlsx')
  expect(await ask(page.request, sheet)).toEqual([400, { error: 'errors.invalid_input' }])
  expect(await auditOf(campaign, 'campaign.export')).toEqual([])

  const file = await page.request.get(csvOf(campaign))
  expect(file.status()).toBe(200)
  expect(file.headers()).toMatchObject({
    'cache-control': 'private, no-store',
    'x-robots-tag': 'noindex, nofollow',
    'content-type': 'text/csv; charset=utf-8',
  })
  expect(await auditOf(campaign, 'campaign.export')).toEqual([{ by: deputy.id, details: {} }])
})

// P6-S5, §9 manual step 11 · F5.4, N6
test('the file with the numbers holds what the page shows, and no student who had a coupon', async ({ page }) => {
  const { school, campaign, queue } = await busyBuffet()
  const deputy = await join(school, { role: 'school_admin' })
  await enter(page, deputy)
  await openCampaign(page, campaign)
  const { name, bytes } = await kept(page, () => page.getByTestId('campaign-export-json').click())
  expect(name).toMatch(new RegExp(`^campaign-${campaign.slug}-stats-\\d{4}\\.json$`))
  const text = bytes.toString('utf8')
  expect(JSON.parse(text)).toMatchObject({
    ...{ status: 'live', mode: 'test', state: 'open', max: 100 },
    ...{ issued: 5, redeemed: 4, remaining: 95, active: 1, new_accounts: 7 },
    ...{ blocked_repeats: 2, unknown_codes: 6, scans_5m: 13, redeemed_last_5m: 4 },
    ...{ scan_ms_p50: 240, scan_ms_p95: 456, time_to_coupon_ms_p50: 26_000 },
    ...{ by_provider: { email: 5 }, by_source: { screen: 1, poster: 2, unknown: 2 } },
  })
  for (const { student, coupon } of queue)
    for (const secret of [student.id, student.firstName, student.email, coupon.token, coupon.short_code])
      expect(text).not.toContain(secret)
})

// The big screen ----------------------------------------------------------------------------------------------------------

const code = (page: Page) => page.getByTestId('presenter-qr')
const headline = (page: Page) => page.getByTestId('presenter-state')
const count = (page: Page, of: 'registered' | 'issued' | 'redeemed') =>
  page.getByTestId(`presenter-counter-${of}`).locator('p').first()
const news = (page: Page) => page.locator('[data-testid^="presenter-toast-"]')
/** What a phone in the hall opens */
const addressOn = async (qr: Locator) => new URL((await codesOn(qr))[0]!)

/** Nobody scrolls a projector: texts of which a part is outside the picture */
const outOfSight = (page: Page) =>
  page.getByTestId('presenter-screen').evaluate((screen) => {
    const out: string[] = []
    const texts = document.createTreeWalker(screen, NodeFilter.SHOW_TEXT)
    while (texts.nextNode()) {
      const range = document.createRange()
      range.selectNodeContents(texts.currentNode)
      const { top, right, bottom, left, width } = range.getBoundingClientRect()
      if (width > 0 && (top < 0 || left < 0 || right > innerWidth + 1 || bottom > innerHeight + 1))
        out.push(texts.currentNode.textContent!)
    }
    return out
  })

/** A phone starts without the projector's shape */
const PROJECTORS = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 1024, height: 768 }, // 4:3
]

// P6-S6, §9 step 7 · L1, N6
test('the wall shows the launch of BINOM with its code and three numbers, and no student of the school', async ({
  page,
}) => {
  const { data, error } = await service.from('campaigns').select().eq('slug', 'launch').single()
  if (error) throw error
  await enter(page, ADMIN)
  await openScreen(page, data)
  await expect(code(page)).toBeVisible()
  await expect(count(page, 'registered')).toHaveText(/^\d+$/)
  await expect(count(page, 'issued')).toHaveText(String(data.issued_count))
  await expect(count(page, 'redeemed')).toHaveText(String(data.redeemed_count))

  const seeded = await service
    .from('profiles')
    .select('display_name, own:profile_private!profile_private_user_id_fkey!inner(first_name, last_name)')
    .eq('school_id', BINOM)
  if (seeded.error) throw seeded.error
  expect(seeded.data.length).toBeGreaterThan(10)
  const words = new Set((await page.locator('body').innerText()).split(/[^\p{L}]+/u))
  const source = await page.content()
  for (const { display_name, own } of seeded.data) {
    expect(words).not.toContain(own.first_name)
    expect(words).not.toContain(own.last_name)
    expect(source).not.toContain(display_name)
  }
})

// P6-S6, §9 manual step 12 · L1
test('from the last row: the code takes two thirds of the height, leads to /go and nowhere else, and nothing is cut off', async ({
  page,
}) => {
  const { campaign, deputy } = await openOffice()
  await enter(page, deputy)
  for (const size of PROJECTORS) {
    await page.setViewportSize(size)
    await openScreen(page, campaign)
    const box = (await code(page).boundingBox())!
    expect(box.height).toBeGreaterThan(0.65 * size.height - 1) // a browser counts in parts of a pixel
    expect(Math.abs(box.width - box.height)).toBeLessThan(1)
    expect(await outOfSight(page)).toEqual([])
    const { host, pathname, search, hash } = await addressOn(code(page))
    expect([pathname, search, hash]).toEqual([`/go/${campaign.slug}`, '', ''])
    await expect(page.getByTestId('presenter-address')).toHaveText(host + pathname)
  }
  await expect(headline(page)).toHaveText('Наведи камеру — получи купон в буфет')
  await expect(page.getByTestId('presenter-screen')).toContainText('Регистрация за 30 секунд. Один купон на человека.')
  await checkScreen(page)
  await page.setViewportSize({ width: 390, height: 844 }) // somebody looks after it on the way
  await expect(code(page)).toBeVisible()
  await checkScreen(page)
})

// P6-S6 · L1, L4, L5, N6
test('the numbers of the wall move by themselves, and nobody is named there', async ({ page }) => {
  const { campaign, volunteers, queue, people } = await busyBuffet()
  await enter(page, ADMIN)
  await openScreen(page, campaign)
  for (const [of, n] of [
    ['registered', people.length],
    ['issued', 5],
    ['redeemed', 4],
  ] as const)
    await expect(count(page, of)).toHaveText(String(n))
  await expect(page.getByTestId('presenter-screen')).toContainText('95 осталось')

  expect(await redeem(volunteers[1]!, queue[4]!.coupon.token)).toMatchObject({ result: 'redeemed' })
  await expect(count(page, 'redeemed')).toHaveText('5')
  const source = await page.content()
  for (const { firstName, lastName, email } of people)
    for (const secret of [firstName, lastName, email]) expect(source).not.toContain(secret)
  for (const { coupon } of queue)
    for (const secret of [coupon.token, coupon.short_code, printed(coupon.short_code)])
      expect(source).not.toContain(secret)
  await expect(page).toHaveTitle('Кампании · Qadam')
})

// P6-S6 · L4, L5
test('every coupon and every repeat is announced for two seconds, three at most, and covers nothing', async ({
  page,
}) => {
  const { school, campaign, volunteer, coupon } = await openBuffet()
  const [deputy, second, ...later] = await Promise.all([
    join(school, { role: 'school_admin' }),
    addVolunteer(school, campaign),
    ...Array.from({ length: 4 }, () => addToQueue(school, campaign)),
  ])
  const [a, b, c, d, e] = [coupon, ...later.map(({ coupon }) => coupon)].map(({ token }) => token)
  /** The time of the page stands still, except for this: half a second after another until its next question is answered */
  const until = (words: string[]) =>
    expect(async () => {
      await page.clock.runFor(500)
      await expect(news(page)).toHaveText(words, { timeout: 400 })
    }).toPass()

  await page.setViewportSize({ width: 1280, height: 720 })
  await enter(page, deputy)
  await page.clock.install()
  await openScreen(page, campaign)
  await expect(count(page, 'issued')).toHaveText('5')
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  await expect(news(page)).toHaveCount(0)

  await redeem(volunteer, a!)
  await until(['+1 погашен'])
  await expect(count(page, 'redeemed')).toHaveText('1')
  await page.clock.runFor(1_900)
  await expect(news(page)).toHaveCount(1)
  await page.clock.runFor(200)
  await expect(news(page)).toHaveCount(0)

  await redeem(volunteer, b!)
  await redeem(second, a!) // somebody shows a picture of a used coupon to another volunteer
  await until(['Повтор заблокирован', '+1 погашен'])
  const covered = await page.getByTestId('presenter-screen').evaluate((screen) => {
    const boxes = (of: string) => [...screen.querySelectorAll(of)].map((el) => el.getBoundingClientRect())
    const others = [...screen.querySelectorAll('p, h1')].filter((el) => !el.closest('ul') && el.textContent!.trim())
    return others
      .filter((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        const { top, right, bottom, left } = range.getBoundingClientRect()
        return boxes('[data-testid^="presenter-toast-"]').some(
          (box) => box.left < right && box.right > left && box.top < bottom && box.bottom > top,
        )
      })
      .map((el) => el.textContent)
  })
  expect(covered).toEqual([])
  await page.clock.runFor(2_100)
  await expect(news(page)).toHaveCount(0)

  for (const token of [c!, d!, e!]) await redeem(volunteer, token)
  await redeem(second, b!)
  await until(['+1 погашен', '+1 погашен', '+1 погашен'])
  await expect(count(page, 'redeemed')).toHaveText('5')
})

// P6-S6, §9 manual step 1 · L1
test('F fills the screen, Q leaves only the code, C takes the numbers away, on a Russian keyboard too', async ({
  page,
  browserName,
}) => {
  const { campaign, deputy } = await openOffice()
  const numbersOf = page.locator('[data-testid^="presenter-counter-"]')
  const whole = () => page.evaluate(() => Boolean(document.fullscreenElement))
  /** The same key: what it writes depends on the language of the keyboard */
  const inRussian = (code: string, key: string) => page.locator('body').dispatchEvent('keydown', { code, key })
  await page.setViewportSize({ width: 1280, height: 720 })
  await enter(page, deputy)
  await openScreen(page, campaign)
  await expect(numbersOf).toHaveCount(3)

  await page.keyboard.press('c')
  await expect(numbersOf).toHaveCount(0)
  await expect(code(page)).toBeVisible()
  await inRussian('KeyC', 'с')
  await expect(numbersOf).toHaveCount(3)

  await page.keyboard.press('q')
  await expect(headline(page)).toHaveText('Открой обычную камеру телефона')
  await expect(numbersOf).toHaveCount(0)
  await expect(page.getByTestId('presenter-address')).toHaveCount(0)
  expect((await code(page).boundingBox())!.height).toBeGreaterThan(0.65 * 720 - 1)
  expect((await addressOn(code(page))).pathname).toBe(`/go/${campaign.slug}`)
  await checkScreen(page)
  await inRussian('KeyQ', 'й')
  await expect(numbersOf).toHaveCount(3)

  // What belongs to the browser: copy, close, find
  for (const key of ['Control+c', 'Control+q', 'Control+f']) await page.keyboard.press(key)
  await expect(numbersOf).toHaveCount(3)
  expect(await whole()).toBe(false)

  await page.keyboard.press('f')
  await expect.poll(whole).toBe(browserName === 'chromium') // WebKit of a phone has no such thing
  await expect(code(page)).toBeVisible()
  await page.keyboard.press('f')
  await expect.poll(whole).toBe(false)
})

// P6-S6, §9 manual step 1 · L1, N3
test('without a network the wall says that the numbers may be old and keeps the code, and goes on when it is back', async ({
  page,
  context,
}) => {
  const { school, campaign } = await openBuffet()
  const deputy = await join(school, { role: 'school_admin' })
  const old = page.getByTestId('presenter-stale')
  await page.setViewportSize({ width: 1280, height: 720 })
  await enter(page, deputy)
  await page.clock.install()
  await openScreen(page, campaign)
  await expect(count(page, 'issued')).toHaveText('1')

  await context.setOffline(true)
  await page.clock.fastForward(8_000)
  await expect(old).toHaveCount(0)
  await page.clock.fastForward(3_000)
  await expect(old).toHaveText('Нет связи — цифры могут отставать')
  expect(await outOfSight(page)).toEqual([])
  await addToQueue(school, campaign)
  await page.clock.fastForward(300_000) // nobody is at the laptop: no page of the browser may take its place
  await expect(old).toBeVisible()
  await expect(count(page, 'issued')).toHaveText('1')
  await expect(headline(page)).toHaveText('Наведи камеру — получи купон в буфет')
  expect((await addressOn(code(page))).pathname).toBe(`/go/${campaign.slug}`)

  await context.setOffline(false)
  await page.clock.fastForward(2_000)
  await expect(count(page, 'issued')).toHaveText('2')
  await expect(old).toHaveCount(0)
})

// P6-S3, S6, §9 manual step 1 · L1
test('the wall opens in a second window and shows a moment later what is switched in the first', async ({
  page,
  context,
}) => {
  test.slow() // two pages that ask every few seconds
  const { campaign, deputy } = await openOffice()
  await enter(page, deputy)
  await openCampaign(page, campaign)
  const opened = context.waitForEvent('page')
  await status(page).getByRole('link', { name: 'Открыть экран презентации' }).click()
  const wall = await opened
  await expect(wall).toHaveURL(BASE_URL + screenOf(campaign))
  await expect(headline(wall)).toHaveAttribute('data-state', 'open')
  await expect(page.getByTestId('campaign')).toBeVisible()

  await decide(page, toggle(page, 'pause'))
  await expect(headline(wall)).toHaveText('Выдача на паузе', { timeout: 10_000 })
  await expect(code(wall)).toBeVisible()
  await decide(page, toggle(page, 'resume'))
  await expect(headline(wall)).toHaveAttribute('data-state', 'open', { timeout: 10_000 })
  await decide(page, toggle(page, 'stop'))
  await expect(headline(wall)).toHaveText('Акция на паузе', { timeout: 10_000 })
  await expect(code(wall)).toHaveCount(0) // nobody should scan any more
})

// P6-S6 · L1, L2
test('the wall says in two languages where the launch stands, without anybody at the laptop', async ({ page }) => {
  test.slow()
  const { campaign, deputy } = await openOffice({ max_coupons: 3 })
  const { registration_starts_at: start, registration_ends_at: end } = await campaignRow(campaign)
  const later = new Date(Date.now() + 2 * HOUR).toISOString()
  const earlier = new Date(Date.now() - HOUR / 2).toISOString()
  const second = page.locator('p[lang="kk"]')
  await page.setViewportSize({ width: 1280, height: 720 })
  await enter(page, deputy)
  await page.clock.install()
  await openScreen(page, campaign)
  for (const [state, columns, russian, kazakh] of [
    ['not_started', { registration_starts_at: later }, `Купоны откроются в ${clock(later)}`, clock(later)],
    ['open', { registration_starts_at: start }, 'Наведи камеру — получи купон в буфет', 'буфетке купон ал'],
    ['paused', { issuance_paused: true }, 'Выдача на паузе', 'Купон беру кідіртілді'],
    ['out_of_stock', { issuance_paused: false, issued_count: 3 }, 'Все купоны разобраны', 'Купондар таусылды'],
    ['issuing_ended', { registration_ends_at: earlier }, 'Выдача купонов завершена', 'Купон беру аяқталды'],
    ['stopped', { registration_ends_at: end, status: 'closed' }, 'Акция на паузе', 'Акция кідіртілді'],
  ] as const) {
    await changeCampaign(campaign, columns)
    await expect(async () => {
      await page.clock.fastForward(2_000)
      await expect(headline(page)).toHaveText(russian, { timeout: 1_000 })
    }).toPass()
    await expect(headline(page)).toHaveAttribute('data-state', state)
    await expect(second).toContainText(kazakh)
    await expect(code(page)).toHaveCount(state === 'stopped' ? 0 : 1)
    expect(await outOfSight(page)).toEqual([])
    if (state === 'out_of_stock')
      await expect(page.getByTestId('presenter-screen')).toContainText('Регистрация в Qadam остаётся открытой.')
  }
})

// P6-S6 · L1
// The answer that is under way was given before the change: the wall asks once more instead of a minute later
test('a start that is moved while the wall reads its words is on it at once', async ({ page }) => {
  const { campaign, deputy } = await openOffice()
  const later = new Date(Date.now() + 2 * HOUR).toISOString()
  await enter(page, deputy)
  let letGo: (() => void) | undefined
  await page.route(`**${screenOf(campaign)}`, async (route) => {
    if (letGo || !route.request().postData()?.includes(campaign.slug)) return route.continue()
    const answer = await route.fetch() // from here on the server cannot have read anything newer
    await new Promise<void>((resolve) => (letGo = resolve))
    await route.fulfill({ response: answer })
  })
  await openScreen(page, campaign)
  await expect.poll(() => letGo).toBeDefined()
  await changeCampaign(campaign, { registration_starts_at: later })
  await expect(headline(page)).toHaveAttribute('data-state', 'not_started')
  letGo!()
  await expect(headline(page)).toHaveText(`Купоны откроются в ${clock(later)}`)
})

// P6-S4, S6 · D7, N2
test('the wall marks a rehearsal and the real day, and has nothing to scan for a draft', async ({ page }) => {
  const { school, campaign, deputy } = await openOffice()
  const [real, draft] = await Promise.all([
    createCampaign({ school_id: school, mode: 'live' }),
    createCampaign({ school_id: school, status: 'draft' }),
  ])
  await enter(page, deputy)
  await openScreen(page, campaign)
  await expect(page.getByTestId('presenter-mode')).toHaveText('Тестовый режим')
  await checkScreen(page) // on a laptop at 1440, as it opens there
  await openScreen(page, real)
  await expect(page.getByTestId('presenter-mode')).toHaveText('LIVE')
  await openScreen(page, draft)
  await expect(headline(page)).toHaveText('Черновик')
  await expect(page.getByTestId('presenter-screen')).toContainText('Сначала запустите кампанию.')
  await expect(code(page)).toHaveCount(0)

  await page.context().addCookies([{ name: 'NEXT_LOCALE', value: 'kk', url: BASE_URL }])
  await openScreen(page, real)
  await expect(headline(page)).toHaveText('Камераны бағытта — буфетке купон ал')
  await expect(page.locator('p[lang="ru"]')).toHaveText('Наведи камеру — получи купон в буфет')
})

// P6-S6 · L1
test('the poster is one sheet of A4, its code tells a poster from the wall, and the button is not printed', async ({
  page,
  browserName,
  isMobile,
}) => {
  const { campaign, deputy } = await openOffice()
  await page.addInitScript(() => (window.print = () => document.documentElement.toggleAttribute('data-printed', true)))
  await enter(page, deputy)
  await openCampaign(page, campaign)
  const poster = status(page).getByRole('link', { name: 'Плакат A4 для печати' })
  await expect(poster).toHaveAttribute('href', `${screenOf(campaign)}?print=1`)
  await open(page, `${screenOf(campaign)}?print=1`)

  const sheet = page.getByTestId('campaign-poster')
  const { host, pathname, search } = await addressOn(page.getByTestId('poster-qr'))
  expect([pathname, search]).toEqual([`/go/${campaign.slug}`, '?src=poster'])
  await expect(sheet).toContainText(host + pathname) // people type it, so without the tail
  await expect(sheet).not.toContainText('src=')
  for (const text of ['Наведи камеру — получи купон в буфет', 'Камераны бағытта — буфетке купон ал', 'Буфет, 1 этаж'])
    await expect(sheet).toContainText(text)
  await checkScreen(page)
  await page.getByTestId('poster-print').click()
  await expect(page.locator('html[data-printed]')).toHaveCount(1)

  await page.emulateMedia({ media: 'print' })
  await expect(page.getByTestId('poster-print')).toBeHidden()
  await expect(sheet).toBeVisible()
  if (browserName !== 'chromium' || isMobile) return // only Chrome on a computer prints without a printer
  const paper = await PDFDocument.load(await page.pdf({ preferCSSPageSize: true, printBackground: true }))
  expect(paper.getPageCount()).toBe(1)
  const { width, height } = paper.getPage(0).getSize()
  expect([width, height].map((points) => Math.round((points / 72) * 25.4))).toEqual([210, 297])
})
