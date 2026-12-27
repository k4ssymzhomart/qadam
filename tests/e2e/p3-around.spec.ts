import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import type { Database } from '../../src/lib/supabase/types'
import { addSignup, confirmList, createAction, makeCoordinator, signupOf } from './fixtures/actions'
import { signIn, signInAs } from './fixtures/sign-in'
import {
  BINOM,
  clientFor,
  createStudent,
  createTeacher,
  dropWaiting,
  SCHOOL_CODE,
  service,
  type TestUser,
} from './fixtures/users'
import { closeMedals, hydrated, overflows, smallTargets, squeezed } from './helpers'

test.afterEach(dropWaiting)

// P3-S18…S22 · F1.2, F4.1, F5.2: the bell and the notifications, the student's home, hours and certificates (§9.4).
const checkScreen = async (page: Page) => {
  expect(await overflows(page)).toEqual([])
  expect(await smallTargets(page)).toEqual([])
  expect(await squeezed(page)).toEqual([])
}
const open = async (page: Page, path: string) => {
  await page.goto(path)
  await hydrated(page)
}

const HOUR = 3_600_000
type Note = Partial<Database['public']['Tables']['notifications']['Insert']> & { hoursAgo?: number }
/** Notifications of the student's own, the newest first when `hoursAgo` grows. Returns their ids. */
const notify = async (user: TestUser, notes: Note[]) => {
  const { data, error } = await service
    .from('notifications')
    .insert(
      notes.map(({ hoursAgo = 0, ...note }) => ({
        user_id: user.id,
        kind: 'initiative.cancelled',
        payload: { title: 'Субботник', reason: 'дождь' },
        link: '/volunteer',
        created_at: new Date(Date.now() - hoursAgo * HOUR).toISOString(),
        ...note,
      })),
    )
    .select('id')
  if (error) throw error
  return data.map((note) => note.id)
}
const unreadCount = async (user: TestUser) => {
  const { count, error } = await service
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .is('read_at', null)
  if (error) throw error
  return count
}
/** The bell stands in the header on phones and in the rail beside it on a wide screen: only one of them shows. */
const bell = (page: Page) => page.getByTestId('notification-bell').filter({ visible: true })
const dot = (page: Page) => page.getByTestId('notification-bell-dot').filter({ visible: true })
const tab = (page: Page, key: string) =>
  page
    .getByTestId(`tab-${key}`)
    .or(page.getByTestId(`rail-${key}`))
    .filter({ visible: true })

// P3-S22, F5.2 · every published action reaches each verified student, whichever spec publishes it, so the counts here
// belong to a student the school has not confirmed: nobody else writes to them.
test('the bell shows what is new; opening the list makes it seen', async ({ page }) => {
  const student = await createStudent({ verified: false })
  await signIn(page, student)
  await open(page, '/home')
  await expect(bell(page)).toHaveAccessibleName('Уведомления')
  const old = new Date(Date.now() - 100 * HOUR).toISOString()
  const [today, yesterday, earlier] = await notify(student, [
    { payload: { title: 'Субботник', reason: 'дождь' } },
    { payload: { title: 'Концерт', reason: 'нет зала' }, hoursAgo: 24 },
    { payload: { title: 'Ярмарка', reason: 'карантин' }, hoursAgo: 120, read_at: old },
  ])
  // Back in the tab: the page asks at once instead of at its next half minute
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(dot(page)).toBeVisible()
  await expect(bell(page)).toHaveAccessibleName('Уведомления, есть новые')

  await bell(page).click()
  const items = page.getByTestId('notification-item')
  await expect(items).toHaveCount(3)
  expect(await items.evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset.id))).toEqual([
    today,
    yesterday,
    earlier,
  ])
  await expect(page.getByTestId('notifications-list').locator('h2')).toHaveText(['Сегодня', 'Вчера', 'Раньше'])
  await expect(items.first()).toContainText('Акция отменена')
  await expect(items.first()).toContainText('«Субботник» отменили: дождь.')
  await checkScreen(page)

  // Seen in the database; on the screen the new ones stay marked for this visit
  await expect.poll(() => unreadCount(student)).toBe(0)
  await expect(page.locator('[data-testid="notification-item"][data-unread]')).toHaveCount(2)
  await page.getByTestId('notifications-segment-unread').click()
  await expect(items).toHaveCount(2)
  await expect(page).toHaveURL(/seg=unread/)
  const { data: kept } = await service.from('notifications').select('read_at').eq('id', earlier!).single()
  expect(Date.parse(kept!.read_at!)).toBe(Date.parse(old))

  await tab(page, 'home').click()
  await expect(page.getByTestId('student-home')).toBeVisible()
  await expect(dot(page)).toHaveCount(0)
  await open(page, '/notifications')
  await expect(items).toHaveCount(3)
  await expect(page.locator('[data-testid="notification-item"][data-unread]')).toHaveCount(0)
  await expect(page.getByTestId('notifications-mark-all')).toHaveCount(0)
  await page.getByTestId('notifications-segment-unread').click()
  await expect(page.getByTestId('notifications-list')).toContainText('Всё прочитано.')
  await checkScreen(page)
})

test('«Отметить все прочитанными» reaches further back than the list', async ({ page }) => {
  const student = await createStudent({ verified: false })
  await notify(
    student,
    Array.from({ length: 53 }, (_, i) => ({ hoursAgo: i })),
  )
  await signIn(page, student)
  await open(page, '/home')
  await expect(dot(page)).toBeVisible()
  await bell(page).click()
  await expect(page.getByTestId('notification-item')).toHaveCount(50)
  await expect.poll(() => unreadCount(student)).toBe(3)
  await page.getByTestId('notifications-mark-all').click()
  await expect(page.getByTestId('toast')).toHaveText('Всё прочитано.')
  await expect.poll(() => unreadCount(student)).toBe(0)
  await tab(page, 'home').click()
  await expect(page.getByTestId('student-home')).toBeVisible()
  await expect(dot(page)).toHaveCount(0)
})

test('without notifications the page says so', async ({ page }) => {
  await signIn(page, await createStudent({ verified: false }))
  await open(page, '/notifications')
  await expect(page.getByTestId('notifications')).toContainText('Пока тихо.')
  await expect(page.getByTestId('notifications-segment-all')).toHaveCount(0)
})

// P3-S18, ROLE5
test('home on the day of the action: the coordinator opens the scanner', async ({ page }) => {
  const teacher = await createTeacher('verified')
  const student = await createStudent()
  const action = await createAction({ teacher, startsIn: -1 })
  await makeCoordinator(action, student)
  await signIn(page, student)
  await open(page, '/home')
  await expect(page.getByTestId('home-title')).toHaveText('Сегодня ты на сканере')
  await expect(page.getByTestId('home-cta')).toHaveText('Открыть сканер')
  await expect(page.getByTestId('home-cta')).toHaveAttribute('href', `/scan?initiative=${action.id}`)
  await checkScreen(page)
  await open(page, '/me')
  await expect(page.getByTestId('me-coordinator')).toBeVisible()
  await page.getByTestId('me-scanner-row').click()
  await expect(page).toHaveURL(new RegExp(`/scan\\?initiative=${action.id}$`))
  await expect(page.getByTestId('attendance-board')).toContainText(action.title)
})

// P3-S18
test('home before an action: its title and the QR', async ({ page }) => {
  const student = await createStudent()
  const [soon, later] = [await createAction({ startsIn: 2 }), await createAction({ startsIn: 50 })]
  await addSignup(later, student)
  await addSignup(soon, student)
  await signIn(page, student)
  await open(page, '/home')
  await expect(page.getByTestId('home-title')).toHaveText(`Скоро: ${soon.title}`)
  await expect(page.getByTestId('home-cta')).toHaveText('Мой QR на событие')
  await expect(page.getByTestId('home-cta')).toHaveAttribute('href', '/me/qr')
  const cards = page.getByTestId('home-soon').getByTestId('initiative-card')
  await expect(cards).toHaveCount(2)
  await expect(cards.first()).toHaveAttribute('data-id', soon.id)
  await expect(cards.last()).toHaveAttribute('data-id', later.id)
  await checkScreen(page)
})

// P3-S18, R5
test('home before the school has confirmed: the code opens everything', async ({ page }) => {
  const student = await createStudent({ verified: false })
  await signIn(page, student)
  await open(page, '/home')
  const title = page.getByTestId('home-title')
  await expect(title).toHaveText('Подтверди школу')
  await expect(page.getByTestId('home-hours-card')).toContainText('Первая акция — и здесь появятся часы.')
  await expect(page.getByTestId('home-soon')).toHaveCount(0)
  // What it offers is what a guest may see too
  const offered = await page
    .getByTestId('student-home')
    .getByTestId('initiative-card')
    .evaluateAll((cards) => cards.map((card) => (card as HTMLElement).dataset.id!))
  const { data } = await service.from('initiatives').select('visibility').in('id', offered)
  expect(data!.map((row) => row.visibility)).toEqual(offered.map(() => 'public'))
  await checkScreen(page)

  await page.getByTestId('home-cta').click()
  await page.getByTestId('confirm-school-code').fill(SCHOOL_CODE)
  await page.getByTestId('confirm-school-submit').click()
  await expect(title).toHaveText('Начни с одной акции')
  await expect(page.getByTestId('home-cta')).toHaveAttribute('href', '/volunteer')
})

// P3-S20, F1.2, N-29
test('hours: what is confirmed, what waits, and one report about a mistake', async ({ page, browser }) => {
  const teacher = await createTeacher('verified')
  const student = await createStudent()
  const confirmed = await createAction({ teacher, startsIn: -6, hours: 3 })
  const waiting = await createAction({ teacher, startsIn: -3, hours: 2 })
  const signup = await addSignup(confirmed, student, 'attended')
  const second = await addSignup(waiting, student, 'attended')
  await confirmList(confirmed)
  // Fewer hours than the action gives: a column that nobody can select any more (gap G7)
  const curator = await clientFor(teacher)
  const set = await curator.rpc('set_signup_hours', { p_signup_id: second, p_hours: 1.5, p_reason: 'Ушла раньше' })
  if (set.error) throw set.error

  await signIn(page, student)
  await open(page, '/home')
  await expect(page.getByTestId('home-title')).toHaveText('Что дальше?')
  await expect(page.getByTestId('home-hours-card')).toContainText('Ждёт подтверждения: 1,5 ч')
  await open(page, '/me')
  await closeMedals(page)
  const row = (id: string) => page.locator(`[data-testid="hours-row"][data-id="${id}"]`)
  await expect(page.getByTestId('hours-row')).toHaveCount(2)
  await expect(row(signup)).toContainText(confirmed.title)
  await expect(row(signup)).toContainText('+3 ч')
  await expect(row(signup)).toContainText('Подтверждено')
  await expect(row(second)).toContainText('Ждёт подтверждения')
  await expect(row(second)).toContainText('+1,5 ч')
  await expect(row(second).getByTestId('hours-row-menu')).toHaveCount(0) // nothing to report yet
  await checkScreen(page)

  await row(signup).getByTestId('hours-row-menu').click()
  await page.getByTestId('hours-report-error').click()
  const sheet = page.getByTestId('dispute-sheet')
  await sheet.getByTestId('dispute-message').fill('?')
  await sheet.getByTestId('dispute-send').click()
  await expect(sheet.getByTestId('dispute-message')).toHaveAttribute('aria-invalid', 'true')
  await checkScreen(page)
  expect((await signupOf(confirmed, student))!.disputed_at).toBeNull()
  await sheet.getByTestId('dispute-message').fill('Акция шла четыре часа')
  await sheet.getByTestId('dispute-send').click()
  await expect(page.getByTestId('toast')).toHaveText('Сообщение отправлено')
  await expect(sheet).toHaveCount(0)
  await expect(row(signup)).toContainText('Сообщение отправлено')
  await expect(row(signup).getByTestId('hours-row-menu')).toHaveCount(0)
  const stored = await signupOf(confirmed, student)
  expect(stored).toMatchObject({ dispute_message: 'Акция шла четыре часа', disputed_at: expect.any(String) })

  const staff = await signInAs(browser, teacher, '/notifications')
  await staff
    .getByTestId('notification-item')
    .filter({ hasText: 'Вопрос по часам' })
    .filter({ hasText: confirmed.title })
    .click()
  await expect(staff).toHaveURL(new RegExp(`/teacher/initiatives/${confirmed.id}$`))
  await expect(staff.getByTestId('attendance-board')).toContainText('Акция шла четыре часа')
  await staff.close()
})

// P3-S21, F4.1
test('the first certificate is celebrated once and stays in the list', async ({ page }) => {
  const teacher = await createTeacher('verified')
  const student = await createStudent()
  await signIn(page, student)
  await open(page, '/me/certificates')
  await expect(page.getByTestId('certificates')).toContainText('Здесь появятся грамоты.')
  await checkScreen(page)

  const action = await createAction({ teacher, startsIn: -5 })
  await addSignup(action, student, 'attended')
  await confirmList(action)
  await open(page, '/notifications')
  await expect(page.getByTestId('notification-item').filter({ hasText: `+3 ч за «${action.title}»` })).toContainText(
    'Новая грамота',
  )
  await open(page, '/me')
  await closeMedals(page)
  await expect(page.getByTestId('me-certificates-row')).toContainText('Грамоты · 1')
  await page.getByTestId('me-certificates-row').click()
  const party = page.getByTestId('first-certificate')
  await expect(party).toContainText('Твоя первая грамота!')
  await checkScreen(page)
  await party.getByRole('button', { name: 'Открыть' }).click()
  await expect(party).toHaveCount(0)

  const row = page.getByTestId('certificate-card')
  await expect(row).toHaveCount(1)
  await expect(row).toContainText(action.title)
  await expect(row).toContainText('Волонтёрские часы')
  await expect(row).toContainText(/QDM-[0-9A-Z]{4}-[0-9A-Z]{4}/)
  // Again after a full load, by a tap: the list then stands there only once it is alive, not as the server's HTML
  await open(page, '/me')
  await page.getByTestId('me-certificates-row').click()
  await expect(row).toHaveCount(1)
  // The moment opens one frame after the page has read the storage
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  await expect(party).toHaveCount(0)
  await checkScreen(page)
})

// P3 §6 · a time that cannot be printed fails a page on the server, like a failed query would. Only rows that nobody else
// reads: the school's own pages list every action, also a student's draft.
test('a page that fails keeps the bars, and «Повторить» reads it again', async ({ page }) => {
  const student = await createStudent({ verified: false }) // nobody else writes to them
  const [note] = await notify(student, [{ created_at: 'infinity' }])
  const setNote = (created_at: string) => service.from('notifications').update({ created_at }).eq('id', note!)
  const code = randomUUID().slice(0, 8).toUpperCase()
  const { data: certificate, error } = await service
    .from('certificates')
    .insert({
      code: `QDM-${code.slice(0, 4)}-${code.slice(4)}`,
      kind: 'volunteer_hours',
      school_id: BINOM,
      recipient_id: student.id,
      recipient_name: 'Айгерим Тестова',
      title: 'Субботник',
      issued_at: 'infinity',
    })
    .select('id')
    .single()
  if (error) throw error
  const setCertificate = (issued_at: string) =>
    service.from('certificates').update({ issued_at }).eq('id', certificate.id)
  await page.addInitScript(() => localStorage.setItem('qadam:celebrated:first_certificate', '1'))
  await signIn(page, student)

  const failed = page.locator('[data-testid="status-screen"][data-kind="error"]')
  const retry = failed.getByRole('button', { name: 'Повторить' })
  const pages = [
    { path: '/notifications', repair: setNote, whole: 'notification-item' },
    { path: '/me/certificates', repair: setCertificate, whole: 'certificate-card' },
  ]
  for (const { path, repair, whole } of pages) {
    await open(page, path)
    await expect(failed).toBeVisible()
    await expect(tab(page, 'home')).toBeVisible()
    await checkScreen(page)
    const again = page.waitForResponse((answer) => answer.url().includes(path))
    await retry.click()
    await again
    await expect(retry).not.toHaveAttribute('aria-busy', 'true') // asked, and failed once more
    await repair(new Date().toISOString())
    await retry.click()
    await expect(page.getByTestId(whole)).toBeVisible()
    await expect(failed).toHaveCount(0)
  }

  // The bars lead away from a page that failed after a tap. By the keyboard: Next's development badge lies over the tab.
  const goHome = () => tab(page, 'home').press('Enter')
  await goHome()
  await expect(page.getByTestId('student-home')).toBeVisible()
  await setNote('infinity')
  await bell(page).click()
  await expect(failed).toBeVisible()
  await goHome()
  await expect(page.getByTestId('student-home')).toBeVisible()
})

// F2.1 · a slow phone shows the page long before it is alive
test.describe('on a slow phone', () => {
  test.use({ serviceWorkers: 'block' }) // the worker keeps the scripts, and `page.route` does not see what it answers
  for (const enter of [false, true])
    test(`the search keeps what was typed before the page came alive${enter ? ', and Enter' : ''}`, async ({
      page,
    }) => {
      const action = await createAction()
      await signIn(page, await createStudent())
      let release = () => {}
      const text = new Promise<void>((done) => (release = done))
      await page.route('**/_next/static/**/*.js*', async (route) => {
        await text
        await route.continue()
      })
      await page.goto('/volunteer', { waitUntil: 'commit' })
      const field = page.getByTestId('volunteer-search')
      const word = action.title.split(' ')[1]!
      await field.click()
      await page.keyboard.type(word)
      expect(await page.locator('html[data-hydrated]').count()).toBe(0)
      if (enter) await field.press('Enter')
      release()
      await expect(page).toHaveURL((url) => url.searchParams.get('q') === word)
      await expect(field).toHaveValue(word)
      await expect(page.getByTestId('initiative-card')).toHaveCount(1)
      await expect(page.getByTestId('initiative-card')).toHaveAttribute('data-id', action.id)
    })
})

/** Words that the end of a line cuts in two, with or without a hyphen. */
const cutWords = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = []
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (texts.nextNode()) {
      const text = texts.currentNode
      if (text.parentElement!.closest('script, style, .sr-only, [aria-hidden="true"], dialog:not([open])')) continue
      for (const { 0: word, index } of text.textContent!.matchAll(/[\p{L}\p{M}]+/gu)) {
        const range = document.createRange()
        range.setStart(text, index)
        range.setEnd(text, index + word.length)
        if (new Set(Array.from(range.getClientRects(), (box) => Math.round(box.top))).size > 1) out.push(word)
      }
    }
    return out
  })

// docs/02 §13 · long names and titles of the pilot school on the narrowest phones, at normal text size
for (const [lang, width] of [
  ['ru', 390],
  ['ru', 320],
  ['kk', 390],
  ['kk', 320],
] as const)
  test(`words stay whole on a phone of ${width} px in ${lang}`, async ({ page, context, baseURL }) => {
    await page.setViewportSize({ width, height: 844 })
    const teacher = await createTeacher('verified')
    const student = await createStudent()
    const named = await service
      .from('profiles')
      .update({ display_name: 'Бауыржан Нұрмағамбетұлы' })
      .eq('id', teacher.id)
    if (named.error) throw named.error
    const today = await createAction({ teacher, startsIn: 0, title: 'День открытых дверей' })
    const queued = await createAction({
      teacher,
      proposedBy: await createStudent(),
      capacity: 1,
      title: 'Турнир по шахматам для начальной школы',
      location: 'Приют «Лапа», ул. Садовая, 12, посёлок Отеген батыра',
    })
    await addSignup(today, student)
    await addSignup(queued, await createStudent())
    await addSignup(queued, student, 'waitlisted')
    await signIn(page, student)
    await context.addCookies([{ name: 'NEXT_LOCALE', value: lang, url: baseURL! }])

    await open(page, '/volunteer?seg=mine')
    await expect(page.getByTestId('initiative-card')).toHaveCount(2)
    await expect(page.getByRole('link', { name: lang === 'ru' ? 'Мой QR' : 'Менің QR-кодым' })).toBeVisible()
    expect(await cutWords(page)).toEqual([])
    await checkScreen(page)

    await open(page, `/volunteer/${queued.id}`)
    // The state, then the place in the queue (docs/02 §7.7), also for a screen reader
    const state = page.getByTestId('volunteer-status-pill')
    await expect(state.locator('xpath=following-sibling::*[1]')).toHaveAttribute(
      'data-testid',
      'volunteer-wait-position',
    )
    expect(await cutWords(page)).toEqual([])
    await checkScreen(page)
    if (lang === 'kk') await expect(page.getByTestId('initiative-facts')).toContainText('жетекші Бауыржан')

    await open(page, '/me/qr')
    await expect(page.getByTestId('participant-qr')).toBeVisible()
    expect(await cutWords(page)).toEqual([])
    await page.getByTestId('participant-qr-rotate').click()
    const sheet = page.getByRole('dialog')
    await expect(sheet).toBeVisible()
    // A sheet reads from the left, also when the page that opened it is centred
    expect(await sheet.getByRole('heading').evaluate((title) => getComputedStyle(title).textAlign)).toMatch(
      /left|start/,
    )
    await checkScreen(page)
  })
