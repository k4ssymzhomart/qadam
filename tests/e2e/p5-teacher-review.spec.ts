import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readXlsx, unzip } from '../unit/export/read-xlsx'
import { addSignup, confirmList, createAction, makeCoordinator, type TestAction } from './fixtures/actions'
import { kept } from './fixtures/committee'
import { addWork, complain, createSchool, dropSchools, join, newsOf, type Member } from './fixtures/moderation'
import {
  accept,
  addEnded,
  addNewcomer,
  addSent,
  certificatesFor,
  day,
  decisionsOn,
  defencesOf,
  legalName,
  longDay,
  membershipOf,
  sendAgain,
  sendBack,
  shortDay,
  stateOf,
  takeBack,
  type SentWork,
} from './fixtures/reviews'
import { signIn, signInAs } from './fixtures/sign-in'
import { clientFor } from './fixtures/users'
import { BASE_URL, hydrated, overflows, pick, smallTargets, squeezed } from './helpers'

// P5-S1 to S6 and S16, §6.2.1–§6.2.4 · FLOW3, F3.4, F4.1, F5.4, N5, N6, N9: what waits for a teacher and for the deputy
// head, the queue, one work from its first version to the certificate of its defence, and the spreadsheet of an action.
// Every test has a school of its own, which goes afterwards.
test.afterEach(dropSchools)

const INBOX = '/teacher'
const QUEUE = '/teacher/reviews'
/** Long enough to be sent for a review */
const TEXT = 'Две недели измеряли влажность почвы в школьной теплице и сравнили показания трёх самодельных датчиков.'
const NEW_TEXT =
  'Добавили список источников и повторили измерения в четырёх теплицах, чтобы проверить свой первый вывод.'

const checkScreen = async (page: Page) => {
  expect(await overflows(page)).toEqual([])
  expect(await smallTargets(page)).toEqual([])
  expect(await squeezed(page)).toEqual([])
}
/** What a screen reader or weak eyes would stumble over (§9.3 item 5) */
const checkAxe = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
  const serious = violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')
  expect(serious.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(' | ')}`)).toEqual([])
}
const open = async (page: Page, path: string) => {
  await page.goto(path)
  await hydrated(page)
}
/** Taps first: before its part of the page has hydrated, `fill` alone can be lost. */
const type = async (field: Locator, text: string) => {
  await field.click()
  await field.fill(text)
}
const toast = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })
const noSheet = (page: Page) => expect(page.locator('dialog[open]')).toHaveCount(0)
/** What is in the page twice, for phones and for wider screens, or in a menu that is closed */
const seen = (page: Page, testId: string) => page.getByTestId(testId).filter({ visible: true })
/** Everything the server sends for this address, the data for React included, and not only what is drawn */
const source = async (page: Page, path: string) => {
  const response = await page.request.get(path)
  const html = await response.text()
  return { status: response.status(), has: (words: readonly string[]) => words.filter((word) => html.includes(word)) }
}
/** From 1200 px the queue is a table, and the decision stands beside the work. */
const isWide = (page: Page) => page.viewportSize()!.width >= 1200
/** The ids of these rows, in the order of the page */
const idsOf = (rows: Locator) => rows.evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.id))
const ids = (...items: { id: string }[]) => items.map(({ id }) => id)

/** A school with one student and one teacher: most tests need no more. */
const createClass = async () => {
  const school = await createSchool()
  const [author, teacher] = await Promise.all([join(school), join(school, { role: 'teacher' })])
  return { school, author, teacher }
}

// The inbox ------------------------------------------------------------------------------------------------------------

const section = (page: Page, key: string) => page.getByTestId(`inbox-section-${key}`)
const inboxRow = (page: Page, { id }: { id: string }) => page.locator(`[data-testid="inbox-row"][data-id="${id}"]`)
const sectionsOf = (page: Page) =>
  page
    .locator('[data-testid^="inbox-section-"]')
    .evaluateAll((all) => all.map((one) => one.getAttribute('data-testid')!.replace('inbox-section-', '')))
/** The place «Входящие» in the bar of a phone or in the rail */
const inboxTab = (page: Page) => page.getByTestId(/^(tab|rail)-inbox$/).filter({ visible: true })

/** A morning at school: works, lists, proposals, new people and a complaint wait at once, not all of them for everybody. */
const createMorning = async () => {
  const school = await createSchool()
  const [author, mate, newcomer, teacher, colleague, newTeacher, deputy] = await Promise.all([
    join(school),
    join(school, { grade: 10 }),
    addNewcomer(school, { grade: 7 }),
    join(school, { role: 'teacher' }),
    join(school, { role: 'teacher' }),
    join(school, { role: 'teacher', waits: true }),
    join(school, { role: 'school_admin' }),
  ])
  const [oldest, ofTeam, third, newest, reported] = await Promise.all([
    addSent(author, { waits: 4, revision_count: 1 }),
    addSent(author, { waits: 2, mates: [mate] }),
    addSent(mate, { waits: 1 }),
    addSent(mate),
    addWork(author, colleague),
  ])
  const [list, theirList, today, proposal] = await Promise.all([
    addEnded(teacher, [author, mate]),
    addEnded(colleague, [author], 3),
    createAction({ school_id: school, teacher, startsIn: 0, location: 'Школьный двор' }),
    createAction({ school_id: school, teacher, proposedBy: author, status: 'pending_approval' }),
  ])
  await complain(mate, reported, 'plagiarism')
  const people = { author, mate, newcomer, teacher, colleague, newTeacher, deputy }
  return { ...people, oldest, ofTeam, third, newest, reported, list, theirList, today, proposal }
}
/** «Имя Ф.», what everybody at school reads */
const displayName = ({ firstName, lastName }: Member) => `${firstName} ${lastName[0]}.`

// P5-S1, S2, S5, G4 · FLOW3, N6
test('a teacher finds what waits for them, the oldest first', async ({ page }) => {
  test.slow() // a whole morning
  const { author, mate, newcomer, teacher, oldest, ofTeam, third, list, theirList, today, proposal, ...others } =
    await createMorning()
  await signIn(page, teacher)
  await open(page, INBOX)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Входящие')
  await expect(section(page, 'students')).toBeVisible()
  expect(await sectionsOf(page)).toEqual(['reviews', 'confirm', 'proposals', 'today', 'students'])
  await checkScreen(page)
  await checkAxe(page)

  const reviews = section(page, 'reviews')
  await expect(reviews.getByText(isWide(page) ? '4 работы' : 'Ждут проверки · 4', { exact: true })).toBeVisible()
  await expect(reviews.getByText('Дольше всех ждёт: 4 дня').filter({ visible: true })).toBeVisible()
  expect(await idsOf(reviews.getByTestId('inbox-row'))).toEqual(ids(oldest, ofTeam, third)) // «Все» has the fourth
  await expect(reviews.getByRole('link', { name: 'Все' })).toHaveAttribute('href', QUEUE)
  await expect(inboxRow(page, oldest)).toContainText(oldest.title)
  await expect(inboxRow(page, oldest)).toContainText(`${legalName(author)} · 9 класс · ждёт 4 дня`)
  await expect(inboxRow(page, oldest)).toContainText('Раунд 2')
  await expect(inboxRow(page, ofTeam)).toContainText(`${ofTeam.team} · 2 ученика · ждёт 2 дня`)
  await expect(inboxRow(page, ofTeam)).not.toContainText('Раунд')
  await expect(inboxRow(page, third)).toContainText(`${legalName(mate)} · 10 класс · ждёт 1 день`)

  const confirm = section(page, 'confirm')
  await expect(confirm.getByRole('heading')).toHaveText('Подтвердите участников · 1')
  await expect(confirm).toContainText('Дольше всех ждёт: 1 день')
  await expect(inboxRow(page, list)).toContainText(list.title)
  await expect(inboxRow(page, list)).toContainText('2 отмечены · грамоты ещё не выданы')
  await expect(inboxRow(page, theirList)).toHaveCount(0) // the list of a colleague is not theirs to confirm

  await expect(section(page, 'proposals').getByRole('heading')).toHaveText('Предложения учеников · 1')
  await expect(inboxRow(page, proposal)).toContainText(`${displayName(author)} · 9 класс · просит вас стать куратором`)
  const answer = inboxRow(page, proposal).getByRole('link')
  await expect(answer).toHaveAttribute('href', '/teacher/initiatives?seg=pending')
  await expect(section(page, 'today').getByRole('heading')).toHaveText('Сегодня · 1')
  await expect(inboxRow(page, today)).toContainText(/\d\d:\d\d–\d\d:\d\d · Школьный двор/)
  const mark = inboxRow(page, today).getByRole('link', { name: `Отметить: ${today.title}` })
  await expect(mark).toHaveAttribute('href', `/teacher/initiatives/${today.id}`)
  await expect(section(page, 'students').getByRole('heading')).toHaveText('Ученики ждут подтверждения · 1')
  await expect(inboxRow(page, newcomer)).toContainText(legalName(newcomer))
  await expect(inboxRow(page, newcomer)).toContainText('7 класс · ждёт с сегодняшнего дня')

  // Whatever only the deputy head decides is not here in any other way either
  const names = [others.newTeacher.lastName, others.reported.title, theirList.title]
  for (const name of names) await expect(page.getByTestId('teacher-inbox')).not.toContainText(name)

  const primary = page.getByTestId('inbox-primary')
  await expect(primary).toHaveText('Начать проверку')
  await primary.click()
  await expect(page.getByTestId('review-page')).toHaveAttribute('data-id', oldest.id)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(oldest.title)
})

// P5-S1, S5, S8, §6.2.1 · FLOW3, ROLE3
test('the deputy head also finds everybody’s lists, new teachers and complaints', async ({ page }) => {
  test.slow() // a whole morning
  const { author, teacher, newTeacher, deputy, list, theirList, today, proposal, reported } = await createMorning()
  await signIn(page, deputy)
  await open(page, INBOX)
  await expect(section(page, 'reports')).toBeVisible()
  const everything = ['reviews', 'confirm', 'proposals', 'today', 'students', 'teachers', 'reports']
  expect(await sectionsOf(page)).toEqual(everything)
  await checkScreen(page)

  await expect(section(page, 'confirm').getByRole('heading')).toHaveText('Подтвердите участников · 2')
  await expect(section(page, 'confirm')).toContainText('Дольше всех ждёт: 3 дня')
  expect(await idsOf(section(page, 'confirm').getByTestId('inbox-row'))).toEqual(ids(theirList, list))
  await expect(inboxRow(page, theirList)).toContainText(
    `${shortDay(-3 - 3 / 24)} · 1 отмечен · грамоты ещё не выданы`, // the day on which it began
  )
  await expect(inboxRow(page, proposal)).toContainText(
    `${displayName(author)} · 9 класс · хочет куратора: ${teacher.firstName}`,
  )
  await expect(inboxRow(page, today)).toBeVisible()

  const hub = (key: string, view: string) =>
    expect(section(page, key).getByRole('link', { name: 'Все' })).toHaveAttribute(
      'href',
      `/teacher/school?view=${view}`,
    )
  await hub('students', 'students')
  await hub('teachers', 'teachers')
  await hub('reports', 'reports')
  await expect(page.getByTestId('inbox-stats').getByRole('link', { name: 'Все' })).toHaveAttribute(
    'href',
    '/teacher/school?view=stats',
  )
  await expect(section(page, 'teachers').getByRole('heading')).toHaveText('Новые учителя · 1')
  await expect(inboxRow(page, newTeacher)).toContainText(legalName(newTeacher))
  await expect(section(page, 'reports').getByRole('heading')).toHaveText('Жалобы · 1')
  await expect(inboxRow(page, reported)).toContainText(reported.title)
  await expect(inboxRow(page, reported)).toContainText('Работа · 1 жалоба')

  // The list of a colleague can be opened, and confirmed, from here
  await inboxRow(page, theirList).getByRole('link').click()
  await expect(page).toHaveURL(new RegExp(`/teacher/initiatives/${theirList.id}$`))
  await expect(page.getByTestId('attendance-confirm')).toHaveText('Подтвердить список (1)')
})

// P5-S1, S5 · FLOW3, F2.3, F4.1
test('the main button leads to the oldest work, then to the oldest list, and at the end to a new action', async ({
  page,
}) => {
  test.slow() // the inbox, a review, a list and the inbox again
  const { school, author, teacher } = await createClass()
  const second = await join(school)
  const [work, list] = await Promise.all([addSent(author, { waits: 1 }), addEnded(teacher, [author, second])])
  const primary = page.getByTestId('inbox-primary')
  await signIn(page, teacher)
  await open(page, INBOX)
  await expect(primary).toHaveText('Начать проверку')
  await primary.click()
  await expect(page.getByTestId('review-page')).toHaveAttribute('data-id', work.id)

  await accept(teacher, work)
  await open(page, INBOX)
  await expect(primary).toHaveText('Подтвердить участников')
  await expect(section(page, 'reviews')).toHaveCount(0)
  await primary.click()
  await expect(page).toHaveURL(new RegExp(`/teacher/initiatives/${list.id}$`))
  await page.getByTestId('attendance-confirm').click()
  await page.getByTestId('attendance-confirm-submit').click()
  await expect(page.getByTestId('attendance-confirmed-notice')).toHaveText('Список подтверждён · выдано грамот: 2')
  await noSheet(page)

  await page.goBack()
  await expect(page.getByTestId('inbox-empty')).toContainText('Всё сделано.')
  await expect(page.getByTestId('inbox-empty')).toContainText('Новые работы и заявки появятся здесь.')
  await expect(section(page, 'confirm')).toHaveCount(0)
  await expect(page.getByTestId('teacher-first-run')).toHaveCount(0) // they have organised something already
  await checkScreen(page)
  await expect(primary).toHaveText('Создать акцию')
  await primary.click()
  await expect(page).toHaveURL(/\/teacher\/initiatives\/new$/)

  // Confirmed once more, from another window: nobody gets a second certificate
  await confirmList(list)
  expect(await certificatesFor(list)).toBe(2)
  await open(page, `/teacher/initiatives/${list.id}`)
  await expect(page.getByTestId('attendance-confirmed-notice')).toHaveText('Грамоты выданы: 2')
})

// P5-S1, §6.2.1 · FLOW3
test('«Входящие» has a dot on every page of the cabinet as long as something waits', async ({ page }) => {
  const { school, teacher } = await createClass()
  const newcomer = await addNewcomer(school)
  await signIn(page, teacher)
  for (const path of ['/me', QUEUE, INBOX]) {
    await open(page, path)
    await expect(inboxTab(page), path).toHaveAccessibleName('Входящие, есть новое')
  }
  await inboxRow(page, newcomer).getByTestId('inbox-student-confirm').click()
  await expect(page.getByTestId('inbox-empty')).toBeVisible()
  await expect(inboxTab(page)).toHaveAccessibleName('Входящие')
  await open(page, QUEUE)
  await expect(inboxTab(page)).toHaveAccessibleName('Входящие')
})

// P5-S1 · N9, ROLE3
test('a teacher confirms a student from the inbox, and the student hears of it', async ({ page }) => {
  const { school, teacher } = await createClass()
  const [first, second] = await Promise.all([addNewcomer(school, { waits: 3 }), addNewcomer(school, { grade: 11 })])
  await signIn(page, teacher)
  await open(page, INBOX)
  const students = section(page, 'students')
  await expect(students.getByRole('heading')).toHaveText('Ученики ждут подтверждения · 2')
  await expect(students).toContainText('Дольше всех ждёт: 3 дня')
  expect(await idsOf(students.getByTestId('inbox-row'))).toEqual(ids(first, second))
  await expect(inboxRow(page, first)).toContainText('9 класс · ждёт 3 дня')

  const confirm = inboxRow(page, first).getByTestId('inbox-student-confirm')
  await expect(confirm).toHaveAccessibleName(`Подтвердить: ${legalName(first)}`)
  await confirm.click()
  await expect(toast(page, 'Ученик подтверждён.')).toBeVisible()
  await expect(inboxRow(page, first)).toHaveCount(0)
  await expect(students.getByRole('heading')).toHaveText('Ученики ждут подтверждения · 1')
  await expect(inboxRow(page, second)).toBeVisible()
  expect(await membershipOf(first)).toEqual({ confirmed: true, by: 'staff', declined: false })
  expect(await newsOf(first)).toEqual(['membership.verified'])
  expect(await membershipOf(second)).toEqual({ confirmed: false, by: null, declined: false })
})

// P5-S1, docs/02 §7.34 · N9
test('«Не наш ученик» asks before it does anything', async ({ page }) => {
  const { school, teacher } = await createClass()
  const stranger = await addNewcomer(school)
  await signIn(page, teacher)
  await open(page, INBOX)
  const decline = inboxRow(page, stranger).getByTestId('inbox-student-decline')
  await expect(decline).toHaveAccessibleName(`Не наш ученик: ${legalName(stranger)}`)
  await decline.click()
  const question = page.getByRole('dialog', { name: 'Не наш ученик?' })
  await expect(question).toContainText('Ученик увидит это и сможет ввести код школы.')
  await checkScreen(page)
  await question.getByTestId('confirm-sheet-cancel').click()
  await noSheet(page)
  await expect(inboxRow(page, stranger)).toBeVisible()
  expect(await membershipOf(stranger)).toEqual({ confirmed: false, by: null, declined: false })

  await decline.click()
  await question.getByTestId('confirm-sheet-confirm').click()
  await expect(toast(page, 'Готово.')).toBeVisible()
  await noSheet(page)
  await expect(page.getByTestId('inbox-empty')).toContainText('Всё сделано.')
  await expect(page.getByTestId('teacher-first-run')).toContainText('Создайте первую акцию')
  expect(await membershipOf(stranger)).toEqual({ confirmed: false, by: null, declined: true })
  expect(await newsOf(stranger)).toEqual([])
})

// P5-S1, docs/01 §7.9
test('an answer that a colleague has given to a student stays as it is', async ({ page }) => {
  const { school, teacher } = await createClass()
  const colleague = await join(school, { role: 'teacher' })
  const [ours, stranger] = await Promise.all([addNewcomer(school, { waits: 2 }), addNewcomer(school)])
  await signIn(page, teacher)
  await open(page, INBOX)
  await expect(inboxRow(page, stranger)).toBeVisible()
  const elsewhere = await clientFor(colleague)
  for (const [student, verified] of [
    [ours, true],
    [stranger, false],
  ] as const) {
    const { error } = await elsewhere.rpc('verify_student_membership', { p_user_id: student.id, p_verified: verified })
    expect(error).toBeNull()
  }

  await inboxRow(page, stranger).getByTestId('inbox-student-confirm').click()
  await expect(toast(page, 'Это уже решено. Список обновлён.')).toBeVisible()
  await expect(page.getByTestId('inbox-empty')).toBeVisible()
  expect(await membershipOf(stranger)).toEqual({ confirmed: false, by: null, declined: true })
  expect(await membershipOf(ours)).toEqual({ confirmed: true, by: 'staff', declined: false })
  expect(await newsOf(stranger)).toEqual([])
})

// P5-S1, docs/02 §7.17
test('«Все» shows a teacher every waiting student, and each of them can be answered there', async ({ page }) => {
  const { school, teacher } = await createClass()
  const students = await Promise.all([5, 4, 3, 2, 1].map((waits) => addNewcomer(school, { waits })))
  await signIn(page, teacher)
  await open(page, INBOX)
  const waiting = section(page, 'students')
  await expect(waiting.getByRole('heading')).toHaveText('Ученики ждут подтверждения · 5')
  expect(await idsOf(waiting.getByTestId('inbox-row'))).toEqual(ids(...students.slice(0, 3)))
  await waiting.getByRole('button', { name: 'Все' }).click()
  const sheet = page.getByTestId('inbox-students-sheet')
  await expect(sheet).toHaveAccessibleName('Ученики ждут подтверждения · 5')
  expect(await idsOf(sheet.getByTestId('inbox-row'))).toEqual(ids(...students))
  await checkScreen(page)

  const last = students[4]!
  await sheet.locator(`[data-id="${last.id}"]`).getByTestId('inbox-student-confirm').click()
  await expect(sheet.getByTestId('sheet-message')).toContainText('Ученик подтверждён.')
  await expect(sheet.getByTestId('inbox-row')).toHaveCount(4)
  await expect(sheet).toHaveAccessibleName('Ученики ждут подтверждения · 4')
  expect(await membershipOf(last)).toEqual({ confirmed: true, by: 'staff', declined: false })
  await sheet.getByRole('button', { name: 'Закрыть' }).click()
  await noSheet(page)
  await expect(waiting.getByRole('heading')).toHaveText('Ученики ждут подтверждения · 4')
})

// One work -------------------------------------------------------------------------------------------------------------

const reviewOf = ({ id }: { id: string }) => `${QUEUE}/${id}`
const onScreen = (page: Page, { id }: { id: string }) =>
  expect(page.getByTestId('review-page')).toHaveAttribute('data-id', id)
/** «Назад» in the bar */
const back = (page: Page) => page.getByTestId('app-header').getByRole('button', { name: 'Назад' }).click()
/**
 * The form with this decision chosen. From 1200 px it stands beside the work; on anything smaller a button opens it in a
 * sheet, and has chosen already.
 */
const decide = async (page: Page, decision: 'reviewed' | 'needs_revision') => {
  const choice = page.getByTestId(`review-decision-${decision}`)
  if (isWide(page)) await pick(choice)
  else await page.getByTestId(decision === 'reviewed' ? 'review-accept' : 'review-return').click()
  await expect(choice).toBeChecked()
  return page.getByTestId('review-panel')
}
const submit = (page: Page) => page.getByTestId('review-submit').click()
/** What the app says about a tap that has changed nothing: in the sheet while one is open, otherwise as a toast */
const said = (page: Page, text: string) =>
  page.getByTestId(isWide(page) ? 'toast' : 'sheet-message').filter({ hasText: text })

// P5-S3, S2, §9.3 item 1 · F3.4, FLOW3, F6.2
test('a work goes back with a ready phrase, and its author reads what to do', async ({ page, browser }) => {
  test.slow() // the teacher and the student
  const { author, teacher } = await createClass()
  const work = await addSent(author, { waits: 2 })
  await signIn(page, teacher)
  await open(page, reviewOf(work))
  await expect(page.getByTestId('review-status')).toHaveText('На проверке')
  await expect(page.getByTestId('review-round')).toHaveText('Раунд 1')
  await expect(page.getByTestId('review-author')).toContainText(`${legalName(author)}, 9 класс`)
  await expect(page.getByTestId('review-author')).toContainText(`Отправлено ${shortDay(-2)}`)

  const panel = await decide(page, 'needs_revision')
  await expect(panel.getByTestId('review-mark-1')).toHaveCount(0) // a mark is for an accepted work
  await expect(panel.getByTestId('review-defence-toggle')).toHaveCount(0)
  await expect(page.getByTestId('review-submit')).toHaveText('На доработку')
  await submit(page)
  await expect(panel).toContainText('Напишите комментарий для ученика.')
  expect(await decisionsOn(work)).toEqual([])
  await panel.getByTestId('review-chip-sources').click()
  await expect(panel.getByTestId('review-comment')).toHaveValue('Добавь источники')
  await expect(panel).not.toContainText('Напишите комментарий для ученика.')
  const words = 'Добавь источники\nПодпиши оси графиков.' // the phrase, and a line of one's own
  await type(panel.getByTestId('review-comment'), words)
  await checkScreen(page)
  await submit(page)
  await expect(toast(page, 'Сохранено')).toBeVisible()
  await noSheet(page)
  await expect(page.getByTestId('review-status')).toHaveText('Нужна доработка')
  await expect(page.getByTestId('review-page')).toContainText('Ученик дорабатывает работу.')
  await expect(page.getByTestId('review-past')).toContainText('Добавь источники')
  // Nothing to decide until the student sends it again
  for (const id of ['review-accept', 'review-return', 'review-panel']) await expect(seen(page, id), id).toHaveCount(0)
  const answer = { reviewer_id: teacher.id, decision: 'needs_revision', grade: null, comment: words }
  expect(await decisionsOn(work)).toEqual([{ ...answer, defended_at: null }])
  expect(await stateOf(work)).toMatchObject({ status: 'needs_revision', last_grade: null })
  expect(await newsOf(author)).toEqual(['work.needs_revision'])

  const theirs = await signInAs(browser, author, `/projects/${work.id}`)
  await expect(theirs.getByTestId('work-feedback')).toContainText('Отзыв учителя')
  await expect(theirs.getByTestId('work-feedback')).toContainText('Добавь источники')
  expect(await theirs.getByTestId('work-feedback').innerText()).toContain(words) // in two lines, as it was written
  await expect(theirs.getByTestId('work-page')).not.toContainText('Оценка')
  await theirs.close()
})

// P5-S3, S4, §9.3 item 1 · F3.4, F4.1
test('round 2 is accepted with a mark and a defence of today, which brings one certificate', async ({
  page,
  browser,
}) => {
  test.slow() // the teacher and the student
  const { author, teacher } = await createClass()
  const work = await addSent(author, { files: ['Отчёт.pdf'], description: TEXT })
  await sendBack(teacher, work, 'Добавь источники')
  await sendAgain(work, NEW_TEXT)
  await signIn(page, teacher)
  await open(page, reviewOf(work))
  await expect(page.getByTestId('review-round')).toHaveText('Раунд 2')
  await expect(page.getByTestId('review-about')).toHaveText(NEW_TEXT)
  await expect(page.getByTestId('review-past')).toContainText(`Прошлый отзыв · ${shortDay()}`)
  await expect(page.getByTestId('review-past')).toContainText('Добавь источники')

  const panel = await decide(page, 'reviewed')
  await submit(page)
  await expect(panel).toContainText('Поставьте оценку от 1 до 5.')
  await pick(panel.getByTestId('review-mark-4'))
  await expect(panel).not.toContainText('Поставьте оценку от 1 до 5.')
  const date = panel.getByTestId('review-defence-date')
  await expect(date).toHaveCount(0)
  await panel.getByTestId('review-defence-toggle').click()
  await expect(date).toHaveValue(day())
  await expect(panel).toContainText('Ученик получит грамоту автоматически.')
  await date.fill(day(1))
  await expect(panel).toContainText('Дата защиты не может быть в будущем.')
  await submit(page)
  await expect(panel).toContainText('Дата защиты не может быть в будущем.')
  expect(await stateOf(work)).toMatchObject({ status: 'submitted', last_grade: null })
  await checkScreen(page)
  await checkAxe(page)

  await date.fill(day())
  await expect(panel).not.toContainText('Дата защиты не может быть в будущем.')
  await submit(page)
  await expect(toast(page, 'Оценка сохранена')).toBeVisible()
  await noSheet(page)
  await expect(page.getByTestId('review-status')).toHaveText('Проверено')
  await expect(page.getByTestId('review-defended')).toHaveText(`Защищено · ${longDay()}`)
  await expect(page.getByTestId('review-reopen')).toBeVisible()
  await expect(page.getByTestId('review-record-defence')).toHaveCount(0) // there is one defence
  await expect(page.getByTestId('review-next')).toHaveCount(0) // nothing else waits
  await checkScreen(page)
  const defended = await stateOf(work)
  expect(defended).toMatchObject({ status: 'reviewed', last_grade: 4, revision_count: 1 })
  expect(Date.parse(defended.defended_at!)).toBe(Date.parse(`${day()}T12:00+05:00`))
  expect((await decisionsOn(work)).map(({ decision, grade }) => [decision, grade])).toEqual([
    ['needs_revision', null],
    ['reviewed', 4],
  ])
  expect(await defencesOf(work)).toEqual([{ of: author.id, kind: 'project_defense', status: 'issued', day: day() }])
  expect((await newsOf(author)).sort()).toEqual(['certificate.issued', 'work.needs_revision', 'work.reviewed'])

  const theirs = await signInAs(browser, author, `/projects/${work.id}`)
  await expect(theirs.getByTestId('work-feedback')).toContainText('Оценка 4')
  await open(theirs, '/me/certificates')
  await theirs.getByTestId('first-certificate').getByRole('button', { name: 'Открыть' }).click()
  await expect(theirs.getByTestId('certificate-card')).toContainText(work.title)
  await theirs.close()
})

// P5-S3, §6.2.3 · FLOW3
test('from one work to the next, until the queue is empty and the arrow leads back to it', async ({ page }) => {
  test.slow() // three works, one after another
  const { author, teacher } = await createClass()
  const works = await Promise.all([3, 2, 1].map((waits) => addSent(author, { waits })))
  await signIn(page, teacher)
  await open(page, QUEUE)
  await expect(page.getByTestId('review-queue-seg-waiting')).toHaveText('Ждут · 3')
  await seen(page, 'review-queue-row').first().getByRole('link').click()
  const next = page.getByTestId('review-next')
  for (const [i, work] of works.entries()) {
    await onScreen(page, work)
    await expect(next).toHaveCount(0) // first an answer
    const panel = await decide(page, 'reviewed')
    await pick(panel.getByTestId('review-mark-5'))
    await submit(page)
    await expect(page.getByTestId('review-status')).toHaveText('Проверено')
    await noSheet(page)
    if (i === works.length - 1) break
    await expect(next).toHaveText('Следующая работа')
    await next.click()
  }
  await expect(next).toHaveCount(0)
  await back(page)
  await expect(page).toHaveURL(new RegExp(`${QUEUE}$`))
  await expect(page.getByTestId('review-queue-empty')).toContainText('Всё проверено.')
  await expect(page.getByTestId('review-queue-empty')).toContainText('Новые работы появятся здесь.')
  await expect(inboxTab(page)).toHaveAccessibleName('Входящие') // the dot went with the last work
  await checkScreen(page)
  for (const work of works) expect(await stateOf(work)).toMatchObject({ status: 'reviewed', last_grade: 5 })
  expect(await newsOf(author)).toEqual(['work.reviewed', 'work.reviewed', 'work.reviewed'])
})

// P5-S4, S3, G1, G4 · F4.1, N8
test('a defence that comes later: the team keeps its mark, and everybody of the school gets a certificate', async ({
  page,
}) => {
  const { school, author, teacher } = await createClass()
  const [mate, newcomer, colleague] = await Promise.all([
    join(school, { grade: 11 }),
    addNewcomer(school, { grade: 8 }),
    join(school, { role: 'teacher' }),
  ])
  const work = await addSent(author, { waits: 3, mates: [mate, newcomer] })
  await accept(colleague, work, { mark: 4 })
  await signIn(page, teacher)
  await open(page, reviewOf(work))
  const team = page.getByTestId('review-author')
  await expect(team).toContainText(work.team!)
  await expect(team).toContainText(`${legalName(author)}, 9 класс`)
  await expect(team).toContainText(`${legalName(mate)}, 11 класс`)
  await expect(team).toContainText(`${legalName(newcomer)}, 8 класс`)
  await expect(page.getByTestId('review-past')).toHaveCount(1)
  await expect(page.getByTestId('review-past')).toContainText(`Проверено · Оценка 4 · ${colleague.firstName}`)

  await page.getByTestId('review-record-defence').click()
  const panel = page.getByRole('dialog', { name: 'Отметить защиту' })
  const date = panel.getByTestId('review-defence-date')
  await expect(date).toHaveValue(day())
  await expect(panel.getByTestId('review-mark-1')).toHaveCount(0) // the mark stands already
  await expect(panel.getByTestId('review-comment')).toHaveCount(0)
  await checkScreen(page)
  await date.fill('')
  await submit(page)
  await expect(panel).toContainText('Укажите дату защиты.')
  await date.fill(day(-4))
  await submit(page)
  await expect(panel).toContainText('Дата защиты не может быть раньше отправки работы.')
  expect(await defencesOf(work)).toEqual([])
  await date.fill(day(-1))
  await submit(page)
  await expect(toast(page, 'Защита отмечена')).toBeVisible()
  await noSheet(page)
  await expect(page.getByTestId('review-defended')).toHaveText(`Защищено · ${longDay(-1)}`)
  await expect(page.getByTestId('review-record-defence')).toHaveCount(0)
  await expect(page.getByTestId('review-past')).toHaveCount(1) // no new round
  await expect(page.getByTestId('review-past')).toContainText('Оценка 4')
  expect(await stateOf(work)).toMatchObject({ status: 'reviewed', last_grade: 4, revision_count: 0 })

  // The school has not confirmed the third one yet (N8)
  const certificates = await defencesOf(work)
  expect(certificates.map(({ of }) => of).sort()).toEqual([author.id, mate.id].sort())
  for (const one of certificates) expect(one).toMatchObject({ kind: 'project_defense', status: 'issued', day: day(-1) })
  expect(await newsOf(newcomer)).toEqual([])
})

// P5-S4, docs/01 §7.6 · F4.1
test('a defence that two teachers record at the same moment has one day and brings one certificate', async ({
  page,
  browser,
}) => {
  test.slow() // two teachers
  const { school, author, teacher } = await createClass()
  const colleague = await join(school, { role: 'teacher' })
  const work = await addSent(author, { waits: 3 })
  await accept(teacher, work)
  await signIn(page, teacher)
  await open(page, reviewOf(work))
  const desks = [
    { who: teacher, at: page, days: 0 },
    { who: colleague, at: await signInAs(browser, colleague, reviewOf(work)), days: -1 },
  ] as const
  for (const { at, days } of desks) {
    await at.getByTestId('review-record-defence').click()
    await at.getByTestId('review-defence-date').fill(day(days))
  }
  await Promise.all(desks.map(({ at }) => submit(at)))

  await expect.poll(async () => (await defencesOf(work)).length).toBe(1)
  const [defence] = await defencesOf(work)
  const [first, second] = defence!.day === day() ? desks : [desks[1], desks[0]]
  await expect(second.at.getByTestId('review-notice-decided')).toHaveText(
    `Работа уже проверена: ${first.who.firstName}.`,
  )
  for (const { at } of desks) {
    await noSheet(at)
    await expect(at.getByTestId('review-defended')).toHaveText(`Защищено · ${longDay(first.days)}`)
    await expect(at.getByTestId('review-record-defence')).toHaveCount(0)
  }
  await expect(first.at.getByTestId('review-notice-decided')).toHaveCount(0)
  expect(await defencesOf(work)).toEqual([defence])
  expect((await newsOf(author)).filter((kind) => kind === 'certificate.issued')).toHaveLength(1)
  await desks[1].at.close()
})

// P5-S4, S6 · F4.1
test('a defended work that comes back improved keeps its day and its one certificate', async ({ page }) => {
  const { author, teacher } = await createClass()
  const work = await addSent(author, { waits: 3, files: ['Отчёт.pdf'] })
  await accept(teacher, work, { mark: 3, defendedOn: day(-2) })
  const [defence] = await defencesOf(work)
  await sendBack(teacher, work, 'Убери личные данные из файлов')
  await sendAgain(work)
  await signIn(page, teacher)
  await open(page, reviewOf(work))
  await expect(page.getByTestId('review-round')).toHaveText('Раунд 2')
  await expect(page.getByTestId('review-defended')).toHaveText(`Защищено · ${longDay(-2)}`)

  // Even whoever overlooks that and records it once more, for today
  const panel = await decide(page, 'reviewed')
  await pick(panel.getByTestId('review-mark-5'))
  await panel.getByTestId('review-defence-toggle').click()
  await submit(page)
  await expect(page.getByTestId('review-status')).toHaveText('Проверено')
  await noSheet(page)
  await expect(page.getByTestId('review-defended')).toHaveText(`Защищено · ${longDay(-2)}`)
  await expect(page.getByTestId('review-record-defence')).toHaveCount(0)
  expect(await stateOf(work)).toMatchObject({ status: 'reviewed', last_grade: 5 })
  expect(defence).toMatchObject({ of: author.id, status: 'issued', day: day(-2) })
  expect(await defencesOf(work)).toEqual([defence])
  expect((await newsOf(author)).filter((kind) => kind === 'certificate.issued')).toHaveLength(1)
})

// P5-S6 · F3.4, N9
test('a work that is sent back once more leaves the showcase and the school, and its author reads why', async ({
  page,
  browser,
}) => {
  test.slow() // the teacher, a guest, a schoolmate and the author
  const { school, author, teacher } = await createClass()
  const reader = await join(school)
  const work = await addWork(author, teacher)
  const feed = `[data-testid="work-card"][data-id="${work.id}"]`
  const guest = await browser.newPage()
  expect((await source(guest, `/explore/works/${work.id}`)).status).toBe(200)
  const theirs = await signInAs(browser, reader, '/projects')
  await expect(theirs.locator(feed)).toBeVisible()

  await signIn(page, teacher)
  await open(page, reviewOf(work))
  await page.getByTestId('review-reopen').click()
  const panel = page.getByRole('dialog', { name: 'Вернуть на доработку' })
  await expect(panel).toContainText('Пока ученик исправляет работу, её не видно на витрине и в ленте школы.')
  await expect(panel.getByTestId('review-mark-1')).toHaveCount(0)
  await submit(page)
  await expect(panel).toContainText('Напишите комментарий для ученика.')
  await panel.getByTestId('review-chip-pii').click()
  await submit(page)
  await expect(toast(page, 'Сохранено')).toBeVisible()
  await noSheet(page)
  await expect(page.getByTestId('review-status')).toHaveText('Нужна доработка')
  await expect(page.getByTestId('review-reopen')).toHaveCount(0)
  expect(await stateOf(work)).toMatchObject({ status: 'needs_revision' })
  expect(await newsOf(author)).toEqual(['work.needs_revision'])

  expect((await source(guest, `/explore/works/${work.id}`)).status).toBe(404)
  await guest.close()
  await open(theirs, '/projects')
  await expect(theirs.getByTestId('projects-all-empty')).toBeVisible()
  expect((await source(theirs, `/projects/${work.id}`)).status).toBe(404)
  await theirs.close()
  const own = await signInAs(browser, author, `/projects/${work.id}`)
  await expect(own.getByTestId('work-feedback')).toContainText('Убери личные данные из файлов')
  await own.close()
})

// P5-S3, G7, docs/01 §7.6
test('two teachers decide at the same moment: one decision counts, and the other one keeps the words', async ({
  page,
  browser,
}) => {
  test.slow() // two teachers
  const { school, author, teacher } = await createClass()
  const colleague = await join(school, { role: 'teacher' })
  const work = await addSent(author)
  await signIn(page, teacher)
  await open(page, reviewOf(work))
  const desks = [
    { who: teacher, at: page, words: 'Опиши, как вы проверяли датчики.' },
    { who: colleague, at: await signInAs(browser, colleague, reviewOf(work)), words: 'Не хватает выводов.' },
  ] as const
  for (const { at, words } of desks)
    await type((await decide(at, 'needs_revision')).getByTestId('review-comment'), words)
  await Promise.all(desks.map(({ at }) => submit(at)))

  await expect.poll(async () => (await decisionsOn(work)).length).toBe(1)
  const [decision] = await decisionsOn(work)
  const [first, second] = decision!.reviewer_id === teacher.id ? desks : [desks[1], desks[0]]
  await expect(first.at.getByTestId('review-status')).toHaveText('Нужна доработка')
  await expect(first.at.getByTestId('review-past')).toContainText(first.words)
  const notice = second.at.getByTestId('review-notice-decided')
  await expect(notice).toContainText(`Работа уже проверена: ${first.who.firstName}.`)
  await expect(notice).toContainText('Ваш комментарий не отправлен:')
  await expect(second.at.getByTestId('review-not-sent')).toHaveText(second.words)
  await noSheet(second.at)
  await expect(second.at.getByTestId('review-past')).toContainText(first.words)
  for (const id of ['review-accept', 'review-return', 'review-panel'])
    await expect(seen(second.at, id), id).toHaveCount(0)
  await checkScreen(second.at)
  expect(await decisionsOn(work)).toMatchObject([{ reviewer_id: first.who.id, comment: first.words }])
  expect(await newsOf(author)).toEqual(['work.needs_revision'])
  await desks[1].at.close()
})

// P5-S3, G3
test('a work that its author takes back meanwhile is not decided, and the comment can still be copied', async ({
  page,
}) => {
  const { author, teacher } = await createClass()
  const work = await addSent(author)
  await signIn(page, teacher)
  await open(page, reviewOf(work))
  const panel = await decide(page, 'reviewed')
  await pick(panel.getByTestId('review-mark-3'))
  await type(panel.getByTestId('review-comment'), 'Хорошие графики.')
  await takeBack(work)
  await submit(page)
  const notice = page.getByTestId('review-notice-withdrawn')
  await expect(notice).toContainText('Работа отозвана автором')
  await expect(page.getByTestId('review-not-sent')).toHaveText('Хорошие графики.')
  await noSheet(page)
  for (const id of ['review-status', 'review-accept', 'review-panel']) await expect(seen(page, id), id).toHaveCount(0)
  await checkScreen(page)
  expect(await decisionsOn(work)).toEqual([])
  expect(await stateOf(work)).toMatchObject({ status: 'draft', last_grade: null })
  expect(await newsOf(author)).toEqual([])

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Работа недоступна' })).toBeVisible()
  await page.getByRole('link', { name: 'К очереди' }).click()
  await expect(page.getByTestId('review-queue-empty')).toBeVisible()
})

// P5-S3, G3
test('a version that comes while the teacher writes is read first, and then the same comment is sent', async ({
  page,
}) => {
  const { author, teacher } = await createClass()
  const work = await addSent(author, { files: ['Отчёт.pdf'], description: TEXT })
  await signIn(page, teacher)
  await open(page, reviewOf(work))
  await expect(page.getByTestId('review-about')).toHaveText(TEXT)
  const comment = (await decide(page, 'needs_revision')).getByTestId('review-comment')
  await type(comment, 'Проверь выводы ещё раз.')
  await takeBack(work)
  await sendAgain(work, NEW_TEXT)
  await submit(page)
  await expect(page.getByTestId('review-notice-changed')).toHaveText(
    'Ученик отправил новую версию. Прочитайте её и решите ещё раз.',
  )
  await noSheet(page)
  await expect(page.getByTestId('review-about')).toHaveText(NEW_TEXT)
  await expect(page.getByTestId('review-status')).toHaveText('На проверке')
  await checkScreen(page)
  expect(await decisionsOn(work)).toEqual([])

  await decide(page, 'needs_revision')
  await expect(comment).toHaveValue('Проверь выводы ещё раз.')
  await submit(page)
  await expect(toast(page, 'Сохранено')).toBeVisible()
  await expect(page.getByTestId('review-notice-changed')).toHaveCount(0)
  await expect(page.getByTestId('review-status')).toHaveText('Нужна доработка')
  expect(await decisionsOn(work)).toMatchObject([{ decision: 'needs_revision', comment: 'Проверь выводы ещё раз.' }])
})

// P5-S3 · N1, docs/02 §7.18
test('without a connection nothing is lost: the same tap sends the comment once the network is back', async ({
  page,
  context,
}) => {
  const { author, teacher } = await createClass()
  const work = await addSent(author)
  await signIn(page, teacher)
  await open(page, reviewOf(work))
  const comment = (await decide(page, 'needs_revision')).getByTestId('review-comment')
  await type(comment, 'Опиши, как вы проверяли датчики.')
  await context.setOffline(true)
  await submit(page)
  await expect(said(page, 'Нет сети — попробуйте, когда связь вернётся.')).toBeVisible()
  await expect(comment).toHaveValue('Опиши, как вы проверяли датчики.')
  expect(await decisionsOn(work)).toEqual([])
  await context.setOffline(false)
  await submit(page)
  await expect(page.getByTestId('review-status')).toHaveText('Нужна доработка')
  expect(await decisionsOn(work)).toMatchObject([{ comment: 'Опиши, как вы проверяли датчики.' }])
})

// P5-S3, docs/02 §7.18
test('whoever has signed out in another tab keeps the comment and reads why it was not saved', async ({ page }) => {
  const { author, teacher } = await createClass()
  const work = await addSent(author)
  await signIn(page, teacher)
  await open(page, reviewOf(work))
  const comment = (await decide(page, 'needs_revision')).getByTestId('review-comment')
  await type(comment, 'Опиши, как вы проверяли датчики.')
  await page.context().clearCookies()
  await submit(page)
  const why = said(page, 'Вы больше не в аккаунте, и решение не сохранено.')
  await expect(why).toContainText('Скопируйте комментарий и войдите снова.')
  await onScreen(page, work)
  await expect(comment).toHaveValue('Опиши, как вы проверяли датчики.')
  expect(await decisionsOn(work)).toEqual([])
})

// P5-S3, docs/02 §7.18
test('whoever leaves with an unsent comment is asked first, by whichever way they go', async ({ page }) => {
  test.slow() // «Назад» of the page and of the browser, the tab, another place of the app
  const { author, teacher } = await createClass()
  const work = await addSent(author)
  const words = 'Опиши, как вы проверяли датчики.'
  await signIn(page, teacher)
  await open(page, QUEUE)
  await seen(page, 'review-queue-row').getByRole('link').click()
  await onScreen(page, work)
  const comment = (await decide(page, 'needs_revision')).getByTestId('review-comment')
  await type(comment, words)
  const closeSheet = async () => {
    if (!isWide(page)) await page.getByTestId('review-panel').getByRole('button', { name: 'Отмена' }).click()
    await noSheet(page)
  }
  await closeSheet()

  const question = page.getByTestId('review-discard')
  const stay = async () => {
    await expect(question).toContainText('Закрыть без сохранения?')
    await expect(question).toContainText('Заполненное не сохранится.')
    await question.getByRole('button', { name: 'Продолжить' }).click()
    await noSheet(page)
    await onScreen(page, work)
  }
  await back(page)
  await stay()
  await page.goBack() // the button of the browser or of the phone
  await stay()
  const asked = page.waitForEvent('dialog') // whoever closes the tab is asked by the browser itself
  await page.close({ runBeforeUnload: true })
  const dialog = await asked
  expect(dialog.type()).toBe('beforeunload')
  await dialog.dismiss()
  await decide(page, 'needs_revision')
  await expect(comment).toHaveValue(words)
  await closeSheet()

  await page.setViewportSize({ width: 768, height: 1024 }) // here the places of the app stay beside the work
  await page.getByTestId('rail-inbox').click()
  await stay()
  await page.getByTestId('rail-inbox').click()
  await question.getByRole('button', { name: 'Закрыть' }).click()
  await expect(page).toHaveURL(new RegExp(`${INBOX}$`))
  await expect(page.getByTestId('teacher-inbox')).toBeVisible()
  expect(await decisionsOn(work)).toEqual([])
})

// P5-S3, S2, docs/02 §7.18: the entry that the guard has put into the history outlives the reload; the arrow skips it
test('after a reload with something typed one tap on the arrow leads to the queue', async ({ page }) => {
  const { author, teacher } = await createClass()
  const work = await addSent(author)
  await signIn(page, teacher)
  await open(page, `${QUEUE}?type=project`)
  await seen(page, 'review-queue-row').getByRole('link').click()
  await onScreen(page, work)
  await type((await decide(page, 'needs_revision')).getByTestId('review-comment'), 'Не хватает выводов.')
  await page.reload() // the browser asks, and the teacher lets the words go
  await hydrated(page)
  await onScreen(page, work)
  await back(page)
  await expect(page).toHaveURL(/\/teacher\/reviews\?type=project$/)
  await expect(seen(page, 'review-queue-row')).toHaveCount(1)
})

// P5-S3, docs/01 §7.6
test('from the fourth round on the screen advises to talk, and the older answers open on a tap', async ({ page }) => {
  const { author, teacher } = await createClass()
  const work = await addSent(author, { files: ['Отчёт.pdf'], description: TEXT })
  const answers = ['Опиши цель проекта.', 'Добавь таблицу измерений.', 'Сделай вывод.']
  for (const words of answers) {
    await sendBack(teacher, work, words)
    await sendAgain(work)
  }
  await signIn(page, teacher)
  await open(page, reviewOf(work))
  await expect(page.getByTestId('review-round')).toHaveText('Раунд 4')
  await expect(page.getByTestId('review-notice-discuss')).toHaveText('Можно обсудить лично.')
  const past = page.getByTestId('review-past')
  await expect(past).toHaveCount(3)
  await expect(past.first().getByText(answers[2]!)).toBeVisible() // what the new version answers
  await expect(page.getByText(answers[1]!)).toBeHidden()
  await past.nth(1).locator('summary').click()
  await expect(page.getByText(answers[1]!)).toBeVisible()
  await expect(page.getByText(answers[0]!)).toBeHidden()
  await checkScreen(page)
})

// P5-S3, §6.2.3 · F3.4, N4, docs/02 §6.8
test('files, a link and the words of a work are read without leaving it', async ({ page, context }) => {
  const { author, teacher } = await createClass()
  const address = 'https://example.test/teplitsa'
  const work = await addSent(author, {
    files: ['Отчёт.pdf', 'Схема.png'],
    links: [{ url: address }],
    description: `${TEXT}\n\n${NEW_TEXT}\n\n${TEXT}\n\n${NEW_TEXT}`,
  })
  // Nothing leaves this machine
  await context.route(`${address}**`, (route) =>
    route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<h1>Теплица</h1>' }),
  )
  await signIn(page, teacher)
  await open(page, reviewOf(work))
  const viewer = page.getByTestId('file-preview')
  const file = (name: string) => seen(page, 'review-file').filter({ hasText: name })
  if (isWide(page)) {
    await expect(viewer).toContainText('Отчёт.pdf') // the first one stands open already
    await pick(page.getByRole('radio', { name: 'Схема.png' }))
    await expect(viewer.getByRole('img')).toBeVisible()
    await expect(page.getByTestId('rail')).toBeVisible()
  } else {
    await expect(page.getByTestId('tabbar')).toBeHidden() // one thing at a time on a phone
    await file('Схема.png').getByRole('button').click()
    await expect(viewer.getByRole('img')).toBeVisible()
    await viewer.getByTestId('file-preview-close').click()
    await noSheet(page)
    await expect(page.getByText(TEXT)).toBeVisible()
    await page.getByTestId('review-about-more').click()
    await expect(page.getByTestId('review-about')).toContainText(NEW_TEXT)
    await expect(page.getByTestId('review-about-more')).toHaveText('Свернуть')
  }
  await checkScreen(page)
  await checkAxe(page)

  const link = page.getByTestId('review-link').getByRole('link')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer nofollow ugc') // a student wrote this address
  const opened = context.waitForEvent('page')
  await link.click()
  const tab = await opened
  await expect(tab.getByRole('heading', { name: 'Теплица' })).toBeVisible()
  await tab.close()
  await onScreen(page, work)
})

// P5-S3, R6 · N5, N9, §10
test('nobody but the author, the team and the teachers learns the mark', async ({ page, browser }) => {
  test.slow() // a schoolmate, a guest, the author and the team
  const { school, author, teacher } = await createClass()
  const [mate, reader] = await Promise.all([join(school), join(school)])
  const work = await addSent(author, { mates: [mate], visibility: 'public', files: ['Отчёт.pdf'] })
  const words = 'Опытов мало, вывод слабый.'
  await accept(teacher, work, { mark: 3, comment: words, defendedOn: day() })
  const secrets = ['Оценка 3', words, teacher.firstName]
  for (const own of [author, mate]) {
    const theirs = await signInAs(browser, own, `/projects/${work.id}`)
    await expect(theirs.getByTestId('work-feedback')).toContainText('Оценка 3')
    await expect(theirs.getByTestId('work-feedback')).toContainText(words)
    expect((await source(theirs, `/projects/${work.id}`)).has(secrets)).toEqual(secrets)
    await theirs.close()
  }

  await signIn(page, reader)
  const guest = await browser.newPage()
  for (const [visitor, path] of [
    [page, '/projects'],
    [page, `/projects/${work.id}`],
    [guest, `/explore?q=${encodeURIComponent(work.title)}`],
    [guest, `/explore/works/${work.id}`],
  ] as const) {
    const { status, has } = await source(visitor, path)
    expect(status, path).toBe(200)
    expect(has([work.title, ...secrets]), path).toEqual([work.title])
  }
  await guest.close()
  await open(page, `/projects/${work.id}`)
  await expect(page.getByTestId('work-page')).toContainText(work.title)
  await expect(page.getByTestId('work-feedback')).toHaveCount(0)

  // Nor without the pages: the same account, asking the database itself
  const direct = await clientFor(reader)
  const { data: read } = await direct.rpc('get_work', { p_work_id: work.id })
  expect(read).toMatchObject({ title: work.title, last_grade: null, reviews: null })
  expect((await direct.from('work_reviews').select('grade, comment').eq('work_id', work.id)).data).toEqual([])
  expect((await direct.from('works').select('last_grade').eq('id', work.id)).data).toEqual([])
  expect((await direct.from('certificates').select('grade').eq('work_id', work.id)).data).toEqual([])
})

// P5-S3 · N6, N9
test('a work of another school, a draft and an address without a work all look the same', async ({ page }) => {
  const [{ author, teacher }, elsewhere] = await Promise.all([createClass(), createClass()])
  const [foreign, draft, own] = await Promise.all([addSent(elsewhere.author), addSent(author), addSent(author)])
  await takeBack(draft)
  await signIn(page, teacher)
  for (const work of [foreign, draft, { id: randomUUID() }]) {
    await open(page, reviewOf(work))
    await expect(page.getByRole('heading', { name: 'Работа недоступна' })).toBeVisible()
    await expect(page.getByText('Возможно, её отозвали или ссылка устарела.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'К очереди' })).toHaveAttribute('href', QUEUE)
    await expect(inboxTab(page)).toBeVisible() // the places of the app are still there
  }
  await checkScreen(page)
  const told = async (work: SentWork) => (await source(page, reviewOf(work))).has([work.title, legalName(work.author)])
  expect(await told(foreign)).toEqual([])
  expect(await told(draft)).toEqual([])
  expect(await told(own)).toEqual([own.title, legalName(author)])

  await open(page, QUEUE)
  await expect(seen(page, 'review-queue-row')).toHaveCount(1)
  await expect(seen(page, 'review-queue-row')).toContainText(own.title)

  // Nor without the page: the same account, asking the database itself
  const direct = await clientFor(teacher)
  for (const { id } of [foreign, draft]) {
    const { error } = await direct.rpc('review_work', { p_work_id: id, p_decision: 'reviewed', p_grade: 5 })
    expect(error?.message, id).toBeTruthy()
  }
  expect(await decisionsOn(foreign)).toEqual([])
  expect(await decisionsOn(draft)).toEqual([])
})

// P5-S1, S3 · ROLE3, N6
test('a teacher whom the school has not confirmed yet sees neither the queue nor a work', async ({ page, browser }) => {
  const { school, author, teacher } = await createClass()
  const [newTeacher, work] = await Promise.all([join(school, { role: 'teacher', waits: true }), addSent(author)])
  const theirs = await signInAs(browser, teacher, QUEUE)
  const words = [work.title, author.lastName]
  await signIn(page, newTeacher)
  for (const path of [QUEUE, reviewOf(work)]) {
    await open(page, path)
    await expect(page.getByTestId('no-access')).toContainText('Доступ откроется после подтверждения школой.')
    expect((await source(page, path)).has(words), path).toEqual([])
    expect((await source(theirs, path)).has(words), path).toEqual(words) // where a colleague finds them
  }
  await theirs.close()
  await open(page, INBOX)
  await expect(page.getByTestId('teacher-pending')).toBeVisible()
  await expect(page.getByTestId('teacher-inbox')).toHaveCount(0)
})

// The queue ------------------------------------------------------------------------------------------------------------

const queueRows = (page: Page) => seen(page, 'review-queue-row')
/** Chooses a value: in the menu of a chip on a phone, among the chips beside the table on a computer */
const narrow = async (page: Page, key: string, value: string) => {
  if (isWide(page)) return pick(page.getByTestId(`review-queue-pick-${key}-${value}`))
  await page.getByTestId(`review-queue-filter-${key}`).click()
  await seen(page, `review-queue-filter-${key}-${value}`).click()
  await noSheet(page)
}

// P5-S2, §6.2.2 · F3.4
test('the filters of the queue stand in its address, and the way back from a work finds them again', async ({
  page,
}) => {
  test.slow() // many lists
  const { school, author, teacher } = await createClass()
  const older = await join(school, { grade: 10 })
  const ownWords = 'Роботы & ИИ' // a subject that is not in our list
  const works = await Promise.all([
    addSent(author, { waits: 3, type: 'project', subject: 'physics' }),
    addSent(older, { waits: 2, type: 'research', subject: 'biology', revision_count: 1 }),
    addSent(author, { waits: 1, type: 'research', subject: 'physics', revision_count: 3 }),
    addSent(older, { type: 'project', subject: ownWords }),
  ])
  const [first, second, third, fourth] = works as [SentWork, SentWork, SentWork, SentWork]
  const shows = async (query: Record<string, string>, ...expected: SentWork[]) => {
    await expect.poll(() => idsOf(queueRows(page))).toEqual(ids(...expected))
    await expect.poll(() => Object.fromEntries(new URL(page.url()).searchParams)).toEqual(query)
  }
  await signIn(page, teacher)
  await open(page, QUEUE)
  await shows({}, first, second, third, fourth)
  await checkScreen(page)
  await checkAxe(page)
  await expect(queueRows(page).first()).toContainText(`${legalName(author)} · 9 класс`)
  await expect(queueRows(page).first()).toContainText('Физика')
  await expect(queueRows(page).first()).toContainText('ждёт 3 дня')

  await narrow(page, 'type', 'research')
  await shows({ type: 'research' }, second, third)
  await narrow(page, 'subject', 'physics')
  await shows({ type: 'research', subject: 'physics' }, third)
  await queueRows(page).getByRole('link', { name: third.title }).click()
  await onScreen(page, third)
  await back(page)
  await shows({ type: 'research', subject: 'physics' }, third)
  await page.reload()
  await shows({ type: 'research', subject: 'physics' }, third)

  await narrow(page, 'grade', '10')
  const nothing = page.getByTestId('review-queue-nothing-found')
  await expect(nothing).toContainText('Ничего не нашли.')
  await expect(nothing).toContainText('Уберите часть фильтров.')
  await checkScreen(page)
  await page.getByRole('button', { name: 'Сбросить фильтры' }).click()
  await shows({}, first, second, third, fourth)
  await narrow(page, 'round', '3') // «3+»: this one has come for the fourth time
  await shows({ round: '3' }, third)
  await narrow(page, 'round', 'all')
  await shows({}, first, second, third, fourth)
  await narrow(page, 'subject', ownWords)
  await shows({ subject: ownWords }, fourth)
  await page.reload()
  await shows({ subject: ownWords }, fourth)
})

// P5-S2, §9.4 step 6 · F3.4
test('«Мои» has the works that were sent to me, «Готово» every decision of mine, the newest first', async ({
  page,
  browser,
}) => {
  test.slow() // decisions one after another, then three lists
  const { school, author, teacher } = await createClass()
  const colleague = await join(school, { role: 'teacher' })
  const [toMe, toColleague, accepted, twice] = await Promise.all([
    addSent(author, { waits: 1, asked: teacher }),
    addSent(author, { waits: 2, asked: colleague }),
    addSent(author, { waits: 3, asked: teacher }),
    addSent(author, { waits: 4, files: ['Отчёт.pdf'] }),
  ])
  await signIn(page, teacher)
  await open(page, `${QUEUE}?seg=done`)
  await expect(page.getByTestId('review-queue-empty')).toContainText('Решений пока нет.')
  await accept(teacher, accepted)
  await sendBack(teacher, twice, 'Добавь источники')
  await sendAgain(twice)
  await accept(teacher, twice)
  await accept(colleague, toColleague)

  await open(page, QUEUE)
  await expect(queueRows(page)).toHaveCount(1)
  await expect(queueRows(page)).toContainText(toMe.title)
  await page.getByTestId('review-queue-seg-mine').click()
  await expect(page).toHaveURL(/\?seg=mine$/)
  await expect(queueRows(page)).toContainText([toMe.title, accepted.title])
  await expect(queueRows(page)).toContainText(['На проверке', 'Проверено'])
  await expect(page.getByTestId('review-queue-seg-mine')).toHaveText('Мои · 2')

  await page.getByTestId('review-queue-seg-done').click()
  await expect(page).toHaveURL(/\?seg=done$/)
  await expect(queueRows(page)).toContainText([twice.title, twice.title, accepted.title])
  await expect(queueRows(page)).toContainText(['Проверено', 'Нужна доработка', 'Проверено'])
  await expect(queueRows(page).first()).toContainText(shortDay())
  await expect(page.getByTestId('review-queue-seg-done')).toHaveText('Готово · 3')
  await checkScreen(page)

  // Whom the student has asked is said to the others, and they may decide all the same
  await open(page, reviewOf(toMe))
  await expect(page.getByTestId('review-status')).toBeVisible()
  await expect(page.getByTestId('review-asked')).toHaveCount(0)
  const theirs = await signInAs(browser, colleague, reviewOf(toMe))
  await expect(theirs.getByTestId('review-asked')).toHaveText(
    `Проверяющий по выбору ученика: ${teacher.firstName}. Решить можете и вы.`,
  )
  await theirs.close()
})

// P5-S3, §6.2.3 · docs/02 §6.8
test('on a computer the queue, the work and the decision stand side by side, and J and K lead on', async ({ page }) => {
  test.slow() // one work after another
  const { author, teacher } = await createClass()
  const [first, second, third] = (await Promise.all([
    addSent(author, { waits: 3 }),
    addSent(author, { waits: 2, files: ['Отчёт.pdf'], revision_count: 1 }),
    addSent(author, { waits: 1 }),
  ])) as [SentWork, SentWork, SentWork]
  await page.setViewportSize({ width: 1440, height: 900 })
  await signIn(page, teacher)
  await open(page, QUEUE)
  await queueRows(page).nth(1).getByRole('link', { name: second.title }).click()
  await onScreen(page, second)
  const pane = page.getByTestId('review-queue-pane')
  const inPane = pane.getByTestId('review-queue-item')
  await expect(pane.getByRole('heading')).toHaveText('Очередь (3)')
  expect(await idsOf(inPane)).toEqual(ids(first, second, third))
  await expect(pane.locator('[aria-current="page"]')).toContainText(second.title)
  await expect(pane.locator('[aria-current="page"]')).toContainText('Раунд 2')
  await expect(page.getByTestId('file-preview')).toContainText('Отчёт.pdf')
  const sidesOf = async (testId: string) => {
    const { x, width } = (await page.getByTestId(testId).boundingBox())!
    return { left: x, right: x + width }
  }
  const materials = await sidesOf('review-materials')
  expect((await sidesOf('review-queue-pane')).right).toBeLessThanOrEqual(materials.left)
  expect(materials.right).toBeLessThanOrEqual((await sidesOf('review-panel')).left)
  await expect(page.getByTestId('review-submit')).toBeInViewport() // however tall the form is
  await checkScreen(page)
  await checkAxe(page)

  await expect(page.getByTestId('review-keys')).toHaveText('Клавиши J и K: следующая и предыдущая работа')
  await page.keyboard.press('j')
  await onScreen(page, third)
  await page.keyboard.press('k')
  await onScreen(page, second)
  // The same key with Russian letters
  await page.evaluate(() =>
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'л', code: 'KeyK', bubbles: true })),
  )
  await onScreen(page, first)

  // In the comment they are letters, and after it they ask, like every other way out
  const comment = page.getByTestId('review-comment')
  await comment.click()
  await page.keyboard.type('jk')
  await expect(comment).toHaveValue('jk')
  await page.getByRole('heading', { level: 1 }).click()
  await page.keyboard.press('j')
  const question = page.getByTestId('review-discard')
  await expect(question).toContainText('Закрыть без сохранения?')
  await question.getByRole('button', { name: 'Продолжить' }).click()
  await noSheet(page)
  await onScreen(page, first)
  await expect(comment).toHaveValue('jk')
  await comment.fill('')
  await inPane.filter({ hasText: third.title }).click()
  await onScreen(page, third)
  await expect(question).toHaveCount(0)
  await type(comment, 'Не хватает выводов.')
  await inPane.filter({ hasText: first.title }).click()
  await question.getByRole('button', { name: 'Закрыть' }).click()
  await onScreen(page, first)
  await expect(comment).toHaveValue('') // the words were about another work

  // However many works were read, the way back leads to the list
  await page.goBack()
  await expect(page).toHaveURL(new RegExp(`${QUEUE}$`))
  await expect(queueRows(page)).toHaveCount(3)
})

// P5-S3, §6.2.3 · U2, docs/02 §6.8
test('a smaller computer has the queue in a menu, a tablet one column and the same buttons as a phone', async ({
  page,
}) => {
  const { author, teacher } = await createClass()
  const [first, second] = (await Promise.all([
    addSent(author, { waits: 2, files: ['Отчёт.pdf'] }),
    addSent(author, { waits: 1, files: ['Схема.png'] }),
  ])) as [SentWork, SentWork]
  await page.setViewportSize({ width: 1280, height: 800 })
  await signIn(page, teacher)
  await open(page, reviewOf(first))
  await expect(page.getByTestId('review-queue-pane')).toBeHidden()
  await expect(page.getByTestId('review-panel')).toBeVisible()
  await expect(page.getByTestId('file-preview')).toContainText('Отчёт.pdf')
  await checkScreen(page)
  const menu = page.getByTestId('review-queue-menu')
  await expect(menu).toHaveText('Очередь (2)')
  await menu.click()
  const options = page.getByTestId('review-queue-option')
  await expect(options).toContainText([first.title, second.title])
  await expect(options.first()).toBeChecked()
  await options.nth(1).click()
  await onScreen(page, second)

  await page.setViewportSize({ width: 768, height: 1024 })
  await expect(page.getByTestId('rail')).toBeVisible()
  await expect(menu).toBeHidden()
  await expect(page.getByTestId('review-keys')).toBeHidden()
  await expect(page.getByTestId('review-panel')).toHaveCount(0)
  await checkScreen(page)
  await decide(page, 'reviewed')
  await checkScreen(page)
})

// The participants of an action -------------------------------------------------------------------------------------------

const boardOf = ({ id }: TestAction) => `/teacher/initiatives/${id}`
const listOf = ({ id }: TestAction, format = 'xlsx') => `/api/export/initiatives/${id}/participants?format=${format}`

/** «Скачать список (XLSX)» in the menu of the action, up to the file that the browser keeps */
const download = async (page: Page, action: TestAction, format: 'xlsx' | 'csv') => {
  await seen(page, 'initiative-menu').click()
  await seen(page, 'initiative-export-participants').click()
  const sheet = page.getByTestId('export-sheet')
  await expect(sheet).toContainText(`Участники: ${action.title}`)
  await pick(sheet.getByTestId(`export-format-${format}`))
  await checkScreen(page)
  const file = await kept(page, async () => {
    await sheet.getByTestId('export-download').click()
    await expect(toast(page, 'Файл скачан').last()).toBeVisible() // the one of the first file may still be there
  })
  await noSheet(page)
  return file
}

/** An action that is over: two were marked, one was not, one waited for a place, and one had left the list before. */
const createList = async () => {
  const { school, author: first, teacher } = await createClass()
  const [second, absent, waited, left] = await Promise.all([
    join(school, { grade: 11 }),
    join(school, { grade: 10 }),
    join(school),
    join(school),
  ])
  const action = await addEnded(teacher, [first, second])
  await addSignup(action, absent)
  await addSignup(action, waited, 'waitlisted')
  await addSignup(action, left, 'cancelled')
  return { school, teacher, action, first, second, absent, waited, left }
}

// P5-S16, §9.4 · F5.4, N6, N9
test('the list of an action is saved as a spreadsheet with names, marks and hours, and nobody’s contacts', async ({
  page,
}) => {
  test.slow() // two files
  const { teacher, action, left, ...people } = await createList()
  const { first, second, absent, waited } = people
  await signIn(page, teacher)
  await open(page, boardOf(action))
  const xlsx = await download(page, action, 'xlsx')
  expect(xlsx.name).toBe(`Участники-${day()}.xlsx`)
  const [sheet] = readXlsx(xlsx.bytes)
  const marked: unknown = expect.stringMatching(/^\d{1,2} \S+ \d{4} г\., \d\d:\d\d, вручную$/)
  const byName = [
    [legalName(first), 9, 'Ждёт подтверждения', marked, 3],
    [legalName(second), 11, 'Ждёт подтверждения', marked, 3],
    [legalName(absent), 10, 'В списке'],
  ].sort(([a], [b]) => String(a).localeCompare(String(b), 'ru'))
  const rows = sheet!.rows.map((cells) => cells.filter((cell) => cell !== null))
  expect(rows).toEqual([
    ['ФИО', 'Класс', 'Статус', 'Отметка', 'Часы'],
    ...byName,
    [legalName(waited), 9, 'Лист ожидания'], // whoever had no place comes last, and whoever has left is not there
  ])
  const inside = [...unzip(xlsx.bytes).values()].join('\n')
  expect(inside).toContain(legalName(second)) // the same text in which nothing else is found
  for (const { id, email, pseudonym } of [...Object.values(people).filter((one) => typeof one !== 'string'), left])
    for (const secret of [id, email, pseudonym]) expect(inside).not.toContain(secret)
  expect(inside).not.toMatch(/@|\+7/)

  const csv = await download(page, action, 'csv')
  expect(csv.name).toBe(`Участники-${day()}.csv`)
  const text = csv.bytes.toString('utf8')
  expect(text.startsWith('\ufeffФИО,Класс,Статус,Отметка,Часы\r\n')).toBe(true) // so Excel reads the Cyrillic
  expect(text).toContain(`${legalName(second)},11,Ждёт подтверждения,`)
  expect(text).not.toContain(left.lastName)
  expect(text).not.toMatch(/@|\+7/)
})

// P5-S16, §9.3 · N9, ROLE5
test('nobody else gets the file: a guest, a student, a coordinator, a colleague, another school', async ({
  page,
  browser,
}) => {
  test.slow() // six people, one after another
  const [{ school, teacher, action, first, second }, elsewhere] = await Promise.all([createList(), createClass()])
  const [colleague, deputy, next] = await Promise.all([
    join(school, { role: 'teacher' }),
    join(school, { role: 'school_admin' }),
    createAction({ school_id: school, teacher }),
  ])
  await addSignup(next, first)
  await makeCoordinator(next, second) // sees who comes, but only on the screen
  for (const [who, about, status] of [
    [null, action, 401],
    [first, action, 403],
    [second, next, 403],
    [colleague, action, 403],
    [elsewhere.teacher, action, 404],
    [teacher, action, 200],
    [deputy, action, 200],
  ] as const) {
    const visitor = who ? await signInAs(browser, who, '/me') : page
    const response = await visitor.request.get(listOf(about))
    expect(response.status(), who?.role ?? 'guest').toBe(status)
    expect(response.headers()['cache-control']).toBe('private, no-store')
    if (status !== 200) expect(await response.text()).not.toContain(first.lastName)
    if (who) await visitor.close()
  }

  // Nor does the page of the action offer it to a colleague
  await signIn(page, colleague)
  await open(page, boardOf(action))
  await expect(page.getByTestId('attendance-not-curator')).toBeVisible()
  await expect(page.getByTestId('initiative-menu')).toHaveCount(0)
})

// P5 §6.2.4, docs/02 §7.20
test('on a computer the participants are a table with their hours, on anything smaller a list', async ({ page }) => {
  const { teacher, action, first, second, absent } = await createList()
  await page.setViewportSize({ width: 1440, height: 900 })
  await signIn(page, teacher)
  await open(page, boardOf(action))
  const table = page.getByRole('table')
  await expect(table.getByRole('columnheader')).toHaveText(['Ученик', 'Класс', 'Отметка', 'Часы', 'Время', 'Действия'])
  const row = (one: Member) => page.getByTestId('attendance-row').filter({ hasText: one.lastName })
  await expect(row(first)).toContainText('9 класс')
  await expect(row(first)).toContainText('+3 ч')
  await expect(row(second)).toContainText('11 класс')
  await expect(row(absent)).toContainText('10 класс')
  const hours = /\d\sч/
  await expect(row(second)).toContainText(hours)
  await expect(row(absent)).not.toContainText(hours) // whoever was not marked gets none
  await checkScreen(page)
  await checkAxe(page)
  for (const [width, height] of [
    [768, 1024],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(table).toHaveCount(0)
    await expect(row(first)).toBeVisible()
    await checkScreen(page)
  }
})

// The other languages --------------------------------------------------------------------------------------------------

// N7, U2 · §9.4: «switch RU, KK, EN», at 390, 768 and 1440
for (const [language, inbox] of [
  ['kk', 'Кіріс'],
  ['en', 'Inbox'],
] as const)
  test(`the cabinet of a teacher fits in the other languages too: ${language}`, async ({ page }) => {
    test.slow() // four pages at three widths
    const { teacher, newcomer, oldest, list } = await createMorning()
    await signIn(page, teacher)
    await page.context().addCookies([{ name: 'NEXT_LOCALE', value: language, url: BASE_URL }])
    for (const [width, height] of [
      [390, 844],
      [768, 1024],
      [1440, 900],
    ] as const) {
      await page.setViewportSize({ width, height })
      await open(page, INBOX)
      await expect(page.locator('html')).toHaveAttribute('lang', language)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(inbox)
      await expect(inboxRow(page, newcomer)).toBeVisible()
      await checkScreen(page)
      await inboxRow(page, newcomer).getByTestId('inbox-student-decline').click()
      await expect(page.getByTestId('confirm-sheet-confirm')).toBeVisible()
      await checkScreen(page)

      await open(page, QUEUE)
      await expect(queueRows(page)).toHaveCount(4)
      await checkScreen(page)
      await open(page, boardOf(list))
      await expect(page.getByTestId('attendance-row')).toHaveCount(2)
      await checkScreen(page)

      // The form at its longest: without a mark, and with a defence that is still to come
      await open(page, reviewOf(oldest))
      const panel = await decide(page, 'reviewed')
      await panel.getByTestId('review-defence-toggle').click()
      const date = panel.getByTestId('review-defence-date')
      await date.fill(day(1))
      await submit(page)
      await expect(date).toHaveAttribute('aria-invalid', 'true')
      await expect(panel.locator('[data-invalid]')).not.toHaveCount(0)
      await checkScreen(page)
    }
    expect(await stateOf(oldest)).toMatchObject({ status: 'submitted' })
  })
