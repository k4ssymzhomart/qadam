import { expect, test, type Locator, type Page } from '@playwright/test'
import { addSignup, createAction, dropAction, signupOf, uniqueWord, type TestAction } from './fixtures/actions'
import { signIn, signInAs } from './fixtures/sign-in'
import { account, clientFor, createStudent, createTeacher, dropWaiting, seeded, service } from './fixtures/users'
import { hydrated, overflows, smallTargets, squeezed } from './helpers'

test.afterEach(dropWaiting)

// P3-S1…S5, S8, S9 · F2.1, F2.2, ROLE5: the volunteer feed, one-tap join, the queue, a proposal and its curator (§9.4).
// The database keeps the actions of every run, so a card is searched by its own word and taken by its id.
const NO_CELEBRATION = () => localStorage.setItem('qadam:celebrated:first_join', '1')

const checkScreen = async (page: Page) => {
  expect(await overflows(page)).toEqual([])
  expect(await smallTargets(page)).toEqual([])
  expect(await squeezed(page)).toEqual([])
}
const open = async (page: Page, path: string) => {
  await page.goto(path)
  await hydrated(page)
}
const card = (page: Page, { id }: Pick<TestAction, 'id'>) =>
  page.locator(`[data-testid="initiative-card"][data-id="${id}"]`)
/**
 * Taps the field, then types, as people do. The sections of a page hydrate after its shell: a tap makes React finish the
 * one it hits, but `fill` alone sends an `input` event without a tap or a key before it, and that text can be lost.
 */
const type = async (field: Locator, text: string) => {
  await field.click()
  await field.fill(text)
}
/** Types the word all wanted cards share, and waits until the feed holds these cards only. */
const search = async (page: Page, word: string, found: number) => {
  await type(page.getByTestId('volunteer-search'), word)
  await expect(page.getByTestId('initiative-card')).toHaveCount(found)
}
const toast = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })
const statusOf = async (action: TestAction, student: { id: string }) =>
  (await signupOf(action, student))?.status ?? null
const panel = (page: Page) => page.getByTestId('volunteer-join-panel')
/** The latest notification about this action: other specs publish actions, and those reach every verified student. */
const notified = (page: Page, title: string, text: string) =>
  page.getByTestId('notification-item').filter({ hasText: title }).filter({ hasText: text })

// V1 · F2.2, N3
test('one tap joins; the bell tells it; the student takes it back', async ({ page }) => {
  const word = uniqueWord()
  const action = await createAction({ title: `Уборка ${word}`, capacity: 5 })
  const full = await createAction({ title: `Концерт ${word}`, capacity: 1 })
  await addSignup(full, await createStudent())
  const student = await createStudent()
  await page.addInitScript(NO_CELEBRATION)
  await signIn(page, student)
  await expect(page.getByTestId('notification-bell').filter({ visible: true })).toBeVisible()

  await open(page, '/volunteer')
  await search(page, word, 2)
  // The filters are chips over the list on phones and a column beside it on a wide screen
  const chip = page.getByTestId('volunteer-chip-spots')
  await ((await chip.isVisible()) ? chip : page.getByTestId('volunteer-filter-spots-free')).click()
  await expect(card(page, full)).toHaveCount(0)
  await expect(card(page, action)).toContainText('0 из 5 мест')
  await checkScreen(page)

  await card(page, action).getByTestId('volunteer-join-button').click()
  await expect(card(page, action).getByTestId('volunteer-status-pill')).toHaveText('В списке')
  await expect(toast(page, 'Ты в списке. Напомним за день.')).toBeVisible()
  await expect.poll(() => statusOf(action, student)).toBe('registered')

  await open(page, '/home')
  await expect(page.getByTestId('notification-bell-dot').filter({ visible: true })).toBeVisible()
  await open(page, '/notifications')
  await expect(notified(page, 'Ты в списке', action.title)).toHaveCount(1)

  await open(page, `/volunteer/${action.id}`)
  await expect(panel(page)).toHaveAttribute('data-state', 'registered')
  await checkScreen(page)
  await page.getByTestId('volunteer-cancel-button').click()
  await page.getByTestId('volunteer-cancel-confirm').click()
  await expect(panel(page).getByTestId('volunteer-join-button')).toBeVisible()
  await expect.poll(() => statusOf(action, student)).toBe('cancelled')
})

// V2 · F2.2
test('a full action puts the student in the queue, and the place stays after a reload', async ({ page }) => {
  const action = await createAction({ capacity: 1 })
  await addSignup(action, await createStudent())
  await addSignup(action, await createStudent(), 'waitlisted')
  const student = await createStudent()
  await signIn(page, student)

  await open(page, `/volunteer/${action.id}`)
  await expect(panel(page)).toHaveAttribute('data-state', 'waitlist')
  await page.getByTestId('volunteer-waitlist-button').click()
  const place = page.getByTestId('volunteer-wait-position')
  await expect(place).toHaveText('Место в очереди: 2')
  await checkScreen(page)
  await page.reload()
  await hydrated(page)
  await expect(place).toHaveText('Место в очереди: 2')
  expect(await statusOf(action, student)).toBe('waitlisted')

  await page.getByTestId('volunteer-leave-queue').click()
  await page.getByTestId('volunteer-leave-queue-confirm').click()
  await expect(page.getByTestId('volunteer-waitlist-button')).toBeVisible()
  await expect.poll(() => statusOf(action, student)).toBe('cancelled')
})

// V3 · R5, N9
test('before the school has confirmed: public actions only, and the button asks for the code', async ({ page }) => {
  const word = uniqueWord()
  const shown = await createAction({ title: `Приют ${word}`, visibility: 'public' })
  const inner = await createAction({ title: `Библиотека ${word}` })
  const student = await createStudent({ verified: false })
  await signIn(page, student)

  await open(page, '/volunteer')
  await search(page, word, 1)
  await expect(card(page, shown)).toBeVisible()
  await card(page, shown).getByTestId('volunteer-confirm-school').click()
  await expect(page.getByTestId('confirm-school-sheet')).toBeVisible()
  await expect(page.getByTestId('confirm-school-code')).toBeVisible()
  await checkScreen(page)
  expect(await statusOf(shown, student)).toBeNull()

  await open(page, `/volunteer/${inner.id}`)
  await expect(page.getByRole('link', { name: 'Смотреть акции' })).toBeVisible()
  await expect(page.getByTestId('initiative-detail')).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText(inner.title)
})

const fillAction = async (page: Page, title: string) => {
  const field = (name: string) => page.getByTestId(`initiative-form-${name}`)
  const inTenDays = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10)
  await type(field('title'), title)
  await field('description').fill('Моем кормушки и насыпаем корм. Возьми варежки.')
  await page.locator('input[name="initiative-form-category"][value="animals"]').check()
  await field('date').fill(inTenDays)
  await field('startTime').fill('11:00')
  await field('location').fill('Школьный сад')
}
const fillProposal = async (page: Page, title: string, teacher: { id: string }) => {
  await fillAction(page, title)
  await page.getByTestId('initiative-form-preferredCuratorId').click()
  await page.locator(`dialog[open] input[value="${teacher.id}"]`).check()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
}

// V4 · F2.1, ROLE5
test('a student proposes, the teacher approves and makes the student a coordinator', async ({ page, browser }) => {
  const teacher = await createTeacher('verified')
  const student = await createStudent()
  const word = uniqueWord()
  const title = `Кормушки ${word}`
  await signIn(page, student)
  await open(page, '/volunteer/new')
  await fillProposal(page, title, teacher)
  await checkScreen(page)
  await page.getByTestId('initiative-form-submit').click()
  await expect(page.getByTestId('proposal-sent')).toContainText('Акция у учителя на согласовании.')
  await checkScreen(page)
  const { data: proposal } = await service.from('initiatives').select('id, status').eq('title', title).single()
  expect(proposal!.status).toBe('pending_approval')

  const staff = await signInAs(browser, teacher, '/teacher/initiatives?seg=pending')
  const row = staff.locator(`[data-testid="teacher-proposal"][data-id="${proposal!.id}"]`)
  await expect(row).toContainText(title)
  await checkScreen(staff)
  await row.getByTestId('proposal-approve').click()
  await expect(staff.getByTestId('approve-sheet')).toBeVisible()
  await staff.getByTestId('approve-grant-toggle').check()
  await checkScreen(staff)
  await staff.getByTestId('approve-confirm').click()
  await expect(toast(staff, 'Акция опубликована. Вы куратор.')).toBeVisible()
  await expect(row).toHaveCount(0)
  await staff.close()

  await open(page, '/volunteer')
  await search(page, word, 1)
  await expect(card(page, proposal!)).toContainText('Предложил ученик · куратор Айгерим')
  await open(page, '/notifications')
  await expect(notified(page, 'Акцию одобрили', title)).toHaveCount(1)
  const { data: grants } = await service
    .from('coordinator_grants')
    .select('scope, initiative_id, revoked_at')
    .eq('user_id', student.id)
  expect(grants).toEqual([{ scope: 'initiative', initiative_id: proposal!.id, revoked_at: null }])
})

// P3-S9
test('a proposal comes back with a reason; the student corrects it and sends it again', async ({ page, browser }) => {
  const teacher = await createTeacher('verified')
  const student = await createStudent()
  const action = await createAction({ status: 'pending_approval', teacher, proposedBy: student })
  const staff = await signInAs(browser, teacher, '/teacher/initiatives?seg=pending')
  const row = staff.locator(`[data-testid="teacher-proposal"][data-id="${action.id}"]`)
  await row.getByTestId('proposal-return').click()
  await expect(staff.getByTestId('return-sheet')).toBeVisible()
  await staff.getByTestId('return-reason-details').click()
  await staff.getByTestId('return-comment').fill('Напиши, что взять с собой')
  await checkScreen(staff)
  await staff.getByTestId('return-confirm').click()
  await expect(toast(staff, 'Предложение вернулось ученику.')).toBeVisible()
  await expect(row).toHaveCount(0)

  const reason = 'Мало деталей. Напиши, что взять с собой'
  await signIn(page, student)
  await open(page, '/notifications')
  await notified(page, 'Акцию вернули', reason).click()
  await expect(page).toHaveURL(new RegExp(`/volunteer/${action.id}$`))
  await expect(panel(page)).toHaveAttribute('data-state', 'ownDraft')
  await expect(page.getByTestId('initiative-detail')).toContainText(`Учитель вернул акцию: ${reason}`)
  await checkScreen(page)
  await page.getByTestId('volunteer-fix-resend').click()
  await expect(page.getByTestId('initiative-form-returned')).toContainText(reason)
  await expect(page.getByTestId('initiative-form-title')).toHaveValue(action.title)
  await type(page.getByTestId('initiative-form-description'), 'Возьми перчатки, воду и тёплую куртку.')
  await page.getByTestId('initiative-form-submit').click()
  await expect(page.getByTestId('proposal-sent')).toBeVisible()

  await open(staff, '/teacher/initiatives?seg=pending')
  await expect(row).toHaveCount(1)
  await staff.close()
  const { data } = await service.from('initiatives').select('status, description').eq('id', action.id).single()
  expect(data).toEqual({ status: 'pending_approval', description: 'Возьми перчатки, воду и тёплую куртку.' })
  await dropAction(action) // the list of proposals is the same for the whole school
})

// P3-S4
test('two actions at the same time: the student is asked first', async ({ page }) => {
  const word = uniqueWord()
  const mine = await createAction({ title: `Ярмарка ${word}`, hours: 3 })
  const other = await createAction({ title: `Матч ${word}`, startsIn: 74 })
  const student = await createStudent()
  await addSignup(mine, student)
  await page.addInitScript(NO_CELEBRATION)
  await signIn(page, student)
  await open(page, '/volunteer')
  await search(page, word, 2)
  const join = card(page, other).getByTestId('volunteer-join-button')
  const sheet = page.getByTestId('volunteer-overlap-sheet')

  await join.click()
  await expect(sheet).toContainText(`В это время у тебя уже есть «${mine.title}».`)
  await checkScreen(page)
  await sheet.getByTestId('confirm-sheet-cancel').click()
  await expect(sheet).toHaveCount(0)
  await expect(join).toBeVisible()
  expect(await statusOf(other, student)).toBeNull()

  await join.click()
  await sheet.getByTestId('confirm-sheet-confirm').click()
  await expect(card(page, other).getByTestId('volunteer-status-pill')).toHaveText('В списке')
  await expect.poll(() => statusOf(other, student)).toBe('registered')
})

// F2.2
test('«Отменить» in the toast takes the registration back', async ({ page }) => {
  const word = uniqueWord()
  const action = await createAction({ title: `Квест ${word}` })
  const student = await createStudent()
  await page.addInitScript(NO_CELEBRATION)
  await signIn(page, student)
  await open(page, '/volunteer')
  await search(page, word, 1)
  await card(page, action).getByTestId('volunteer-join-button').click()
  await toast(page, 'Ты в списке. Напомним за день.').getByRole('button', { name: 'Отменить' }).click()
  await expect(toast(page, 'Запись отменена.')).toBeVisible()
  await expect(card(page, action).getByTestId('volunteer-join-button')).toBeVisible()
  await expect(card(page, action).getByTestId('volunteer-status-pill')).toHaveCount(0)
  await expect.poll(() => statusOf(action, student)).toBe('cancelled')
})

// P3-S3
test('the first registration is celebrated once', async ({ page }) => {
  const word = uniqueWord()
  const [first, second] = [
    await createAction({ title: `Первая ${word}` }),
    await createAction({ title: `Вторая ${word}`, startsIn: 96 }),
  ]
  await signIn(page, await createStudent())
  await open(page, '/volunteer')
  await search(page, word, 2)
  const party = page.getByTestId('celebration-screen')

  await card(page, first).getByTestId('volunteer-join-button').click()
  await expect(party).toContainText('Первая акция — ты в деле!')
  await checkScreen(page)
  await party.getByRole('button', { name: 'Понятно' }).click()
  await expect(party).toHaveCount(0)
  await expect(toast(page, 'Ты в списке. Напомним за день.')).toBeVisible()

  // The next one, in the same visit and after a reload, only gets the toast
  await page.reload()
  await hydrated(page)
  await card(page, second).getByTestId('volunteer-join-button').click()
  await expect(toast(page, 'Ты в списке. Напомним за день.')).toBeVisible()
  await expect(card(page, second).getByTestId('volunteer-status-pill')).toHaveText('В списке')
  await expect(party).toHaveCount(0)
})

// P3-S5, N-05
test('the curator cancels with a reason, and a registered student reads it', async ({ page, browser }) => {
  const teacher = await createTeacher('verified')
  const action = await createAction({ teacher })
  const student = await createStudent()
  await addSignup(action, student)
  const staff = await signInAs(browser, teacher, `/teacher/initiatives/${action.id}`)
  await staff.getByTestId('initiative-menu').click()
  await staff.getByTestId('initiative-cancel').click()
  await expect(staff.getByTestId('cancel-sheet')).toBeVisible()
  await staff.getByTestId('cancel-sheet-reason').fill('Штормовое предупреждение')
  await checkScreen(staff)
  await staff.getByTestId('cancel-sheet-confirm').click()
  await expect(toast(staff, 'Акция отменена')).toBeVisible()
  await staff.close()

  await signIn(page, student)
  await open(page, '/notifications')
  await notified(page, 'Акция отменена', `«${action.title}» отменили: Штормовое предупреждение.`).click()
  await expect(page).toHaveURL(new RegExp(`/volunteer/${action.id}$`))
  await expect(panel(page)).toHaveAttribute('data-state', 'cancelled')
  await expect(page.getByTestId('initiative-detail')).toContainText('Причина: Штормовое предупреждение')
  await expect(page.getByTestId('volunteer-cancel-button')).toHaveCount(0)
})

// P3-S5, N-04
test('a new place is announced in the form and reaches a registered student', async ({ page, browser }) => {
  const teacher = await createTeacher('verified')
  const action = await createAction({ teacher })
  const student = await createStudent()
  await addSignup(action, student)
  const staff = await signInAs(browser, teacher, `/teacher/initiatives/${action.id}`)
  await staff.getByTestId('initiative-menu').click()
  await staff.getByTestId('initiative-edit').click()
  await expect(staff).toHaveURL(/mode=edit/)
  const notice = staff.getByTestId('initiative-form-change-notice')
  await expect(staff.getByTestId('initiative-form-title')).toHaveValue(action.title)
  // Another title is nobody's business
  await type(staff.getByTestId('initiative-form-title'), `${action.title} 2`)
  await expect(staff.getByTestId('initiative-form-title')).toHaveValue(`${action.title} 2`)
  await expect(notice).toHaveCount(0)
  await staff.getByTestId('initiative-form-title').fill(action.title)
  await staff.getByTestId('initiative-form-location').fill('Актовый зал')
  await expect(notice).toHaveText('Участники получат уведомление об изменении.')
  await checkScreen(staff)
  await staff.getByTestId('initiative-form-submit').click()
  await expect(toast(staff, 'Сохранено')).toBeVisible()
  await staff.close()

  await signIn(page, student)
  await open(page, '/notifications')
  await expect(
    notified(page, 'Акция изменилась', `«${action.title}» перенесли: новое место — Актовый зал.`),
  ).toHaveCount(1)
  await open(page, `/volunteer/${action.id}`)
  await expect(page.getByTestId('initiative-facts')).toContainText('Актовый зал')
})

// Round 4: stale pages, lost answers and the page of a proposal ------------------------------------------------

/** The server does its work, and the answer to the next Server Action never arrives. */
const loseNextAnswer = async (page: Page) => {
  let lost = false
  await page.route('**/*', async (route) => {
    if (lost || route.request().method() !== 'POST' || !route.request().headers()['next-action'])
      return route.fallback()
    lost = true
    await route.fetch()
    await route.abort('connectionreset')
  })
  return () => expect.poll(() => lost).toBe(true)
}
const proposalRow = (page: Page, { id }: { id: string }) =>
  page.locator(`[data-testid="teacher-proposal"][data-id="${id}"]`)
const stored = async ({ id }: { id: string }) => {
  const { data, error } = await service
    .from('initiatives')
    .select('status, title, location, starts_at, ends_at, hours_awarded, approved_by')
    .eq('id', id)
    .single()
  if (error) throw error
  return data
}

// US-VOL-08
test('the teacher reads the whole proposal on its page and approves it there', async ({ page }) => {
  const teacher = await createTeacher('verified')
  const action = await createAction({
    status: 'pending_approval',
    proposedBy: await createStudent(),
    teacher: await createTeacher('verified'), // chosen by the student, but anybody of the staff may decide
    title: `Концерт ${uniqueWord()}`,
    description: 'Идём в дом престарелых вечером. Поём и дарим открытки.',
    format: 'hybrid',
    location: 'Дом престарелых',
    off_campus: true,
    online_url: 'https://meet.example.test/veterans',
    capacity: 7,
    grade_min: 8,
    grade_max: 11,
  })
  await signIn(page, teacher)
  await open(page, '/teacher/initiatives?seg=pending')
  await proposalRow(page, action).getByRole('link', { name: action.title }).click()
  const proposal = page.getByTestId('proposal-page')
  await expect(proposal).toContainText('Идём в дом престарелых вечером. Поём и дарим открытки.')
  const facts = page.getByTestId('proposal-facts')
  for (const fact of ['Вне школы', 'Дом престарелых', 'https://meet.example.test/veterans', 'Для 8–11 классов'])
    await expect(facts).toContainText(fact)
  await expect(facts).toContainText('Предложил ученик')
  await expect(proposal).not.toContainText(/Айгерим|Тестова/) // the name of the student
  await checkScreen(page)

  await page.getByTestId('proposal-approve').click()
  await page.getByTestId('approve-confirm').click()
  await expect(page.getByTestId('approve-adult')).toHaveAttribute('aria-invalid', 'true')
  await page.getByTestId('approve-adult').check()
  await checkScreen(page)
  await page.getByTestId('approve-confirm').click()
  await expect(toast(page, 'Акция опубликована. Вы куратор.')).toBeVisible()
  // The same address is now the list of the action, and this teacher curates it
  await expect(page.getByTestId('attendance-board')).toBeVisible()
  await expect(page.getByTestId('initiative-menu')).toBeVisible()
  await expect(proposal).toHaveCount(0)
  expect(await stored(action)).toMatchObject({ status: 'published', approved_by: teacher.id, hours_awarded: 3 })
})

for (const role of ['teacher', 'school_admin'] as const)
  test(`the page of a returned proposal leads on (${role})`, async ({ page }) => {
    const action = await createAction({ status: 'pending_approval', proposedBy: await createStudent() })
    await signIn(
      page,
      role === 'teacher'
        ? await createTeacher('verified')
        : { email: 'zavuch@binom.test', password: process.env.SEED_PASSWORD! },
    )
    await open(page, `/teacher/initiatives/${action.id}`)
    await page.getByTestId('proposal-return').click()
    await page.getByTestId('return-reason-details').click()
    await page.getByTestId('return-confirm').click()
    await expect(toast(page, 'Предложение вернулось ученику.')).toBeVisible()
    await expect(page.getByTestId('proposal-with-student')).toBeVisible()
    await expect(page.getByTestId('proposal-return')).toHaveCount(0)
    await checkScreen(page)
    await page.getByTestId('proposal-to-list').click()
    await expect(page).toHaveURL(/\/teacher\/initiatives\?seg=pending$/)
    await expect(proposalRow(page, action)).toHaveCount(0)
  })

test('«Одобрить» on an old list shows the new version first', async ({ page }) => {
  const student = await createStudent()
  const teacher = await createTeacher('verified')
  const action = await createAction({ status: 'pending_approval', teacher, proposedBy: student, location: 'Парк' })
  await signIn(page, teacher)
  await open(page, '/teacher/initiatives?seg=pending')
  const row = proposalRow(page, action)
  await expect(row).toContainText('Парк')
  const { starts_at } = await stored(action)
  const { error } = await (
    await clientFor(student)
  )
    .from('initiatives')
    .update({ location: 'Гаражи за рынком', ends_at: new Date(Date.parse(starts_at) + 3_600_000).toISOString() })
    .eq('id', action.id)
  expect(error).toBeNull()

  await row.getByTestId('proposal-approve').click()
  await page.getByTestId('approve-confirm').click()
  await expect(toast(page, 'Акцию изменили — проверьте ещё раз.')).toBeVisible()
  await expect(page.getByTestId('approve-sheet')).toHaveCount(0)
  await expect(row).toContainText('Гаражи за рынком')
  expect((await stored(action)).status).toBe('pending_approval')

  await row.getByTestId('proposal-approve').click()
  await expect(page.getByTestId('approve-hours')).toHaveValue('1')
  await page.getByTestId('approve-confirm').click()
  await expect(toast(page, 'Акция опубликована. Вы куратор.')).toBeVisible()
  expect(await stored(action)).toMatchObject({ status: 'published', hours_awarded: 1 })
})

test('a proposal whose day has passed is not published, but can get a new day', async ({ page }) => {
  const teacher = await createTeacher('verified')
  const action = await createAction({
    status: 'pending_approval',
    teacher,
    proposedBy: await createStudent(),
    startsIn: -48,
  })
  await signIn(page, teacher)
  await open(page, '/teacher/initiatives?seg=pending')
  const row = proposalRow(page, action)
  await expect(row).toContainText('Дата акции уже прошла.')
  await expect(row.getByTestId('proposal-approve')).toHaveCount(0)
  await row.getByRole('link', { name: action.title }).click()
  await expect(page.getByTestId('proposal-page')).toContainText('Дата акции уже прошла.')
  await checkScreen(page)
  await page.getByTestId('proposal-edit').click()
  const inTenDays = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10)
  await page.getByTestId('initiative-form-date').fill(inTenDays)
  await page.getByTestId('initiative-form-submit').click()
  await expect(toast(page, 'Акция опубликована. Вы куратор.')).toBeVisible()
  await expect(page.getByTestId('attendance-board')).toBeVisible()
  expect(await stored(action)).toMatchObject({ status: 'published', approved_by: teacher.id })
})

test.describe('a lost answer', () => {
  test.use({ serviceWorkers: 'block' }) // in WebKit `page.route` sees nothing of a page that a worker controls
  test('a lost answer to «Одобрить»: the second tap says that it worked', async ({ page }) => {
    const teacher = await createTeacher('verified')
    const action = await createAction({ status: 'pending_approval', teacher, proposedBy: await createStudent() })
    await signIn(page, teacher)
    await open(page, '/teacher/initiatives?seg=pending')
    await proposalRow(page, action).getByTestId('proposal-approve').click()
    const lost = await loseNextAnswer(page)
    await page.getByTestId('approve-confirm').click()
    await lost()
    // An open sheet says it itself
    await expect(page.getByTestId('approve-sheet').getByRole('alert')).toContainText('Не получилось.')
    expect((await stored(action)).status).toBe('published')
    await page.getByTestId('approve-confirm').click()
    await expect(toast(page, 'Акция опубликована. Вы куратор.')).toBeVisible()
    await expect(proposalRow(page, action)).toHaveCount(0)
  })

  for (const who of ['teacher', 'student'] as const)
    test(`a lost answer to the form of a ${who} leaves one action, not two`, async ({ page }) => {
      const teacher = await createTeacher('verified')
      await signIn(page, who === 'teacher' ? teacher : await createStudent())
      await open(page, who === 'teacher' ? '/teacher/initiatives/new' : '/volunteer/new')
      const title = `Кормушки ${uniqueWord()}`
      if (who === 'student') await fillProposal(page, title, teacher)
      else await fillAction(page, title)
      const lost = await loseNextAnswer(page)
      await page.getByTestId('initiative-form-submit').click()
      await lost()
      await expect(toast(page, 'Не получилось. Попробуй')).toBeVisible()
      await expect(page.getByTestId('initiative-form-title')).toHaveValue(title)
      // What was corrected between the two taps counts
      await page.getByTestId('initiative-form-location').fill('Школьный двор')
      await page.getByTestId('initiative-form-submit').click()
      if (who === 'student') await expect(page.getByTestId('proposal-sent')).toBeVisible()
      else await expect(toast(page, 'Акция опубликована.')).toBeVisible()

      const { data: rows } = await service.from('initiatives').select('id, status, location').eq('title', title)
      expect(rows).toEqual([
        {
          id: expect.any(String),
          status: who === 'student' ? 'pending_approval' : 'published',
          location: 'Школьный двор',
        },
      ])
      const kind = who === 'student' ? 'initiative.proposed' : 'initiative.new'
      const { data: told } = await service
        .from('notifications')
        .select('user_id')
        .eq('kind', kind)
        .eq('payload->>initiative_id', rows![0]!.id)
        .limit(1000)
      expect(told!.length).toBeGreaterThan(0)
      expect(new Set(told!.map((n) => n.user_id)).size).toBe(told!.length)
      await dropAction(rows![0]!)
    })
})

test('an old form saves its own changes and leaves the ones of somebody else', async ({ page }) => {
  const teacher = await createTeacher('verified')
  const action = await createAction({ teacher })
  await signIn(page, teacher)
  await open(page, `/teacher/initiatives/${action.id}?mode=edit`)
  await expect(page.getByTestId('initiative-form-title')).toHaveValue(action.title)
  const before = await stored(action)
  const nextDay = (at: string) => new Date(Date.parse(at) + 86_400_000).toISOString()
  const moved = { starts_at: nextDay(before.starts_at), ends_at: nextDay(before.ends_at), location: 'Актовый зал' }
  const zavuch = await seeded('zavuch@binom.test')
  expect((await zavuch.from('initiatives').update(moved).eq('id', action.id)).error).toBeNull()

  await type(page.getByTestId('initiative-form-title'), `${action.title} 2`)
  await page.getByTestId('initiative-form-submit').click()
  await expect(toast(page, 'Сохранено')).toBeVisible()
  const after = await stored(action)
  expect(after).toMatchObject({ title: `${action.title} 2`, location: 'Актовый зал' })
  expect(Date.parse(after.starts_at)).toBe(Date.parse(moved.starts_at))
  expect(Date.parse(after.ends_at)).toBe(Date.parse(moved.ends_at))
})

test('the form of a proposal takes over what the student has corrected', async ({ page }) => {
  const teacher = await createTeacher('verified')
  const student = await createStudent()
  const action = await createAction({ status: 'pending_approval', teacher, proposedBy: student })
  await signIn(page, teacher)
  await open(page, `/teacher/initiatives/${action.id}?mode=edit`)
  await type(page.getByTestId('initiative-form-title'), `${action.title} 2`)
  await (await clientFor(student)).from('initiatives').update({ location: 'Стадион' }).eq('id', action.id)
  await page.getByTestId('initiative-form-submit').click()
  await expect(toast(page, 'Акцию изменили — проверьте ещё раз.')).toBeVisible()
  await expect(page.getByTestId('initiative-form-location')).toHaveValue('Стадион')
  await expect(page.getByTestId('initiative-form-title')).toHaveValue(`${action.title} 2`)
  expect((await stored(action)).status).toBe('pending_approval')
  await page.getByTestId('initiative-form-submit').click()
  await expect(toast(page, 'Акция опубликована. Вы куратор.')).toBeVisible()
  expect(await stored(action)).toMatchObject({
    status: 'published',
    title: `${action.title} 2`,
    location: 'Стадион',
  })
})

test('a proposal the student has withdrawn is not published from an old form', async ({ page }) => {
  const student = await createStudent()
  const action = await createAction({ status: 'pending_approval', proposedBy: student })
  await signIn(page, account('zavuch@binom.test')) // the school_admin curates every action of the school
  await open(page, `/teacher/initiatives/${action.id}?mode=edit`)
  await expect(page.getByTestId('initiative-form-title')).toHaveValue(action.title)
  const author = await clientFor(student)
  expect(
    (await author.rpc('set_initiative_status', { p_initiative_id: action.id, p_status: 'draft' })).error,
  ).toBeNull()
  await author.from('initiatives').update({ location: 'Гаражи за рынком' }).eq('id', action.id)
  await page.getByTestId('initiative-form-submit').click()
  await expect(toast(page, 'Акцию изменили — проверьте ещё раз.')).toBeVisible()
  await expect(page.getByTestId('proposal-with-student')).toBeVisible()
  expect((await stored(action)).status).toBe('draft')
  await checkScreen(page)
  await page.goto(`/teacher/initiatives/new?from=${action.id}`) // nor is it something to copy
  await expect(page.getByTestId('initiative-form')).toHaveCount(0)
})

test.describe('on a slow phone', () => {
  test.use({ serviceWorkers: 'block' })
  test('the form keeps what was filled in before the page came alive', async ({ page }) => {
    const teacher = await createTeacher('verified')
    await signIn(page, teacher)
    let release = () => {}
    const filled = new Promise<void>((done) => (release = done))
    await page.route('**/_next/static/**/*.js*', async (route) => (await filled, route.continue()))
    await page.goto('/teacher/initiatives/new', { waitUntil: 'commit' })
    const field = (name: string) => page.getByTestId(`initiative-form-${name}`)
    const title = `Кормушки ${uniqueWord()}`
    await fillAction(page, title)
    await field('durationHours').fill('5')
    await page.locator('#initiative-form-capacity').fill('12')
    await field('place-off').check({ force: true })
    expect(await page.locator('html[data-hydrated]').count()).toBe(0)
    release()
    await hydrated(page)
    await field('adultOnSite').check() // asked for only since the place is known to be away from the school
    await field('submit').click()
    await expect(toast(page, 'Акция опубликована.')).toBeVisible()
    const { data } = await service
      .from('initiatives')
      .select('category, capacity, hours_awarded, off_campus, location, status')
      .eq('title', title)
      .single()
    expect(data).toEqual({
      category: 'animals',
      capacity: 12,
      hours_awarded: 5,
      off_campus: true,
      location: 'Школьный сад',
      status: 'published',
    })
  })
})

// F2.2
test('«Записаться» on an old page: the refusal brings the page up to date', async ({ page }) => {
  const cancelled = await createAction()
  const full = await createAction({ capacity: 1, waitlist_enabled: false })
  await signIn(page, await createStudent())
  await open(page, `/volunteer/${cancelled.id}`)
  await expect(panel(page)).toHaveAttribute('data-state', 'open')
  await dropAction(cancelled)
  await page.getByTestId('volunteer-join-button').click()
  await expect(panel(page)).toHaveAttribute('data-state', 'cancelled')
  await expect(page.getByTestId('volunteer-join-button')).toHaveCount(0)

  await open(page, `/volunteer/${full.id}`)
  await expect(panel(page)).toHaveAttribute('data-state', 'open')
  await addSignup(full, await createStudent())
  await page.getByTestId('volunteer-join-button').click()
  await expect(panel(page)).toHaveAttribute('data-state', 'full')
  await checkScreen(page)
})

test('«Прошедшие» goes on after fifty actions', async ({ page }) => {
  const teacher = await createTeacher('verified')
  const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
  const { data: template } = await service
    .from('initiatives')
    .select('school_id, category, format, location')
    .limit(1)
    .single()
  const { data: rows, error } = await service
    .from('initiatives')
    .insert(
      Array.from({ length: 52 }, (_, i) => ({
        ...template!,
        title: `Прошла ${i + 1}`,
        status: 'completed' as const,
        starts_at: day(i + 2),
        ends_at: day(i + 1.9),
        created_by: teacher.id,
        approved_by: teacher.id,
      })),
    )
    .select('id')
  expect(error).toBeNull()
  try {
    await signIn(page, teacher)
    await open(page, '/teacher/initiatives')
    const past = page.getByTestId('teacher-initiative-past')
    await expect(past).toHaveCount(50)
    await page.getByTestId('past-more').click()
    await expect(past).toHaveCount(52)
    await expect(past.nth(50).getByRole('link', { name: 'Прошла 51' })).toBeFocused()
    await expect(page.getByTestId('past-more')).toHaveCount(0)
    await checkScreen(page)
    await page.reload()
    await expect(past).toHaveCount(52)
  } finally {
    const ids = rows!.map((row) => row.id)
    await service.from('initiatives').delete().in('id', ids)
  }
})
