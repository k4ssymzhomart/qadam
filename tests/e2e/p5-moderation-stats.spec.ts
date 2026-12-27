import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { setTimeout as pause } from 'node:timers/promises'
import { addSignup, confirmList, createAction } from './fixtures/actions'
import {
  addAction,
  addActions,
  addHackathon,
  addHackathons,
  addHours,
  addTeam,
  addVisits,
  addWork,
  addWorks,
  complain,
  complaintsAbout,
  createPeople,
  createSchool,
  dropSchools,
  join,
  newsOf,
  standingOf,
  type Item,
  type Member,
} from './fixtures/moderation'
import { signIn, signInAs } from './fixtures/sign-in'
import { account, BINOM, clientFor, seeded, service } from './fixtures/users'
import { hydrated, overflows, pick, ROLES, smallTargets, squeezed } from './helpers'

// P5-S7, S8, S15, S18, §6.2.15, §6.2.15a · N9, F5.3, F1.3: a complaint from the student who writes it to the answer they
// get; the numbers of a school, of the platform and of the portal; one's own works as a table. Every test has a school of
// its own, which goes afterwards.
test.afterEach(dropSchools)

const QUEUE = '/teacher/school?view=reports'
const MINE = '/projects?chip=mine'
/** Both end with a full stop, as people write */
const WORDS = 'Эту работу я уже видел на другом сайте.'
const REASON = 'Текст скопирован, источники не указаны.'
const FREE = { public_hold: false, is_hidden: false, hidden_reason: null }
const HELD = { public_hold: true, is_hidden: false, hidden_reason: null }
const HIDDEN = { is_hidden: true, hidden_reason: 'moderation' }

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
const card = (page: Page, { id }: Pick<Item, 'id'>) => page.locator(`[data-testid="work-card"][data-id="${id}"]`)
const searchFor = ({ title }: Item) => `/explore?q=${encodeURIComponent(title)}`
/** The address of a work that this person may not see. Nothing is pressed there, so its words are enough to wait for. */
const noWork = async (page: Page, { id }: Item) => {
  await page.goto(`/projects/${id}`)
  await expect(page.getByRole('heading', { name: 'Работа недоступна' })).toBeVisible()
}
/** Everything the server sends for this address, the data for React included, and not only what is drawn */
const source = async (page: Page, path: string) => {
  const response = await page.request.get(path)
  const html = await response.text()
  return { status: response.status(), has: (words: readonly string[]) => words.filter((word) => html.includes(word)) }
}

// Complaints ---------------------------------------------------------------------------------------------------------

/** «Пожаловаться» in the menu of a page, up to the button that sends it */
const report = async (page: Page, menu: string, reason: string, words: string) => {
  await seen(page, menu).click()
  await seen(page, 'report-open').click()
  const sheet = page.getByTestId('report-sheet')
  await pick(sheet.getByTestId(`report-reason-${reason}`))
  await type(sheet.getByTestId('report-details'), words)
  await sheet.getByTestId('report-submit').click()
  return sheet
}
const row = (page: Page, { id }: Item) => page.locator(`[data-testid="school-report-row"][data-target="${id}"]`)
/** «Оставить», and the question after it */
const keep = async (page: Page, item: Item) => {
  await row(page, item).getByTestId('school-report-keep').click()
  await expect(page.getByTestId('school-report-keep-question')).toContainText('их авторы получат ответ')
  await page.getByTestId('school-report-confirm').click()
}
const emptyQueue = async (page: Page) => {
  await expect(page.getByTestId('school-reports-empty')).toContainText('Очередь пуста.')
  await expect(page.getByTestId('school-view-reports')).toHaveText('Жалобы') // without a number
}
const news = (page: Page, title: string) => page.getByTestId('notification-item').filter({ hasText: title })
/** The reviewed work of a student, and one complaint about it */
const createReported = async () => {
  const people = await createPeople()
  const work = await addWork(people.author, people.teacher)
  await complain(people.reader, work, 'plagiarism', WORDS)
  return { ...people, work }
}
const statusOf = async (item: Item) => (await complaintsAbout(item)).map(({ status }) => status)

// P5-S7 · P4-S20
test('a reported work leaves the showcase at once, and its school goes on reading it', async ({ page, browser }) => {
  test.slow() // a guest and a student
  const { school, author, reader, teacher, deputy } = await createPeople()
  const work = await addWork(author, teacher)
  const guest = await browser.newPage()
  await open(guest, `/explore/works/${work.id}`)
  await expect(guest.getByTestId('public-work')).toContainText(work.title)

  await signIn(page, reader)
  await open(page, `/projects/${work.id}`)
  await report(page, 'work-menu', 'plagiarism', WORDS)
  await expect(toast(page, 'Жалоба отправлена. Спасибо.')).toBeVisible()
  await noSheet(page)

  expect((await source(guest, `/explore/works/${work.id}`)).status).toBe(404)
  await open(guest, searchFor(work))
  await expect(guest.getByTestId('explore-nothing-found')).toBeVisible()
  await open(page, '/projects')
  await expect(card(page, work)).toBeVisible()

  expect(await standingOf(work)).toEqual(HELD)
  const filed = { reporter_id: reader.id, school_id: school, reason: 'plagiarism', details: WORDS, status: 'open' }
  expect(await complaintsAbout(work)).toEqual([{ ...filed, resolution_note: null, resolved_by: null }])
  expect(await newsOf(deputy)).toEqual(['report.new'])
  expect(await newsOf(author)).toEqual([]) // nothing is decided yet
  await guest.close()
})

// P5-S8 · US-MOD-02 · N-13, N-26
test('the deputy head hides a work: its author reads why, and who complained gets an answer', async ({
  page,
  browser,
}) => {
  test.slow() // three people, one after another
  const { author, reader, teacher, deputy, work } = await createReported()
  await complain(teacher, work, 'inappropriate') // later, and without words
  await signIn(page, deputy)
  await open(page, '/notifications')
  await news(page, 'Новая жалоба: Плагиат.').getByRole('link').click()

  const waiting = row(page, work)
  await expect(waiting.getByRole('heading')).toHaveText(work.title)
  await expect(waiting).toHaveAttribute('data-type', 'work')
  await expect(waiting).toContainText(/Плагиат · 1.*Неуместное содержимое · 1/)
  await expect(waiting).toContainText(`Из жалобы: ${WORDS}`)
  await expect(waiting).toContainText(/Последняя жалоба: \d/)
  await expect(waiting.getByTestId('school-report-hold')).toHaveText('Скрыта с витрины до решения')
  await expect(page.getByTestId('school-reports')).toContainText('Имена тех, кто пожаловался, здесь не показываются.')
  await checkScreen(page)
  await checkAxe(page)

  // Without a reason that the author can use, nothing happens
  await waiting.getByTestId('school-report-hide').click()
  const sheet = page.getByTestId('school-report-hide-sheet')
  const reason = sheet.getByTestId('school-report-hide-reason')
  for (const wrong of ['', '  ну ', 'а'.repeat(301)]) {
    await type(reason, wrong)
    await sheet.getByTestId('school-report-hide-next').click()
    await expect(reason).toHaveAttribute('aria-invalid', 'true')
    await expect(sheet).toContainText('От 3 до 300 символов.')
  }
  await checkScreen(page)
  await type(reason, REASON)
  await sheet.getByTestId('school-report-hide-next').click()
  const question = page.getByTestId('school-report-hide-question')
  await expect(question).toContainText('Автор узнает причину.')
  await checkScreen(page)
  // «Отмена» leads back to what is written
  await question.getByTestId('confirm-sheet-cancel').click()
  await expect(question).toHaveCount(0)
  await expect(reason).toHaveValue(REASON)
  expect(await standingOf(work)).toEqual(HELD)
  await sheet.getByTestId('school-report-hide-next').click()
  await page.getByTestId('school-report-confirm').click()
  await expect(toast(page, 'Работа скрыта')).toBeVisible()
  await noSheet(page)
  await emptyQueue(page)
  await checkScreen(page)

  expect(await standingOf(work)).toMatchObject(HIDDEN)
  // Whoever has complained can read their own report, and the reason is for the author alone: it may name somebody (N9)
  const closed = { status: 'resolved', resolution_note: null, resolved_by: deputy.id }
  expect(await complaintsAbout(work)).toMatchObject([closed, closed])
  expect(await newsOf(teacher)).toEqual(['report.resolved'])

  const theirs = await signInAs(browser, author, '/notifications')
  await expect(news(theirs, 'Работа скрыта')).toContainText(`Работу «${work.title}» скрыли: ${REASON}`)
  await expect(news(theirs, 'Работа скрыта')).not.toContainText('..')
  await news(theirs, 'Работа скрыта').getByRole('link').click()
  await expect(theirs).toHaveURL(new RegExp(`/projects/${work.id}$`))
  await expect(theirs.getByTestId('work-hidden')).toContainText(`Причина: ${REASON} Исправь работу`)
  await checkScreen(theirs)
  await theirs.close()

  const readers = await signInAs(browser, reader, '/notifications')
  await expect(news(readers, 'Жалоба рассмотрена')).toContainText('Мы посмотрели. Спасибо.')
  expect((await source(readers, '/notifications')).has([REASON])).toEqual([])
  await noWork(readers, work)
  await readers.close()
})

// P5-S8, US-REV-08 · G2: the author has fixed it, and the school shows it again
test('a hidden work is shown again, once the complaints about it are read', async ({ page, browser }) => {
  test.slow() // from the queue to the review screen and back, then what everybody else sees
  const { author, reader, teacher, deputy } = await createPeople()
  const work = await addWork(author, teacher)
  const { error } = await (
    await clientFor(deputy)
  ).rpc('moderate_work', { p_work_id: work.id, p_hidden: true, p_reason: REASON })
  expect(error).toBeNull()
  await complain(reader, work, 'spam') // sent from a page that was open already
  await signIn(page, deputy)
  await open(page, `/teacher/reviews/${work.id}`)
  await expect(page.getByTestId('review-hidden')).toContainText('Школа скрыла эту работу.')
  const again = async () => {
    await page.getByTestId('review-show-again').click()
    await expect(page.getByTestId('review-show-again-sheet')).toContainText('Показать работу снова?')
    await page.getByTestId('confirm-sheet-confirm').click()
  }
  await again()
  await expect(toast(page, 'Сначала разберите жалобы на эту работу.')).toBeVisible()
  await noSheet(page)
  await expect(page.getByTestId('review-hidden')).toBeVisible()
  await checkScreen(page)

  // The author has a reason already: this complaint can only be closed
  await open(page, QUEUE)
  await expect(row(page, work).getByTestId('school-report-hold')).toContainText('Школа скрыла эту работу.')
  await expect(row(page, work).getByTestId('school-report-hide')).toHaveCount(0)
  await keep(page, work)
  await expect(toast(page, 'Жалобы закрыты')).toBeVisible()
  await emptyQueue(page)
  expect(await standingOf(work)).toMatchObject(HIDDEN) // and the work stays hidden

  await open(page, `/teacher/reviews/${work.id}`)
  await again()
  await expect(toast(page, 'Работа снова видна')).toBeVisible()
  await noSheet(page)
  await expect(page.getByTestId('review-hidden')).toHaveCount(0)
  expect(await standingOf(work)).toEqual(FREE)

  const theirs = await signInAs(browser, author, `/projects/${work.id}`)
  await expect(theirs.getByTestId('work-page')).toContainText(work.title)
  await expect(theirs.getByTestId('work-hidden')).toHaveCount(0)
  await theirs.close()
  const guest = await browser.newPage()
  await open(guest, searchFor(work))
  await expect(card(guest, work)).toBeVisible()
  await guest.close()
})

// P5-S8, §9.4 (Айдос): the fastest way from the inbox to a decision
test('the deputy head finds a complaint in the inbox and keeps the work as it is', async ({ page, browser }) => {
  test.slow() // the inbox, the queue, then who has complained
  const { reader, deputy, work } = await createReported()
  await signIn(page, deputy)
  await open(page, '/teacher')
  const inbox = seen(page, 'inbox-section-reports')
  await expect(inbox).toContainText('Жалобы · 1')
  await expect(inbox).toContainText('Работа · 1 жалоба')
  await inbox.getByRole('link', { name: work.title }).click()
  await expect(page.getByTestId('school-view-reports')).toHaveText(/^Жалобы\s*1$/)

  await keep(page, work)
  await expect(toast(page, 'Жалобы закрыты')).toBeVisible()
  await noSheet(page)
  await emptyQueue(page)
  expect(await standingOf(work)).toEqual(FREE)
  expect(await complaintsAbout(work)).toMatchObject([{ status: 'dismissed', resolved_by: deputy.id }])
  expect((await source(page, `/explore/works/${work.id}`)).status).toBe(200)
  await open(page, '/teacher')
  await expect(page.getByTestId('teacher-inbox')).toBeVisible()
  await expect(page.getByTestId('inbox-section-reports')).toHaveCount(0)

  const readers = await signInAs(browser, reader, '/notifications')
  await expect(news(readers, 'Жалоба рассмотрена')).toContainText('Мы посмотрели. Спасибо.')
  await readers.close()
})

// P5-S7: three different people, §6.2.15
test('the third person who complains takes a work out of the school too, until it is kept', async ({
  page,
  browser,
}) => {
  test.slow() // the third person, the author and the deputy head
  const { school, author, reader, deputy, work } = await createReported()
  const [second, third] = await Promise.all([join(school), join(school)])
  await complain(second, work, 'bullying')
  await complain(second, work, 'spam') // the same person again: still two
  expect(await standingOf(work)).toEqual(HELD)

  await signIn(page, third)
  await open(page, '/projects')
  await card(page, work).getByRole('link', { name: work.title }).click()
  await expect(page.getByTestId('work-page')).toContainText(work.title)
  await report(page, 'work-menu', 'plagiarism', WORDS)
  await expect(toast(page, 'Жалоба отправлена. Спасибо.')).toBeVisible()
  expect(await standingOf(work)).toEqual({ public_hold: true, is_hidden: true, hidden_reason: 'reports' })
  await open(page, '/projects')
  await expect(page.getByTestId('projects-all-empty')).toBeVisible()
  await noWork(page, work)

  const theirs = await signInAs(browser, author, `/projects/${work.id}`)
  const notice = 'Работа временно скрыта: на неё пожаловались. Школа проверит и решит.'
  await expect(theirs.getByTestId('work-hidden')).toHaveText(notice)
  await checkScreen(theirs)

  const staff = await signInAs(browser, deputy, QUEUE)
  // What hurts somebody comes first
  await expect(row(staff, work)).toContainText(/Травля или угроза · 1.*Плагиат · 2.*Спам · 1/)
  await expect(row(staff, work).getByTestId('school-report-hold')).toHaveText('Скрыта и из ленты школы до решения')
  await keep(staff, work)
  await emptyQueue(staff)
  await staff.close()
  expect(await standingOf(work)).toEqual(FREE)
  expect(await newsOf(second)).toEqual(['report.resolved', 'report.resolved'])
  await theirs.reload()
  await expect(theirs.getByTestId('work-page')).toContainText(work.title)
  await expect(theirs.getByTestId('work-hidden')).toHaveCount(0)
  await theirs.close()
  await open(page, '/projects')
  await expect(card(page, work)).toBeVisible()
  expect(await newsOf(reader)).toEqual(['report.resolved'])
})

// P5-S7: the other way a work is hidden before anybody decides. Staff have no «Пожаловаться», so it comes by the API.
test('one complaint of a teacher about personal data hides the work from the school at once', async ({ page }) => {
  const { author, reader, teacher } = await createPeople()
  const work = await addWork(author, teacher)
  await complain(reader, work, 'personal_data') // of a student it is a complaint like any other
  expect(await standingOf(work)).toEqual(HELD)
  const { error } = await (
    await clientFor(teacher)
  )
    .from('reports')
    .insert({ target_type: 'work', target_id: work.id, reason: 'personal_data' })
  expect(error).toBeNull()
  expect(await standingOf(work)).toEqual({ public_hold: true, is_hidden: true, hidden_reason: 'reports' })
  await signIn(page, reader)
  await noWork(page, work)
})

// P4-S7: also from the second visit on, when the service worker asks the server for the page (only a production build has it)
test('whoever comes back to the address of a hidden work gets a real 404', async ({ page }) => {
  const { author, reader, teacher } = await createPeople()
  const work = await addWork(author, teacher, { is_hidden: true, hidden_reason: 'moderation' })
  await signIn(page, reader)
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  const answer = await page.goto(`/projects/${work.id}`)
  await expect(page.getByRole('heading', { name: 'Работа недоступна' })).toBeVisible()
  expect(answer!.status()).toBe(404)
})

// P5-S7, S8: an action, a team and a hackathon change nothing by themselves, and the school cannot hide them here
const KINDS = [
  { name: 'an action', tag: 'Акция', menu: 'initiative-menu', add: ({ teacher }: People) => addAction(teacher) },
  { name: 'a team', tag: 'Команда', menu: 'team-menu', add: ({ author }: People) => addTeam(author) },
  { name: 'a hackathon', tag: 'Хакатон', menu: 'hackathon-menu', add: ({ teacher }: People) => addHackathon(teacher) },
]
type People = { author: Member; teacher: Member }
const PAGES: Record<Item['type'], { forStudents: string; forStaff: string | null }> = {
  work: { forStudents: '/projects', forStaff: '/teacher/reviews' },
  initiative: { forStudents: '/volunteer', forStaff: '/teacher/initiatives' },
  team: { forStudents: '/teams', forStaff: null }, // the staff have no page of a team
  hackathon: { forStudents: '/hackathons', forStaff: '/hackathons' },
}
for (const { name, tag, menu, add } of KINDS)
  test(`${name} that a student reports stays where it is, and the deputy head opens it or closes the complaint`, async ({
    page,
    browser,
  }) => {
    test.slow() // two people
    const { author, reader, teacher, deputy } = await createPeople()
    const item = await add({ author, teacher })
    const { forStudents, forStaff } = PAGES[item.type]
    await signIn(page, reader)
    await open(page, `${forStudents}/${item.id}`)
    await report(page, menu, 'inappropriate', WORDS)
    await expect(toast(page, 'Жалоба отправлена. Спасибо.')).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: item.title }).filter({ visible: true }).first()).toBeVisible()

    const staff = await signInAs(browser, deputy, QUEUE)
    const waiting = row(staff, item)
    await expect(waiting.getByRole('heading')).toHaveText(item.title)
    await expect(waiting).toContainText(tag)
    await expect(waiting).toContainText('Неуместное содержимое · 1')
    await expect(waiting).toContainText(`Из жалобы: ${WORDS}`)
    await expect(waiting.getByTestId('school-report-hold')).toHaveCount(0)
    await expect(waiting.getByTestId('school-report-hide')).toHaveCount(0)
    await checkScreen(staff)
    if (forStaff) {
      await expect(waiting).toContainText('Сначала примите меры на странице материала, потом закройте жалобы.')
      await waiting.getByTestId('school-report-open').click()
      await expect(staff).toHaveURL(new RegExp(`${forStaff}/${item.id}$`))
      await expect(staff.getByRole('heading', { name: item.title }).filter({ visible: true }).first()).toBeVisible()
      await staff.goBack()
    } else {
      await expect(waiting.getByTestId('school-report-open')).toHaveCount(0)
    }
    await keep(staff, item)
    await expect(toast(staff, 'Жалобы закрыты')).toBeVisible()
    await emptyQueue(staff)
    await staff.close()
    expect(await complaintsAbout(item)).toMatchObject([
      { reporter_id: reader.id, reason: 'inappropriate', status: 'dismissed', resolved_by: deputy.id },
    ])
    expect(await newsOf(reader)).toEqual(['report.resolved'])
    expect(await newsOf(author)).toEqual([])
  })

// P5-S8
test('a complaint about something that is gone can still be closed', async ({ page }) => {
  const { author, reader, deputy } = await createPeople()
  const team = await addTeam(author)
  await complain(reader, team, 'spam')
  const { error } = await service.from('teams').delete().eq('id', team.id)
  expect(error).toBeNull()
  await signIn(page, deputy)
  await open(page, QUEUE)
  await expect(row(page, team).getByRole('heading')).toHaveText('Материал удалён')
  await expect(row(page, team).getByTestId('school-report-open')).toHaveCount(0)
  await keep(page, team)
  await emptyQueue(page)
  expect(await statusOf(team)).toEqual(['dismissed'])
  expect(await newsOf(reader)).toEqual(['report.resolved'])
})

// P5-S8: «Оставить» answers for what the deputy head has read, and for nothing else
test('a complaint that comes while the deputy head decides stays in the queue', async ({ page }) => {
  const { school, reader, deputy, work } = await createReported()
  const second = await join(school)
  await signIn(page, deputy)
  await open(page, QUEUE)
  await row(page, work).getByTestId('school-report-keep').click()
  await expect(page.getByTestId('school-report-keep-question')).toBeVisible()
  await complain(second, work, 'bullying', 'В тексте обидные слова о нашем классе.')
  await page.getByTestId('school-report-confirm').click()
  await expect(toast(page, 'Жалобы закрыты')).toBeVisible()
  await noSheet(page)

  await expect(row(page, work)).toContainText('Из жалобы: В тексте обидные слова о нашем классе.')
  await expect(row(page, work)).toContainText('Травля или угроза · 1')
  await expect(row(page, work)).not.toContainText('Плагиат')
  await expect(row(page, work).getByTestId('school-report-hold')).toHaveText('Скрыта с витрины до решения')
  expect(await statusOf(work)).toEqual(['dismissed', 'open'])
  expect(await standingOf(work)).toEqual(HELD)
  expect(await newsOf(reader)).toEqual(['report.resolved'])
  expect(await newsOf(second)).toEqual([])

  await keep(page, work)
  await emptyQueue(page)
  expect(await statusOf(work)).toEqual(['dismissed', 'dismissed'])
  expect(await standingOf(work)).toEqual(FREE)
})

// §6.2.5: the link «Школа» names no list. Neither somebody who signs up meanwhile nor the last decision leads to another one
test('the page of the school opens where something waits, and stays there after a decision', async ({ page }) => {
  const { school, author, reader, teacher, deputy, work } = await createReported()
  const next = await addWork(author, teacher)
  await complain(reader, next, 'spam')
  await signIn(page, deputy)
  await open(page, '/teacher/school')
  await expect(row(page, next)).toBeVisible()
  await join(school, { waits: true })
  await keep(page, work)
  await expect(toast(page, 'Жалобы закрыты')).toBeVisible()
  await expect(row(page, work)).toHaveCount(0)
  await expect(row(page, next)).toBeVisible()
  await noSheet(page)
  await keep(page, next)
  await emptyQueue(page)
})

// P5-S8, docs/01 §7.9
test('when another deputy head has decided already, nothing is decided twice', async ({ page }) => {
  const { school, author, deputy, work } = await createReported()
  const colleague = await join(school, { role: 'school_admin' })
  await signIn(page, deputy)
  await open(page, QUEUE)
  await row(page, work).getByTestId('school-report-hide').click()
  await type(page.getByTestId('school-report-hide-reason'), REASON)
  await page.getByTestId('school-report-hide-next').click()
  await expect(page.getByTestId('school-report-hide-question')).toBeVisible()
  const { error } = await (
    await clientFor(colleague)
  )
    .from('reports')
    .update({ status: 'dismissed' })
    .eq('target_id', work.id)
  expect(error).toBeNull()

  await page.getByTestId('school-report-confirm').click()
  await expect(toast(page, 'Это уже решено. Список обновлён.')).toBeVisible()
  await noSheet(page)
  await emptyQueue(page)
  expect(await standingOf(work)).toEqual(FREE)
  expect(await complaintsAbout(work)).toMatchObject([
    { status: 'dismissed', resolution_note: null, resolved_by: colleague.id },
  ])
  expect(await newsOf(author)).toEqual([])
})

// P5-S8, ROLE2, N6: nothing on the screen, nothing in the page and nothing in the database
test('a teacher who is not the deputy head reads no complaints and decides nothing', async ({ page }) => {
  const { teacher, work } = await createReported()
  await signIn(page, teacher)
  await open(page, '/teacher')
  await expect(page.getByTestId('teacher-inbox')).toBeVisible()
  await expect(page.getByTestId('inbox-section-reports')).toHaveCount(0)
  await expect(page.locator('a[href^="/teacher/school"]')).toHaveCount(0)
  for (const view of ['reports', 'stats']) {
    await open(page, `/teacher/school?view=${view}`)
    await expect(page.getByTestId('no-access')).toContainText('Эта страница только для завуча школы.')
    await checkScreen(page)
    expect((await source(page, `/teacher/school?view=${view}`)).has([work.title, WORDS, 'school-stats'])).toEqual([])
  }

  const client = await clientFor(teacher)
  expect((await client.from('reports').select('id')).data).toEqual([])
  const closed = await client.from('reports').update({ status: 'dismissed' }).eq('target_id', work.id).select('id')
  expect(closed.data).toEqual([])
  const hidden = await client.rpc('moderate_work', { p_work_id: work.id, p_hidden: true, p_reason: REASON })
  expect(hidden.error?.message).toBe('forbidden')
  expect(await statusOf(work)).toEqual(['open'])
  expect(await standingOf(work)).toEqual(HELD)
})

// P5-S7, N9, docs/01 §7.9
test('neither the deputy head nor the author can find out who has complained', async ({ page, browser }) => {
  test.slow() // two people
  const { school, author, reader, deputy, work } = await createReported()
  const others = await Promise.all([join(school), join(school)])
  for (const other of others) await complain(other, work, 'plagiarism')
  const people = [reader, ...others].flatMap(({ id, firstName, lastName, pseudonym }) => [
    id,
    firstName,
    lastName,
    pseudonym,
  ])
  await signIn(page, deputy)
  await open(page, QUEUE)
  await expect(row(page, work)).toContainText('Плагиат · 3')
  expect((await source(page, QUEUE)).has(people)).toEqual([])
  expect((await source(page, '/notifications')).has(people)).toEqual([])
  await row(page, work).getByTestId('school-report-open').click()
  await expect(page.getByTestId('review-hidden')).toContainText('На работу пожаловались.')
  expect((await source(page, `/teacher/reviews/${work.id}`)).has(people)).toEqual([])
  // Nor does the database say it, whoever asks with the deputy head's own session
  const client = await clientFor(deputy)
  expect((await client.from('reports').select('id').eq('target_id', work.id)).data).toHaveLength(3)
  expect((await client.from('reports').select('id, reporter_id')).error?.code).toBe('42501')
  expect((await client.from('reports').select('id').eq('reporter_id', reader.id)).error?.code).toBe('42501')

  const theirs = await signInAs(browser, author, `/projects/${work.id}`)
  await expect(theirs.getByTestId('work-hidden')).toBeVisible()
  // The author learns that there were complaints, and not what they say
  await expect(theirs.getByTestId('work-page')).not.toContainText('Плагиат')
  for (const path of [`/projects/${work.id}`, '/notifications'])
    expect((await source(theirs, path)).has([...people, WORDS]), path).toEqual([])
  expect((await (await clientFor(author)).from('reports').select('id')).data).toEqual([])
  await theirs.close()
})

// P5-S7, docs/03 §8.12
test('the eleventh complaint of a day waits for tomorrow, and its words stay in the sheet', async ({ page }) => {
  const { reader, teacher } = await createPeople()
  const [first, action] = await Promise.all([addAction(teacher), addAction(teacher)])
  const spam = { target_type: 'initiative', target_id: first.id, reason: 'spam' }
  const { error } = await (await clientFor(reader)).from('reports').insert(Array.from({ length: 10 }, () => spam))
  expect(error).toBeNull()
  await signIn(page, reader)
  await open(page, `/volunteer/${action.id}`)
  const sheet = await report(page, 'initiative-menu', 'other', WORDS)
  await expect(sheet.getByTestId('sheet-message')).toHaveText('Слишком много жалоб за сегодня. Попробуй завтра.')
  await expect(sheet.getByTestId('report-details')).toHaveValue(WORDS)
  await expect(sheet.getByTestId('report-reason-other')).toBeChecked()
  await checkScreen(page)
  expect(await complaintsAbout(action)).toEqual([])
  // Nobody has the button on something of their own, and the database asks as well
  const own = await (await clientFor(teacher)).from('reports').insert(spam)
  expect(own.error?.message).toBe('cannot_report_own')
})

// Numbers ------------------------------------------------------------------------------------------------------------

/** «1 240» and «6,5» as numbers */
const toNumber = (text: string) => Number(text.replace(/\s/g, '').replace(',', '.'))
/** The tiles of a place by their labels, as they are read */
const tilesOf = async (place: Locator): Promise<Record<string, number>> => {
  await expect(place).toBeVisible()
  const [labels, values] = [await place.locator('dt').allTextContents(), await place.locator('dd').allTextContents()]
  return Object.fromEntries(labels.map((label, i) => [label, toNumber(values[i]!)]))
}
type Counted = Record<string, number>
const byLabel = (counted: Counted, keys: Record<string, string>) =>
  Object.fromEntries(Object.entries(keys).map(([label, key]) => [label, counted[key]]))

const TOTALS = {
  Ученики: 'students',
  Учителя: 'teachers',
  Участники: 'participants',
  'Часы волонтёрства': 'volunteer_hours',
  Акции: 'initiatives',
  Проекты: 'projects',
  Ресерчи: 'research',
  Грамоты: 'certificates',
  Хакатоны: 'hackathons',
  'Активны сегодня': 'dau',
  'За 7 дней': 'wau',
  'За 30 дней': 'mau',
}
const QUEUES = {
  'Ждут проверки': 'pending_reviews',
  'Учителя ждут подтверждения': 'pending_teachers',
  'Ученики ждут подтверждения': 'unverified_students',
  'Предложения учеников': 'pending_proposals',
  'Открытые жалобы': 'open_reports',
}

// P5-S15, US-SRCH-02 · every number is another one, so none can stand under a wrong label
test('the deputy head reads the numbers of the school, and each queue leads to its list', async ({ page }) => {
  test.slow() // a whole school
  const school = await createSchool()
  const staff = { role: 'teacher' } as const
  const [deputy, teacher, colleague, newcomer, ...students] = await Promise.all([
    join(school, { role: 'school_admin' }),
    join(school, staff),
    join(school, staff),
    join(school, { ...staff, waits: true }),
    ...Array.from({ length: 5 }, () => join(school)),
  ])
  const [stranger, ...unknown] = await Promise.all(Array.from({ length: 3 }, () => join(school, { waits: true })))
  const [author, reader] = students as [Member, Member]

  // Four students, one of them only at the second action: 3 × 1.5 h + 4 × 0.5 h
  const over = { school_id: school, teacher, startsIn: -30 }
  const [long, short] = await Promise.all([
    createAction({ ...over, hours: 1.5 }),
    createAction({ ...over, hours: 0.5 }),
  ])
  await Promise.all([
    ...students.slice(0, 3).map((student) => addSignup(long, student, 'attended')),
    ...students.slice(0, 4).map((student) => addSignup(short, student, 'attended')),
    addSignup(short, students[4]!), // has not come
  ])
  await confirmList(long)
  await confirmList(short)
  await Promise.all([
    addActions(teacher, 9, { status: 'published' }),
    addActions(teacher, 2, { status: 'cancelled' }),
    addActions(author, 15, { status: 'pending_approval', proposed_by_student: true }),
    addWorks(author, 12, () => ({ status: 'reviewed' })),
    addWorks(author, 13, () => ({ status: 'reviewed', type: 'research' })),
    addWorks(author, 14, () => ({ status: 'submitted' })),
    addWorks(author, 1, () => ({ status: 'draft' })),
    addHackathons(teacher, 16),
    addHackathons(teacher, 1, { visibility: 'private' }),
    addVisits([deputy, teacher, colleague, newcomer, ...students.slice(0, 4)], 0),
    addVisits([unknown[0]!, author], 4),
    addVisits([unknown[1]!, author], 20),
    addVisits([students[4]!], 40),
  ])
  const action: Item = { type: 'initiative', id: short.id, title: short.title }
  await complain(reader, action, 'spam', undefined, 17)

  // «Не наш ученик»: somebody who has got an answer waits no longer
  const client = await clientFor(deputy)
  const declined = await client.rpc('verify_student_membership', { p_user_id: stranger!.id, p_verified: false })
  expect(declined.error).toBeNull()

  const { data, error } = await client.rpc('stats', { p_school_id: school })
  expect(error).toBeNull()
  const counted = data as Counted
  expect(counted).toEqual({
    pending_teachers: 1,
    unverified_students: 2,
    teachers: 3,
    participants: 4,
    students: 5,
    volunteer_hours: 6.5,
    certificates: 7,
    dau: 8,
    wau: 9,
    mau: 10,
    initiatives: 11,
    projects: 12,
    research: 13,
    pending_reviews: 14,
    pending_proposals: 15,
    hackathons: 16,
    open_reports: 17,
  })

  await signIn(page, deputy)
  await open(page, '/teacher')
  expect(await tilesOf(page.getByTestId('inbox-stats'))).toEqual({ Участники: 4, Работы: 25, 'Часы волонтёрства': 6.5 })
  await page.getByTestId('inbox-stats').getByRole('link', { name: 'Все' }).click()
  await expect(page).toHaveURL(/\/teacher\/school\?view=stats$/)
  const stats = page.getByTestId('school-stats')
  expect(await tilesOf(stats)).toEqual(byLabel(counted, { ...TOTALS, ...QUEUES }))
  await expect(page.getByTestId('school-hub')).not.toContainText('Скачать') // Stage 2
  await checkScreen(page)
  await checkAxe(page)

  const lists = {
    pending_reviews: '/teacher/reviews',
    pending_teachers: '/teacher/school?view=teachers',
    unverified_students: '/teacher/school?view=students',
    pending_proposals: '/teacher/initiatives?seg=pending',
    open_reports: QUEUE,
  }
  for (const [key, href] of Object.entries(lists))
    await expect(page.getByTestId(`stat-tile-${key}`)).toHaveAttribute('href', href)
  await expect(page.getByTestId('school-view-teachers')).toHaveText(/^Учителя\s*1$/)
  await expect(page.getByTestId('school-view-students')).toHaveText(/^Ученики\s*2$/)
  // Seventeen complaints about one action are one thing to decide
  await page.getByTestId('stat-tile-open_reports').click()
  await expect(page.getByTestId('school-reports')).toContainText('Жалобы · 1')
  await expect(row(page, action)).toContainText('Спам · 17')
})

/**
 * What the database says from before `during` until after it. Other specs write all the time, so a page that has counted in
 * between may show any of these.
 */
async function watch<T>(look: () => Promise<T>, during: () => Promise<unknown>): Promise<T[]> {
  const looks = [await look()]
  let over = false
  const looking = (async () => {
    while (!over) {
      looks.push(await look())
      await pause(50)
    }
  })()
  try {
    await during()
  } finally {
    over = true
    await looking
  }
  return [...looks, await look()]
}

// P5-S15, §9.4 (Администратор)
test('the admin reads the numbers of each school, and how many people have each role', async ({ page }) => {
  test.slow() // looks again when somebody has written just between two looks
  const admin = await seeded('admin@qadam.test')
  const LABELS = {
    Ученики: 'student',
    Учителя: 'teacher',
    Завучи: 'school_admin',
    Комиссия: 'committee',
    Администраторы: 'admin',
    Участники: 'participants',
    'Часы волонтёрства': 'volunteer_hours',
    Работы: 'works',
    Грамоты: 'certificates',
    ...QUEUES,
  }
  const look = async () => {
    const [{ data, error }, ...roles] = await Promise.all([
      admin.rpc('stats', { p_school_id: BINOM }),
      ...ROLES.map((role) => service.from('profiles').select('id', { count: 'exact', head: true }).eq('role', role)),
    ])
    if (error) throw error
    const school = data as Counted
    const people = Object.fromEntries(ROLES.map((role, i) => [role, roles[i]!.count!]))
    return byLabel({ ...school, ...people, works: school.projects! + school.research! }, LABELS)
  }
  await signIn(page, account('admin@qadam.test'))
  const school = page.locator(`[data-testid="admin-stats-school"][data-id="${BINOM}"]`)
  await expect(async () => {
    const looks = await watch(look, async () => {
      await open(page, '/admin')
      await expect(school).toBeVisible()
    })
    const queues = await school.getByTestId('admin-stats-queues').getByRole('listitem').allTextContents()
    const shown = {
      ...(await tilesOf(page.getByTestId('admin-users-by-role'))),
      ...(await tilesOf(school)),
      ...Object.fromEntries(queues.map((tag) => tag.split(' · ')).map(([label, n]) => [label, toNumber(n!)])),
    }
    expect(Object.keys(shown).toSorted()).toEqual(Object.keys(LABELS).toSorted())
    for (const [label, n] of Object.entries(shown))
      expect(
        looks.map((one) => one[label]),
        label,
      ).toContain(n)
  }).toPass({ timeout: 60_000 })
  await checkScreen(page)
  await checkAxe(page)
})

// P5-S18, US-SRCH-05, G3 · §9.4 (Гость)
test('the portal tells its numbers only on a computer and only once there are ten of each', async ({ page }) => {
  test.slow() // looks again when somebody has written just between two looks
  const plural = new Intl.PluralRules('ru')
  const words = (n: number, one: string, few: string, many: string) =>
    `${n} ${({ one, few } as Record<string, string>)[plural.select(n)] ?? many}`
  /** null: one of the three is still too small */
  const look = async () => {
    const { data, error } = await service.rpc('stats')
    if (error) throw error
    const n = data as Counted
    const [hours, works, actions] = [n.volunteer_hours!, n.projects! + n.research!, n.initiatives!]
    if (Math.min(hours, works, actions) < 10) return null
    const line = [
      words(Math.floor(hours), 'час', 'часа', 'часов'),
      words(works, 'работа', 'работы', 'работ'),
      words(actions, 'акция', 'акции', 'акций'),
    ]
    return line.join(' · ')
  }
  const strip = page.getByTestId('portal-counters')
  const comesTrue = (ready: boolean) =>
    expect(async () => {
      const looks = await watch(look, () => open(page, '/'))
      const shown = (await strip.count()) > 0 ? (await strip.innerText()).replace(/(\d)\s(?=\d)/g, '$1') : null
      expect(looks).toContain(shown)
      if (ready) expect(shown).not.toBeNull()
    }).toPass({ timeout: 40_000 })
  await page.setViewportSize({ width: 1440, height: 900 })
  await comesTrue(false) // the seed has less than ten actions: without other tests around, a guest reads no number

  const { author, teacher } = await createPeople()
  await Promise.all([
    addHours(author, 10),
    addWorks(author, 10, () => ({ status: 'reviewed' })),
    addActions(teacher, 10, { status: 'published' }),
  ])
  await comesTrue(true)
  await expect(strip).toBeVisible()
  await checkScreen(page)
  for (const [width, height] of [
    [1199, 800],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(page.getByTestId('portal-headline')).toBeVisible()
    await expect(strip).toBeHidden()
  }
})

// One's own works ----------------------------------------------------------------------------------------------------

const mine = (page: Page, { id }: Pick<Item, 'id'>) =>
  page.locator(`[data-testid="my-works-row"][data-id="${id}"]`).filter({ visible: true })

// §6.2.15a, docs/02 §7.9
test('one’s own works are a table on a computer and cards on anything smaller', async ({ page }) => {
  const { author, teacher } = await createPeople()
  const [draft, sent, reviewed] = await Promise.all([
    addWork(author, teacher, { status: 'draft', visibility: 'school' }),
    addWork(author, teacher, { status: 'submitted', visibility: 'school', type: 'research' }),
    addWork(author, teacher),
  ])
  await signIn(page, author)
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, MINE)
  const table = page.getByTestId('my-works-table')
  await expect(table.getByRole('columnheader')).toHaveText(['Название', 'Тип', 'Статус', 'Обновлено'])
  await expect(mine(page, draft).locator('th, td')).toHaveText([draft.title, 'Проект', 'Черновик', /\d/])
  await expect(mine(page, sent).locator('th, td')).toHaveText([sent.title, 'Ресерч', 'На проверке', /\d/])
  await expect(mine(page, reviewed).locator('th, td')).toHaveText([reviewed.title, 'Проект', 'Проверено', /\d/])
  await expect(seen(page, 'work-card')).toHaveCount(0)
  await checkScreen(page)
  await checkAxe(page)
  await mine(page, sent).getByRole('link', { name: sent.title }).click()
  await expect(page).toHaveURL(new RegExp(`/projects/${sent.id}$`))
  await expect(page.getByTestId('work-page')).toContainText(sent.title)
  await page.goBack()
  await expect(mine(page, sent)).toBeVisible()

  for (const [width, height] of [
    [1199, 800],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(table).toBeHidden()
    await expect(card(page, sent).getByTestId('work-card-status')).toHaveText('На проверке')
    await expect(seen(page, 'work-card')).toHaveCount(3)
    await checkScreen(page)
  }
})

test('«Показать ещё» adds rows to the table and leads the keyboard to the first new one', async ({ page }) => {
  const { author } = await createPeople()
  const changed = (i: number) => new Date(Date.now() - i * 60_000).toISOString()
  await addWorks(author, 26, (i) => ({ status: 'draft', title: `Черновик № ${i + 1}`, updated_at: changed(i) }))
  await signIn(page, author)
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, MINE)
  const rows = page.getByTestId('my-works-row').filter({ visible: true })
  await expect(rows).toHaveCount(24)
  await expect(rows.last().getByRole('link')).toHaveText('Черновик № 24')
  await page.getByTestId('projects-more').click()
  await expect(rows).toHaveCount(26)
  await expect(rows.nth(24).getByRole('link', { name: 'Черновик № 25' })).toBeFocused()
  await expect(rows.last()).toBeInViewport()
  await expect(page.getByTestId('projects-more')).toHaveCount(0)
  await expect(page.getByTestId('projects-page')).toContainText('Это всё.')
})
