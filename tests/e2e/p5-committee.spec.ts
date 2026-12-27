import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readXlsx, unzip } from '../unit/export/read-xlsx'
import { addSignup, confirmList, createAction, uniqueWord } from './fixtures/actions'
import {
  addCertificate,
  addContacts,
  addReviewed,
  closeSeat,
  createApplicant,
  createOfficer,
  dropCommittee,
  isOpen,
  kept,
  legalName,
  readPdf,
  schoolNameOf,
  setOpen,
  shareWork,
  shortName,
  star,
  starsOf,
  statisticsSince,
  takeBreak,
  trustStudents,
  useUpTheHour,
  viewsOf,
  type Officer,
} from './fixtures/committee'
import { addWorks, createSchool, join, type Member } from './fixtures/moderation'
import { signIn, signInAs } from './fixtures/sign-in'
import { storedWork } from './fixtures/works'
import { BASE_URL, hydrated, overflows, smallTargets, squeezed } from './helpers'

// P5-S9 to S13, S21, §6.2.6 to §6.2.9 · F1.3, ROLE4, FLOW4, F4.3, F5.4 · N6, N9, R6: a committee looks for students who
// have agreed to it, reads what their school has confirmed, keeps a list and takes files home; the student reads who has
// looked. Every test has an officer and a school of its own. A word that only its students have as a skill finds them and
// nobody else, so the numbers are those of the test.
test.afterEach(dropCommittee)

const SHORTLIST = '/committee/shortlist'
const pageOf = ({ id }: Pick<Member, 'id'>) => `/committee/students/${id}`
const bySkill = (word: string, more = '') => `/committee?skill=${encodeURIComponent(word)}${more}`
const PHONE = { width: 390, height: 844 }
const COMPUTER = { width: 1440, height: 900 }
/** «Аружан С.» of supabase/seed.sql, open to committees */
const ARU = '10000000-0000-4000-a000-000000000005'
const HIDDEN = 'Ученик скрыл профиль для комиссий.'
const GONE = 'Этот профиль недоступен. Возможно, ученик скрыл его для комиссий.'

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
const toast = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })
const noSheet = (page: Page) => expect(page.locator('dialog[open]')).toHaveCount(0)
/**
 * Where a link has led, with something that only the data can show, not the loading screen. An address that is typed
 * earlier cancels them, and in WebKit Next then loads the page of the link after all.
 */
const arrived = async (page: Page, path: string, content: Locator) => {
  await expect(page).toHaveURL(path)
  await expect(content.first()).toBeVisible()
}
/** What stands after «?» in the address */
const asked = (page: Page) => Object.fromEntries(new URL(page.url()).searchParams)

// The list -----------------------------------------------------------------------------------------------------------

/** One element per student: a card on a phone, a row of the table on a computer */
const LISTED = '[data-testid="student-card"], [data-testid="student-row"]'
const listed = (page: Page, { id }: Pick<Member, 'id'>) =>
  page.locator(`:is(${LISTED})[data-id="${id}"]`).filter({ visible: true })
const nameOf = (page: Page, student: Member) => listed(page, student).getByRole('link', { name: shortName(student) })
/** «В шортлисте: {name}» */
const starOf = (page: Page, student: Member) => listed(page, student).getByRole('button', { name: /^В шортлисте: / })
const names = (page: Page) => page.locator(LISTED).filter({ visible: true }).getByRole('link')
const expectList = (page: Page, students: readonly Member[]) =>
  expect(names(page)).toHaveText(students.map((student) => shortName(student)))
/** A committee begins with the list: the seeded student is always on it. */
const enter = async (page: Page, officer: Officer) => {
  await signIn(page, officer)
  await arrived(page, '/committee', names(page))
}
/** Another committee in their own browser, already with the shortlist */
const enterToo = async (browser: Browser, officer: Officer) => {
  const page = await browser.newPage()
  await enter(page, officer)
  await open(page, SHORTLIST)
  return page
}
const count = (page: Page) => page.getByTestId('committee-count')
const nobody = (page: Page) => page.getByTestId('committee-nothing-found')

/** Three students in the order of the list: the certificate comes first, then the hours. */
const createThree = async () => {
  const [officer, school, word] = [await createOfficer(), await createSchool(), uniqueWord()]
  const [defender, helper, coder] = await Promise.all([
    createApplicant(school, { skills: [word], interests: ['science'], grade: 11, hours: 3, bio: `О себе: ${word}` }),
    createApplicant(school, { skills: [word], interests: ['ecology'], grade: 9, hours: 12, bio: `О себе: ${word}` }),
    createApplicant(school, { skills: [word], interests: ['it'], grade: 10, hours: 2, bio: `О себе: ${word}` }),
  ])
  await addCertificate(defender, { kind: 'project_defense', grade: 4 })
  return { officer, school, word, defender, helper, coder }
}

// P5-S9 · N9 · §9.4 committee 1
test('the first visit says what a committee may see and that the student reads of every look, once', async ({
  page,
}) => {
  const { officer, word } = await createThree()
  await enter(page, officer)
  await open(page, bySkill(word))
  const notice = page.getByTestId('committee-intro')
  await expect(notice).toContainText(
    'Видны только ученики, которые открыли профиль для комиссий, и только проверенные школой данные.',
  )
  await expect(notice).toContainText('Каждый просмотр записывается: ученик видит название вуза.')
  await checkScreen(page)
  await checkAxe(page)
  await page.getByTestId('committee-intro-close').click()
  await expect(notice).toHaveCount(0)
  await page.reload()
  await hydrated(page)
  await expect(count(page)).toHaveText('3 ученика')
  await expect(notice).toHaveCount(0)
})

// P5-S9, S11 · docs/02 §5.7.5 · N6
test('a card says what the school has confirmed, and the shortlist says the same', async ({ page }) => {
  const [officer, school] = [await createOfficer(), await createSchool()]
  const skills = Array.from({ length: 4 }, uniqueWord) as [string, ...string[]]
  const [student, teacher] = await Promise.all([
    createApplicant(school, { grade: 9, hours: 12, skills, interests: ['ecology'] }),
    join(school, { role: 'teacher' }),
  ])
  await addReviewed(student, teacher)
  await addReviewed(student, teacher, { type: 'research' })
  await addReviewed(student, teacher, { type: 'research' })
  await addReviewed(student, teacher, { status: 'submitted' })
  await addReviewed(student, teacher, { visibility: 'private' })
  await addReviewed(student, teacher, { is_hidden: true, hidden_reason: 'moderation' })
  await addCertificate(student)
  await addCertificate(student, { status: 'revoked' })
  await page.setViewportSize(PHONE)
  await enter(page, officer)
  await open(page, bySkill(skills[0]))
  const card = listed(page, student)
  const counts = card.locator('dl > div') // the name of a count, then its number
  await expect(card).toContainText(`9 класс · ${await schoolNameOf(school)}`)
  await expect(card).toContainText('Проверено школой')
  await expect(card).toContainText(skills[0])
  await expect(card).toContainText('+2') // of five tags three have a place
  await expect(counts).toHaveText(['Проекты1', 'Ресерчи2', 'Часы12', 'Грамоты1'])
  await expect(page.locator('body')).not.toContainText(student.lastName)

  // A committee may read the names of active schools, and that of a test is none: the seeded student stands in for it
  await star(officer, [student, { id: ARU }])
  await open(page, SHORTLIST)
  await expect(listed(page, { id: ARU })).toContainText('9 класс · Школа BINOM')
  await expect(card).toContainText('9 класс')
  await expect(card).toContainText('Проверено школой')
  await expect(counts).toHaveText(['Часы12']) // the others would need the audited page
  await expect(page.locator('body')).not.toContainText(student.lastName)
  expect(await viewsOf(student, officer)).toBe(0)
})

// P5-S9 · US-COMM-01 · §9.4 committee 2
test('the sheet counts before it filters, and Back takes the choice off again', async ({ page }) => {
  const { officer, word, defender, helper, coder } = await createThree()
  await page.setViewportSize(PHONE)
  await enter(page, officer)
  await open(page, bySkill(word))
  await expectList(page, [defender, helper, coder])
  await expect(count(page)).toHaveText('3 ученика')

  const trigger = page.getByTestId('filter-trigger')
  await trigger.click()
  const sheet = page.getByTestId('committee-filter-sheet')
  const show = sheet.getByTestId('filter-apply')
  await expect(show).toHaveText('Показать 3')
  await sheet.getByTestId('filter-direction-ecology').check()
  await expect(show).toHaveText('Показать 1')
  await sheet.getByTestId('filter-direction-it').check()
  await expect(show).toHaveText('Показать 2')
  await checkScreen(page)
  await checkAxe(page)
  expect(asked(page)).toEqual({ skill: word }) // nothing has happened to the page yet
  await show.click()
  await expectList(page, [helper, coder])
  await noSheet(page)
  await expect(trigger).toBeFocused()
  await expect(trigger).toContainText('2') // the skill and the directions
  expect(new URL(page.url()).searchParams.getAll('dir')).toEqual(['ecology', 'it'])

  await page.goBack()
  await expectList(page, [defender, helper, coder])
  await page.goForward()
  await expectList(page, [helper, coder])
  await page.reload()
  await expectList(page, [helper, coder])
})

// P5-S9 · docs/02 §7.21
test('the sheet: a word that is only typed counts too, and classes are chosen as a range', async ({ page }) => {
  const { officer, word, coder } = await createThree()
  const topic = uniqueWord()
  await addReviewed(coder, await join(coder.school, { role: 'teacher' }), { type: 'research', tags: [topic] })
  await page.setViewportSize(PHONE)
  await enter(page, officer)
  await open(page, bySkill(word))
  await page.getByTestId('filter-trigger').click()
  const sheet = page.getByTestId('committee-filter-sheet')
  const show = sheet.getByTestId('filter-apply')

  await sheet.getByTestId('filter-achievement-project_defense').click()
  await expect(show).toHaveText('Показать 1')
  await sheet.getByTestId('filter-achievement-project_defense').click()
  await expect(show).toHaveText('Показать 3')
  await sheet.getByTestId('filter-hours-10').check()
  await expect(show).toHaveText('Показать 1')
  await sheet.getByTestId('filter-hours-25').check()
  await expect(show).toHaveText('Показать 0')
  await sheet.getByTestId('filter-hours-25').click() // the second tap takes it off
  await expect(show).toHaveText('Показать 3')
  await sheet.getByTestId('filter-grade-9').click()
  await expect(show).toHaveText('Показать 1')
  await sheet.getByTestId('filter-grade-11').click()
  await expect(sheet.getByTestId('filter-grade-10')).toHaveAttribute('aria-pressed', 'true')
  await expect(show).toHaveText('Показать 3')
  await sheet.getByTestId('filter-topic-input').fill(topic) // neither Enter nor the button
  await expect(show).toHaveText('Показать 1')
  await show.click()
  await expectList(page, [coder])
  expect(asked(page)).toEqual({ skill: word, topic, gmin: '9', gmax: '11' })

  // «Сбросить» leaves the page alone until «Показать»
  await page.getByTestId('filter-trigger').click()
  await sheet.getByTestId('filter-reset').click()
  await expect(sheet.getByTestId('filter-grade-10')).toHaveAttribute('aria-pressed', 'false')
  await expect(sheet.getByRole('button', { name: `Убрать фильтр «${topic}»` })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await noSheet(page)
  await expectList(page, [coder])
  await expect(page.getByRole('button', { name: `Убрать фильтр «${topic}»` })).toBeVisible()
})

// P5-S9 · U2: leaving the field adds the word, and the field is left when the sheet closes
test('Esc closes the sheet for good, also while a skill stands half typed', async ({ page }) => {
  const { officer, word } = await createThree()
  await page.setViewportSize(PHONE)
  await enter(page, officer)
  await open(page, bySkill(word))
  const trigger = page.getByTestId('filter-trigger')
  await trigger.click()
  await page.getByTestId('filter-skill-input').fill('питон')
  await expect(page.getByTestId('filter-apply')).toHaveText('Показать 3')
  await page.keyboard.press('Escape')
  await noSheet(page)
  await expect(trigger).toBeFocused()
  expect(asked(page)).toEqual({ skill: word })
  await trigger.click()
  await expect(page.getByRole('button', { name: 'Убрать фильтр «питон»' })).toHaveCount(0)
})

// P5-S9 · docs/02 §7.21
test('a quick chip filters at once, and the bar takes any filter off', async ({ page }) => {
  const { officer, word, defender, helper, coder } = await createThree()
  await page.setViewportSize(PHONE)
  await enter(page, officer)
  await open(page, bySkill(word))
  const quick = (name: 'ecology' | 'senior' | 'defended') => page.getByTestId(`filter-quick-${name}`)
  await quick('senior').click()
  await expect(quick('senior')).toHaveAttribute('aria-pressed', 'true')
  await expectList(page, [defender, coder])
  expect(asked(page)).toEqual({ skill: word, gmin: '10', gmax: '11' })
  await quick('defended').click()
  await expectList(page, [defender])
  await quick('senior').click()
  await quick('defended').click()
  await expectList(page, [defender, helper, coder])
  await quick('ecology').click()
  await expectList(page, [helper])
  await quick('ecology').click()
  await expectList(page, [defender, helper, coder])

  await open(page, bySkill(word, '&hours=10'))
  await expectList(page, [helper])
  await page.getByRole('button', { name: 'Убрать фильтр «от 10 ч»' }).click()
  await expectList(page, [defender, helper, coder])
  await expect(page.getByTestId('filter-trigger')).toBeFocused()
})

// P5-S9 · docs/02 §7.21: «Никого не нашли.»
test('nobody found: the page says so, and one tap brings everybody back', async ({ page }) => {
  const { officer, word } = await createThree()
  await enter(page, officer)
  await open(page, bySkill(word, '&hours=50'))
  await expect(nobody(page)).toContainText('Никого не нашли.')
  await expect(nobody(page)).toContainText('Измените фильтры.')
  await expect(names(page)).toHaveCount(0)
  await checkScreen(page)
  await nobody(page).getByTestId('committee-reset').click()
  await arrived(page, '/committee', names(page))
  await expect(nobody(page)).toHaveCount(0)
})

const searchField = (page: Page) => page.getByTestId('committee-search-input')
/** Types these words and waits for the answer to them */
const searchFor = async (page: Page, words: string) => {
  await searchField(page).fill(words)
  await expect.poll(() => asked(page).q).toBe(words)
  await expect(page.getByTestId('committee-results')).not.toHaveAttribute('aria-busy')
}

// P5-S9 · N6, N9
test('the search knows names, skills and works, and nothing that stays at school', async ({ page }) => {
  test.slow() // a dozen questions
  const [officer, school, skill] = [await createOfficer(), await createSchool(), uniqueWord()]
  const [student, teacher] = await Promise.all([
    createApplicant(school, { skills: [skill] }),
    join(school, { role: 'teacher' }),
  ])
  const titles = Array.from({ length: 4 }, () => uniqueWord()) as [string, string, string, string]
  await addReviewed(student, teacher, { title: `Датчик ${titles[0]}` })
  await addReviewed(student, teacher, { title: titles[1], is_hidden: true, hidden_reason: 'moderation' })
  await addReviewed(student, teacher, { title: titles[2], visibility: 'private' })
  await addReviewed(student, teacher, { title: titles[3], status: 'draft' })
  const contacts = await addContacts(student)
  await enter(page, officer)
  await open(page, '/committee')
  for (const words of [student.firstName, skill, titles[0]]) {
    await searchFor(page, words)
    await expectList(page, [student])
  }
  await nameOf(page, student).click()
  await opened(page, student)
  await page.goBack()
  await expectList(page, [student])
  await expect(searchField(page)).toHaveValue(titles[0])
  for (const words of [student.lastName, student.pseudonym, ...contacts, ...titles.slice(1)]) {
    await searchFor(page, words)
    await expect(nobody(page), words).toBeVisible()
  }
  await searchField(page).fill('я')
  await expect(page.getByText('Нужно хотя бы 2 символа.')).toBeVisible()
  await expect.poll(() => asked(page)).toEqual({})
})

// P5-S9 · F1.3
test('signs without a letter find nobody', async ({ page }) => {
  await enter(page, await createOfficer())
  await open(page, '/committee')
  for (const signs of ['((', "''", '%%']) {
    await searchFor(page, signs)
    await expect(nobody(page), signs).toBeVisible()
    await expect(names(page)).toHaveCount(0)
    await page.getByTestId('committee-reset').click()
    await arrived(page, '/committee', names(page))
  }
})

/** One hour less than the one before, so everybody has a place in the list */
const createMany = async (n: number) => {
  const [officer, school, word] = [await createOfficer(), await createSchool(), uniqueWord()]
  const students = await Promise.all(
    Array.from({ length: n }, (_, i) => createApplicant(school, { skills: [word], hours: n - i })),
  )
  return { officer, word, students }
}

// P5-S9 · §6.2.6
test('a long list goes on under its last card, and Back finds it as long as it was', async ({ page }) => {
  const { officer, word, students } = await createMany(21)
  await page.setViewportSize(PHONE)
  await enter(page, officer)
  await open(page, bySkill(word))
  await expectList(page, students.slice(0, 20))
  await expect(count(page)).toHaveText('20+ учеников')
  await page.getByTestId('committee-show-more').click()
  await expectList(page, students)
  await expect(count(page)).toHaveText('21 ученик')
  await expect(page.getByTestId('committee-show-more')).toHaveCount(0)
  const last = students.at(-1)!
  await expect(nameOf(page, last)).toBeFocused() // the keyboard goes on at the first new card
  await nameOf(page, last).click()
  await expect(page.getByTestId('portfolio-legal-name')).toHaveText(legalName(last))
  await page.goBack()
  await expectList(page, students)
  await expect(listed(page, last)).toBeInViewport()

  await setOpen(last, false)
  await page.reload()
  await expect(count(page)).toHaveText('20 учеников') // one page exactly
  await expect(page.getByTestId('committee-show-more')).toHaveCount(0)
})

// P5-S9 · F1.3
test('nobody is skipped when a student closes the profile before «Показать ещё»', async ({ page }) => {
  const { officer, word, students } = await createMany(22)
  await page.setViewportSize(PHONE)
  await enter(page, officer)
  await open(page, bySkill(word))
  await expectList(page, students.slice(0, 20))
  await setOpen(students[0]!, false) // number 21 moves up into the page that is already here
  await page.getByTestId('committee-show-more').click()
  await expectList(page, students)
  await expect(nameOf(page, students[20]!)).toBeFocused()
})

// P5-S9 · docs/02 §6.8
test('on a computer a long list has pages, and Back turns them back', async ({ page }) => {
  const { officer, word, students } = await createMany(21)
  await page.setViewportSize(COMPUTER)
  await enter(page, officer)
  await open(page, bySkill(word))
  const table = page.getByTestId('committee-table')
  await expectList(page, students.slice(0, 20))
  await expect(table.getByTestId('page-range')).toHaveText('1–20')
  await expect(table.getByTestId('page-prev')).toHaveAttribute('aria-disabled', 'true')
  await table.getByTestId('page-next').click()
  await expectList(page, students.slice(20))
  await expect(count(page)).toHaveText('21 ученик')
  await expect(table.getByTestId('page-next')).toHaveAttribute('aria-disabled', 'true')
  expect(asked(page)).toEqual({ skill: word, page: '2' })
  await page.goBack()
  await expectList(page, students.slice(0, 20))
  await open(page, bySkill(word, '&page=9')) // an old link, behind the last student
  await expectList(page, students.slice(0, 20))
})

// The table on a computer ----------------------------------------------------------------------------------------------

/** Each time that the browser asks for the page of this student, for whatever reason; a star or a file is a POST. */
const requestsFor = (page: Page, student: Member): string[] => {
  const urls: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'GET' && new URL(request.url()).pathname === pageOf(student)) urls.push(request.url())
  })
  return urls
}

// P5-S9, S10 · docs/02 §6.8 · N9
test('on a computer a row shows the student beside the table, and only «Открыть» is a look', async ({ page }) => {
  const { officer, word, defender, helper } = await createThree()
  await page.setViewportSize(COMPUTER)
  await enter(page, officer)
  const requests = requestsFor(page, helper)
  await open(page, bySkill(word))
  const row = listed(page, helper)
  const glance = page.getByTestId('committee-glance')
  await expect(page.getByRole('button', { name: /Экспорт|Скачать/ })).toHaveCount(0) // files come from the shortlist
  await row.hover()
  await nameOf(page, helper).hover()
  await row.getByRole('cell', { name: '12', exact: true }).click() // the hours, not the name
  await expect(glance).toHaveAttribute('data-id', helper.id)
  await expect(glance.getByRole('heading')).toHaveText(shortName(helper))
  await expect(glance).toContainText('Открытие портфолио записывается: ученик увидит название вуза.')
  await expect(row).toHaveAttribute('aria-selected', 'true')
  await checkScreen(page)
  await checkAxe(page)

  // By keyboard: Esc goes back to the row, the arrows lead to its neighbours, Enter shows one
  await page.keyboard.press('Escape')
  await expect(glance).toHaveCount(0)
  await expect(row).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(listed(page, defender)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(glance).toHaveAttribute('data-id', defender.id)
  await page.getByTestId('committee-glance-close').click()
  await expect(listed(page, defender)).toBeFocused()

  await row.press('Enter')
  await glance.getByTestId('committee-glance-open').hover()
  expect(await viewsOf(helper, officer)).toBe(0)
  expect(requests).toEqual([])
  await glance.getByTestId('committee-glance-open').click()
  await expect(page.getByTestId('portfolio-legal-name')).toHaveText(legalName(helper))
  expect(await viewsOf(helper, officer)).toBe(1)
  await page.goBack()
  await expect(glance).toHaveAttribute('data-id', helper.id) // the list is as it was
  expect(await viewsOf(helper, officer)).toBe(1)
  expect(requests).toHaveLength(1)
})

// P5-S9, S11 · docs/02 §6.8
test('beside the table a star is one star, and the device keeps the choice of cards', async ({ page }) => {
  const { officer, word, helper } = await createThree()
  await page.setViewportSize(COMPUTER)
  await enter(page, officer)
  await open(page, bySkill(word))
  await listed(page, helper).getByRole('cell', { name: '12', exact: true }).click()
  const glance = page.getByTestId('committee-glance')
  await glance.getByTestId('committee-glance-shortlist').click()
  await expect(toast(page, 'Ученик в шортлисте')).toBeVisible()
  await expect(glance.getByTestId('committee-glance-shortlist')).toHaveText('Убрать из шортлиста')
  await expect(starOf(page, helper)).toHaveAttribute('aria-pressed', 'true')
  await starOf(page, helper).click()
  await expect(glance.getByTestId('committee-glance-shortlist')).toHaveText('В шортлист')
  await expect.poll(() => starsOf(officer)).toEqual([])

  await page.getByTestId('committee-view-cards').check()
  await expect(page.getByTestId('student-card').filter({ visible: true })).toHaveCount(3)
  await expect(page.getByTestId('committee-table')).toHaveCount(0)
  await checkScreen(page)
  await page.reload()
  await hydrated(page)
  await expect(page.getByTestId('committee-view-cards')).toBeChecked()
  await expect(page.getByTestId('student-card').filter({ visible: true })).toHaveCount(3)
  await expect(page.getByTestId('student-row')).toHaveCount(0)
})

// P5-S9 · docs/02 §6.8
test('on a computer the filters stand beside the table and work at once', async ({ page }) => {
  const { officer, word, defender, helper, coder } = await createThree()
  await page.setViewportSize(COMPUTER)
  await enter(page, officer)
  await open(page, `/committee?q=${encodeURIComponent(word)}`) // it stands in what they say about themselves
  const column = page.getByTestId('committee-filter-column')
  await expectList(page, [defender, helper, coder])
  await column.getByTestId('filter-direction-ecology').click()
  await expectList(page, [helper])
  await column.getByTestId('filter-direction-ecology').click()
  await column.getByTestId('filter-skill-input').fill(word)
  await column.getByTestId('filter-skill-input').press('Enter')
  await expect(column.getByRole('button', { name: `Убрать фильтр «${word}»` })).toBeVisible()
  await column.getByTestId('filter-grade-10').click()
  await expectList(page, [coder])
  expect(asked(page)).toEqual({ q: word, skill: word, gmin: '10', gmax: '10' })
  await column.getByTestId('committee-column-reset').click()
  await expectList(page, [defender, helper, coder])
  expect(asked(page)).toEqual({ q: word }) // what is searched for stays

  // Between 1200 and 1440 px there is no room for three columns: the filters wait behind a button
  await page.setViewportSize({ width: 1200, height: 800 })
  await listed(page, helper).getByRole('cell', { name: '12', exact: true }).click()
  await expect(column).toBeHidden()
  await checkScreen(page)
  await page.getByTestId('filter-trigger-desktop').click()
  await page.getByTestId('committee-filter-sheet').getByTestId('filter-hours-10').check()
  await page.getByTestId('filter-apply').click()
  await expectList(page, [helper])
  expect(asked(page)).toEqual({ q: word, hours: '10' })
})

// The portfolio --------------------------------------------------------------------------------------------------------

const opened = (page: Page, student: Member) =>
  expect(page.getByTestId('portfolio-legal-name')).toHaveText(legalName(student))
/** The button of the bar: «В шортлист» or «Убрать из шортлиста» */
const starButton = (page: Page) => page.getByTestId('portfolio-shortlist')
/** The same star once more: a tap while the last answer is on its way does nothing, so that a double tap is one star. */
const tapAgain = async (button: Locator) => {
  await expect(button).not.toHaveAttribute('aria-busy')
  await button.click()
}

// P5-S9, S10, S11, S20 · N5, N9 · §9.4 student
test('a student opens the profile to committees and closes it again', async ({ page, browser }) => {
  test.slow() // two people
  const [officer, school, word] = [await createOfficer(), await createSchool(), uniqueWord()]
  await trustStudents(school)
  const student = await createApplicant(school, { skills: [word], open: false })
  const own = await signInAs(browser, student, '/me/settings')
  const toggle = own.getByTestId('settings-committee-toggle')
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await enter(page, officer)
  await open(page, bySkill(word))
  await expect(nobody(page)).toBeVisible()
  await open(page, pageOf(student))
  await expect(page.getByTestId('portfolio-hidden')).toContainText(HIDDEN)

  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await expect(own.getByTestId('settings-committee-toggle')).not.toHaveAttribute('aria-busy')
  expect(await isOpen(student)).toBe(true)
  await open(page, bySkill(word))
  await expectList(page, [student])
  await starOf(page, student).click()
  await expect.poll(async () => (await starsOf(officer)).length).toBe(1)
  await nameOf(page, student).click()
  await opened(page, student)

  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await expect.poll(() => isOpen(student)).toBe(false)
  expect(await starsOf(officer)).toEqual([])
  await page.reload()
  await expect(page.getByTestId('portfolio-hidden')).toContainText(HIDDEN)
  await expect(page.locator('body')).not.toContainText(student.lastName)
  await checkScreen(page)
  await page.getByTestId('portfolio-hidden').getByRole('link', { name: 'К поиску' }).click()
  await arrived(page, '/committee', names(page))
  await open(page, bySkill(word))
  await expect(nobody(page)).toBeVisible()
  await open(page, SHORTLIST)
  await expect(page.getByTestId('shortlist-empty')).toBeVisible()

  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await open(page, bySkill(word))
  await expectList(page, [student])
  await expect(starOf(page, student)).toHaveAttribute('aria-pressed', 'false') // the list has forgotten them
  expect(await viewsOf(student, officer)).toBe(1) // a page that shows nobody is no look
  await own.close()
})

// P5-S10, S12 · N9 · §9.3 item 2 · §9.4 committee 3, 8
test('every portfolio that is opened is one look, and nothing else is', async ({ page, browser }) => {
  test.slow() // a dozen ways
  const [officer, school, word] = [await createOfficer(), await createSchool(), uniqueWord()]
  const [student, teacher] = await Promise.all([
    createApplicant(school, { skills: [word] }),
    join(school, { role: 'teacher' }),
  ])
  await addReviewed(student, teacher, { files: ['Отчёт.pdf'] })
  await page.setViewportSize(PHONE)
  await enter(page, officer)
  const requests = requestsFor(page, student)
  let looks = 0
  /** After these steps the audit log holds so many rows more. */
  const adds = async (more: number, steps: () => Promise<unknown>) => {
    await steps()
    expect(await viewsOf(student, officer)).toBe((looks += more))
  }
  const card = nameOf(page, student)
  const back = async () => {
    await page.goBack()
    await expectList(page, [student])
  }

  await open(page, bySkill(word))
  await adds(0, async () => {
    await listed(page, student).scrollIntoViewIfNeeded()
    await card.hover()
    await card.focus()
    await starOf(page, student).click()
    await expect.poll(async () => (await starsOf(officer)).length).toBe(1)
  })
  expect(requests).toEqual([]) // links to a student are never fetched ahead

  await adds(1, async () => {
    await card.click()
    await opened(page, student)
  })
  await adds(0, async () => {
    await starButton(page).click()
    await expect(toast(page, 'Убрано из шортлиста')).toBeVisible()
    await tapAgain(starButton(page))
    await expect(toast(page, 'Ученик в шортлисте')).toBeVisible()
    await page.getByTestId('portfolio-file').click()
    await expect(page.getByTestId('file-preview')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('file-preview')).toBeHidden()
  })
  await adds(0, back)
  await adds(0, async () => {
    await page.goForward()
    await opened(page, student)
  })
  await adds(1, async () => {
    await page.reload()
    await opened(page, student)
  })
  await adds(0, back)
  await adds(1, async () => {
    await card.press('Enter')
    await opened(page, student)
  })
  await adds(0, back)
  await adds(1, async () => {
    await card.dblclick()
    await opened(page, student)
  })
  await adds(1, () => kept(page, () => page.getByTestId('portfolio-download-pdf').dblclick()))
  await adds(0, async () => {
    await page.getByRole('button', { name: 'Назад' }).click()
    await expectList(page, [student])
  })
  await adds(1, async () => {
    await open(page, pageOf(student))
    await opened(page, student)
  })
  await adds(0, async () => {
    await open(page, SHORTLIST)
    await listed(page, student).getByTestId('shortlist-note').click()
    await page.getByTestId('shortlist-note-input').fill('Позвонить в школу')
    await page.getByTestId('shortlist-note-save').click()
    await noSheet(page)
  })
  await adds(1, async () => {
    await card.click()
    await opened(page, student)
  })
  expect(looks).toBe(7)
  expect(requests).toHaveLength(6) // the seventh look was the PDF

  // And the student reads exactly these, with the institution and without the person
  const own = await signInAs(browser, student, '/me?sheet=profile-views')
  await expect(own.getByTestId('profile-views-row')).toHaveCount(looks)
  for (const row of await own.getByTestId('profile-views-row').all())
    await expect(row).toContainText(officer.institution)
  await expect(own.locator('body')).not.toContainText('Айгерим')
  await own.close()
})

// P5-S10, S11 · ROLE4, N9: with cookies in the answer to an action Next renders the page again, and this page notes that
test('a star and a file after a long break are no second look', async ({ page }) => {
  const [officer, school] = [await createOfficer(), await createSchool()]
  const [student, teacher] = await Promise.all([createApplicant(school), join(school, { role: 'teacher' })])
  await addReviewed(student, teacher, { files: ['Отчёт.pdf'] })
  await enter(page, officer)
  await open(page, pageOf(student))
  await opened(page, student)
  for (const [tap, happens] of [
    [starButton(page), toast(page, 'Ученик в шортлисте')],
    [page.getByTestId('portfolio-file'), page.getByTestId('file-preview').getByText('Отчёт.pdf')],
  ] as const) {
    const renewed = await takeBreak(page)
    const answer = page.waitForResponse((response) => 'next-action' in response.request().headers())
    await tap.click()
    await expect(happens).toBeVisible()
    await (await answer).finished() // a page that is rendered again comes after the answer
    expect(await renewed()).toBe(true)
    expect(await viewsOf(student, officer)).toBe(1)
  }
  expect(await onList(officer)).toEqual([student.id])
  await page.reload() // still signed in, and this is a look
  await opened(page, student)
  expect(await viewsOf(student, officer)).toBe(2)
})

const day = (iso: string, options: Intl.DateTimeFormatOptions = {}) =>
  new Intl.DateTimeFormat('ru', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Almaty',
    ...options,
  }).format(new Date(iso))

// P5-S10 · F1.3 · docs/02 §7.22 · §9.4 committee 3
test('the portfolio holds what the school has confirmed, and nothing else', async ({ page }) => {
  test.slow() // two actions with their lists, seven works
  const [officer, school] = [await createOfficer(), await createSchool()]
  const schoolName = await schoolNameOf(school)
  const [student, friend, teacher] = await Promise.all([
    createApplicant(school, { grade: 11, hours: 0, interests: ['ecology'], skills: ['python'], bio: 'Люблю воду.' }),
    createApplicant(school, { open: false }), // the author of the common work has not agreed to anything
    join(school, { role: 'teacher' }),
  ])
  const summary = 'Измеряли соли в реке Есиль и сравнили берега.'
  const titles = Array.from({ length: 6 }, () => `Работа ${uniqueWord()}`) as [string, ...string[]]
  await addReviewed(student, teacher, {
    type: 'research',
    title: titles[0],
    subject: 'chemistry',
    description: summary,
    last_grade: 4,
    defended_at: '2026-06-05T09:00:00Z',
    files: ['Отчёт.pdf', 'Река.png'],
    comment: 'Хорошо, но мало проб.',
    links: [{ url: 'https://github.com/qadam/noise', label: 'github.com', kind: 'repo' }],
  })
  const common = await addReviewed(friend, teacher, { title: titles[1], subject: 'biology', files: ['План.pdf'] })
  const video = { url: 'https://youtu.be/abc', label: 'youtu.be', kind: 'video' }
  const shown = await addReviewed(student, teacher, { visibility: 'public', links: [video] })
  await shareWork(common, friend, [student])
  await addReviewed(student, teacher, { title: titles[2], visibility: 'private' })
  await addReviewed(student, teacher, { title: titles[3], is_hidden: true, hidden_reason: 'moderation' })
  await addReviewed(student, teacher, { title: titles[4], status: 'submitted' })
  await addReviewed(student, teacher, { title: titles[5], status: 'draft' })
  const award = await addCertificate(student, { kind: 'project_defense', grade: 4, issued_at: '2026-06-06T09:00:00Z' })
  const revoked = await addCertificate(student, { status: 'revoked' })
  const actions = [
    await createAction({ school_id: school, teacher, startsIn: -100 * 24, hours: 2 }),
    await createAction({ school_id: school, teacher, startsIn: -30, hours: 3 }),
  ] as const
  for (const action of actions) {
    await addSignup(action, student, 'attended')
    await confirmList(action)
  }

  await enter(page, officer)
  await open(page, pageOf(student))
  await opened(page, student)
  await expect(page).toHaveTitle(/^Портфолио · /) // the history of the browser learns no name
  const hero = page.getByTestId('portfolio-hero')
  await expect(hero).toContainText('Все данные подтверждены школой')
  await expect(hero).toContainText(`11 класс · ${schoolName}`)
  await expect(page.getByText('Люблю воду.')).toBeVisible()

  const works = page.getByTestId('portfolio-work')
  await expect(works).toHaveCount(3)
  const work = works.filter({ hasText: titles[0] })
  await expect(work).toContainText('Химия')
  await expect(work).toContainText(`Защищено · ${day('2026-06-05')}`)
  await expect(work).toContainText(`Проверено: ${teacher.firstName} · ${schoolName} · ${day('2026-06-01')}`)
  await expect(work).toContainText(summary)
  await expect(work.getByTestId('portfolio-file')).toHaveCount(2)
  const shared = works.filter({ hasText: titles[1]! })
  await expect(shared).toContainText('Командная работа')
  await expect(shared.getByTestId('portfolio-file')).toHaveCount(0) // they are those of the friend
  for (const title of titles.slice(2)) await expect(page.locator('body')).not.toContainText(title)
  // Everybody reads the links of a public work; those of a work for the school stay there
  const link = works.filter({ hasText: shown.title }).getByTestId('portfolio-link').getByRole('link')
  await expect(link).toHaveAttribute('href', video.url)
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer nofollow ugc')
  await expect(work).toContainText('Ссылки из этой работы видит только школа.')
  await expect(page.locator('body')).not.toContainText('github.com')

  const certificates = page.getByTestId('portfolio-certificate')
  await expect(certificates).toHaveCount(3) // the award, and one for each action
  const proof = certificates.filter({ hasText: award.code })
  await expect(proof).toContainText(award.title)
  await expect(proof).toContainText(`Защита проекта · ${day('2026-06-06')}`)
  await expect(proof).toContainText('Действителен')
  await expect(page.locator('body')).not.toContainText(revoked.code)

  const since = day(actions[0].ends_at).replace(/^\d+ /, '')
  await expect(page.getByTestId('portfolio-hours')).toHaveText(`5 ч · 2 акции · с ${since}`)
  const rows = page.getByTestId('portfolio-hours-row')
  await expect(rows).toHaveCount(2)
  await expect(rows.filter({ hasText: actions[1].title })).toContainText(day(actions[1].ends_at))
  await expect(rows.filter({ hasText: actions[1].title })).toContainText('3 ч')
  await expect(page.getByText('Контакты не показываются. Связаться можно через школу.')).toBeVisible()

  // A file opens in the page, as for everybody
  await work.getByTestId('portfolio-file').filter({ hasText: 'Река.png' }).click()
  const picture = page.getByTestId('file-preview').getByRole('img')
  await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('file-preview')).toBeHidden()
  for (const size of [PHONE, COMPUTER]) {
    await page.setViewportSize(size)
    await page.evaluate(() => new Promise(requestAnimationFrame))
    await checkScreen(page)
    await checkAxe(page)
  }
})

// P5-S10, S12 · N9
test('a page that is still open gives nothing away once the student or the seat has gone', async ({ page }) => {
  const [officer, school] = [await createOfficer(), await createSchool()]
  const [student, teacher] = await Promise.all([createApplicant(school), join(school, { role: 'teacher' })])
  await addReviewed(student, teacher, { files: ['Отчёт.pdf'] })
  await enter(page, officer)
  await open(page, pageOf(student))
  await opened(page, student)
  const expectNothing = async (reason: string) => {
    const preview = page.getByTestId('file-preview')
    await page.getByTestId('portfolio-file').click()
    await expect(preview).toContainText('Не получилось открыть файл.')
    await page.keyboard.press('Escape')
    await expect(preview).toBeHidden()
    await page.getByTestId('portfolio-download-pdf').click()
    await expect(page.getByTestId('export-error')).toContainText(reason)
  }
  await setOpen(student, false)
  await expectNothing(GONE)
  await setOpen(student, true)
  await closeSeat(officer)
  await expectNothing('Это действие вам недоступно.')
  expect(await viewsOf(student, officer)).toBe(1)
})

/** A mark in words, or as data would carry it: the class of a student who is found here is 9 or more. */
const MARK = /Оценка \d|last_?grade|"(?:grade|mark)\\?":\s*"?[1-5]\b/i

// R6, N6, N9 · §9.3 item 3 · §9.4 committee 3, 5
test('no mark, comment or contact leaves the server, and the legal name only where it is audited', async ({
  page,
  browser,
}) => {
  test.slow() // four pages, each in two forms, and three files
  const started = new Date()
  const [officer, school, word] = [await createOfficer(), await createSchool(), uniqueWord()]
  const [student, teacher] = await Promise.all([
    createApplicant(school, { skills: [word] }),
    join(school, { role: 'teacher' }),
  ])
  const comment = `Замечание ${uniqueWord()}`
  const link = `https://github.com/qadam/${randomUUID()}`
  const links = [{ url: link, label: 'github.com', kind: 'repo' }]
  const work = await addReviewed(student, teacher, { last_grade: 4, comment, links, files: ['Отчёт.pdf'] })
  const hidden = await addReviewed(student, teacher, { is_hidden: true, hidden_reason: 'moderation' })
  const draft = await addReviewed(student, teacher, { status: 'draft' })
  await addCertificate(student, { kind: 'project_defense', grade: 4 })
  const revoked = await addCertificate(student, { status: 'revoked' })
  const stored = (await storedWork(work.id))!.work_files.map(({ storage_path }) => storage_path)
  const secrets = [
    ...(await addContacts(student)),
    ...[student.pseudonym, comment, link, hidden.title, draft.title, revoked.code],
    ...stored,
  ]
  await star(officer, [student])
  const leaksIn = (text: string, words: readonly string[]) => [
    ...words.filter((one) => text.includes(one)),
    ...(MARK.exec(text) ?? []),
  ]

  // The author does read both, so the words looked for are the right ones
  const own = await signInAs(browser, student, '/me')
  expect(leaksIn(await (await own.request.get(`/projects/${work.id}`)).text(), secrets)).toEqual(
    expect.arrayContaining([comment, link, 'Оценка 4']),
  )
  await own.close()

  await enter(page, officer)
  const pages = [
    { path: bySkill(word), shows: shortName(student), secrets: [...secrets, student.lastName] },
    { path: SHORTLIST, shows: shortName(student), secrets: [...secrets, student.lastName] },
    { path: pageOf(student), shows: legalName(student), secrets },
  ]
  for (const { path, shows, secrets } of pages) {
    // The page itself, then the data for React that a tap on a link brings
    for (const headers of [{}, { RSC: '1' }] as Record<string, string>[]) {
      const response = await page.request.get(path, { headers })
      const text = await response.text()
      expect(response.headers()['content-type']).toContain('RSC' in headers ? 'text/x-component' : 'text/html')
      expect(text).toContain(shows)
      if (!('RSC' in headers)) expect(text).toMatch(/<meta name="robots" content="noindex/)
      expect(leaksIn(text, secrets), path).toEqual([])
    }
  }

  // What the taps are answered
  const answers: Promise<string>[] = []
  page.on('response', (response) => {
    if (response.request().headers()['next-action']) answers.push(response.text())
  })
  await page.setViewportSize(PHONE)
  await open(page, bySkill(word))
  await starOf(page, student).click()
  await expect.poll(() => starsOf(officer)).toEqual([])
  await page.getByTestId('filter-trigger').click()
  await page.getByTestId('filter-direction-it').check()
  await expect(page.getByTestId('filter-apply')).toHaveText('Показать 0')
  expect(answers.length).toBeGreaterThanOrEqual(2)
  expect(leaksIn((await Promise.all(answers)).join('\n'), [...secrets, student.lastName])).toEqual([])

  // The files
  await star(officer, [student])
  const fileOf = async (path: string) => {
    const response = await page.request.get(path)
    expect(response.status(), path).toBe(200)
    expect(response.headers()).toMatchObject({
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex, nofollow',
    })
    return response.body()
  }
  const csv = (await fileOf('/api/export/shortlist?format=csv')).toString('utf8')
  const xlsx = [...unzip(await fileOf('/api/export/shortlist?format=xlsx')).values()].join('\n')
  for (const text of [csv, xlsx]) {
    expect(text).toContain(legalName(student))
    expect(leaksIn(text, secrets)).toEqual([])
  }
  const pdf = await readPdf(await fileOf(`/api/export/students/${student.id}?format=pdf`))
  expect(pdf.pagesWith(legalName(student))).toEqual([1])
  expect(pdf.pagesWith(work.title)).toEqual([1])
  for (const words of [...secrets, 'Оценка']) expect(pdf.pagesWith(words), words).toEqual([])
  expect(leaksIn(pdf.about, [...secrets, student.lastName])).toEqual([])

  // The statistics say what was done, not with whom
  await open(page, bySkill(word))
  await nameOf(page, student).click()
  await opened(page, student)
  await expect
    .poll(async () => (await statisticsSince(started)).map(({ event }) => event))
    .toEqual(expect.arrayContaining(['search_performed', 'portfolio_viewed', 'export_created']))
  const statistics = JSON.stringify(await statisticsSince(started))
  expect(leaksIn(statistics, [...secrets, word, student.id, student.firstName, student.lastName])).toEqual([])
})

// The shortlist --------------------------------------------------------------------------------------------------------

const onList = async (officer: Officer) => (await starsOf(officer)).map(({ student_id }) => student_id)

// P5-S11 · FLOW4 · §9.4 committee 4
test('a star is the same in the list, on the page of the student and in the shortlist', async ({ page }) => {
  const { officer, word, defender, helper } = await createThree()
  await enter(page, officer)
  await open(page, bySkill(word))
  await starOf(page, helper).click()
  await expect(starOf(page, helper)).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => onList(officer)).toEqual([helper.id])
  await nameOf(page, helper).click()
  await expect(starButton(page)).toHaveText('Убрать из шортлиста')
  await starButton(page).click()
  await expect(toast(page, 'Убрано из шортлиста')).toBeVisible()
  await expect(starButton(page)).toHaveText('В шортлист')
  expect(await onList(officer)).toEqual([])
  await page.goBack()
  await expect(starOf(page, helper)).toHaveAttribute('aria-pressed', 'false')
  await starOf(page, helper).click()
  await expect.poll(() => onList(officer)).toEqual([helper.id])
  await page.reload()
  await expect(starOf(page, helper)).toHaveAttribute('aria-pressed', 'true')
  await expect(starOf(page, defender)).toHaveAttribute('aria-pressed', 'false')
  await open(page, SHORTLIST)
  await expectList(page, [helper])
})

// P5-S11 · N9
test('a star for a student who has just closed the profile goes back, with a word about it', async ({ page }) => {
  const { officer, word, helper } = await createThree()
  await enter(page, officer)
  await open(page, bySkill(word))
  await expect(starOf(page, helper)).toBeVisible()
  await setOpen(helper, false)
  await starOf(page, helper).click()
  await expect(toast(page, GONE)).toBeVisible()
  await expect(starOf(page, helper)).toHaveAttribute('aria-pressed', 'false')
  expect(await onList(officer)).toEqual([])
})

const noteSheet = (page: Page) => page.getByTestId('shortlist-note-sheet')
const writeNote = async (page: Page, student: Member, words: string) => {
  await listed(page, student).getByTestId('shortlist-note').click()
  await noteSheet(page).getByTestId('shortlist-note-input').fill(words)
  await noteSheet(page).getByTestId('shortlist-note-save').click()
}
const noteOf = (page: Page, student: Member) => listed(page, student).getByTestId('student-card-note')

// P5-S11 · FLOW4 · §9.4 committee 4
test('a note belongs to its writer, takes 200 characters and can be emptied', async ({ page, browser }) => {
  test.slow() // two people
  const officer = await createOfficer()
  const [colleague, school] = [await createOfficer(officer.institution), await createSchool()]
  const student = await createApplicant(school)
  await star(officer, [student])
  await star(colleague, [student])
  await enter(page, officer)
  await open(page, SHORTLIST)
  await writeNote(page, student, '  Спросить про лабораторию\nи про лето  ')
  await expect(toast(page, 'Сохранено')).toBeVisible()
  await noSheet(page)
  await expect(noteOf(page, student)).toContainText('Спросить про лабораторию')
  const note = 'Спросить про лабораторию\nи про лето'
  expect(await starsOf(officer)).toEqual([{ student_id: student.id, note }])

  // Nobody else reads it, not even a colleague
  const other = await enterToo(browser, colleague)
  await expectList(other, [student])
  expect(await other.content()).not.toContain('лабораторию')
  await other.close()

  await writeNote(page, student, 'я'.repeat(201))
  await expect(noteSheet(page).getByText('Не больше 200 символов.')).toBeVisible()
  const input = noteSheet(page).getByTestId('shortlist-note-input')
  await expect(input).toHaveValue('я'.repeat(201)) // nothing is cut off behind one's back
  await checkScreen(page)
  await checkAxe(page)
  await input.fill('я'.repeat(200))
  await noteSheet(page).getByTestId('shortlist-note-save').click()
  await noSheet(page)
  await page.reload()
  await expect(noteOf(page, student)).toContainText('я'.repeat(200))
  await hydrated(page)
  await writeNote(page, student, '')
  await expect(noteOf(page, student)).toHaveCount(0)
  expect(await starsOf(officer)).toEqual([{ student_id: student.id, note: null }])
})

// P5-S11 · ROLE4: the note goes with the star, and a slip of the finger must not cost it
test('a star that is taken off by mistake comes back with its note', async ({ page }) => {
  const { officer, word, helper } = await createThree()
  const note = 'Спросить про лето'
  const written = [{ student_id: helper.id, note }]
  await star(officer, [helper], [note])
  await enter(page, officer)
  await open(page, bySkill(word))
  const undo = toast(page, 'Убрано из шортлиста').getByRole('button', { name: 'Отменить' }).first() // the newest stands on top
  const takeOff = async (button: Locator) => {
    await tapAgain(button)
    await expect(button).not.toHaveAttribute('aria-busy') // the toast of this tap, not of the one before
    await expect(undo).toBeVisible()
    expect(await starsOf(officer)).toEqual([])
  }

  await takeOff(starOf(page, helper))
  await undo.click()
  await expect(starOf(page, helper)).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => starsOf(officer)).toEqual(written)
  await takeOff(starOf(page, helper))
  await tapAgain(starOf(page, helper)) // the next tap does the same
  await expect.poll(() => starsOf(officer)).toEqual(written)

  // On the page of the student as well, and none of it is a look
  await takeOff(starOf(page, helper))
  await nameOf(page, helper).click()
  await opened(page, helper)
  await starButton(page).click()
  await expect(toast(page, 'Ученик в шортлисте')).toBeVisible()
  expect(await starsOf(officer)).toEqual(written)
  await takeOff(starButton(page))
  await undo.click()
  await expect(starButton(page)).toHaveText('Убрать из шортлиста')
  await expect.poll(() => starsOf(officer)).toEqual(written)
  expect(await viewsOf(helper, officer)).toBe(1)
  await open(page, SHORTLIST)
  await expect(noteOf(page, helper)).toContainText(note)
})

// P5-S11 · N9
test('a note for a student who has closed the profile is refused, and the student leaves the list', async ({
  page,
}) => {
  const [officer, school] = [await createOfficer(), await createSchool()]
  const [leaver, stayer] = await Promise.all([createApplicant(school), createApplicant(school)])
  await star(officer, [stayer, leaver])
  await enter(page, officer)
  await open(page, SHORTLIST)
  await expectList(page, [leaver, stayer])
  await listed(page, leaver).getByTestId('shortlist-note').click()
  await noteSheet(page).getByTestId('shortlist-note-input').fill('Позвонить в школу')
  await setOpen(leaver, false)
  await noteSheet(page).getByTestId('shortlist-note-save').click()
  await expect(toast(page, GONE)).toBeVisible()
  await noSheet(page)
  await expectList(page, [stayer])
  expect(await starsOf(officer)).toEqual([{ student_id: stayer.id, note: null }])
})

// P5-S11 · docs/02 §7.22
test('«Убрать» can be undone: the student is back in the same place, with the note', async ({ page }) => {
  const [officer, school] = [await createOfficer(), await createSchool()]
  const students = await Promise.all([1, 2, 3].map(() => createApplicant(school)))
  const [third, second, first] = students as [Member, Member, Member]
  await star(officer, students, [null, 'Победитель олимпиады', null])
  await enter(page, officer)
  await open(page, SHORTLIST)
  await expectList(page, [first, second, third])
  await listed(page, second).getByTestId('shortlist-remove').click()
  await expect(toast(page, 'Убрано из шортлиста')).toBeVisible()
  await expectList(page, [first, third])
  await expect.poll(async () => (await onList(officer)).includes(second.id)).toBe(false)
  await toast(page, 'Убрано из шортлиста').getByRole('button', { name: 'Отменить' }).click()
  await expectList(page, [first, second, third])
  await expect(noteOf(page, second)).toContainText('Победитель олимпиады')
  await expect
    .poll(async () => (await starsOf(officer)).find(({ student_id }) => student_id === second.id)?.note)
    .toBe('Победитель олимпиады')
  await listed(page, first).getByTestId('shortlist-remove').click()
  await expect(listed(page, first)).toHaveCount(0)
  await expect.poll(async () => (await onList(officer)).length).toBe(2)
  await page.reload()
  await expect(names(page)).toHaveCount(2)
})

// P5-S11 · §6.2.8
test('an empty shortlist leads to the search', async ({ page }) => {
  const officer = await createOfficer()
  await enter(page, officer)
  await open(page, SHORTLIST)
  const empty = page.getByTestId('shortlist-empty')
  await expect(empty).toContainText('Шортлист пуст.')
  await expect(empty).toContainText('Отмечайте учеников звёздочкой в поиске.')
  await expect(page.getByTestId('shortlist-export')).toHaveCount(0)
  await checkScreen(page)
  await checkAxe(page)
  await empty.getByRole('link', { name: 'Найти учеников' }).click()
  await arrived(page, '/committee', names(page))
})

// Files ----------------------------------------------------------------------------------------------------------------

/** «Шортлист-2026-12-27.xlsx», the day in Almaty */
const fileName = (label: string, format: string) =>
  `${label}-${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Almaty' }).format(new Date())}.${format}`

// P5-S13 · F5.4 · §9.4 committee 5
test('the shortlist goes into a spreadsheet and into CSV, and every student reads of it', async ({ page }) => {
  test.slow() // two files
  const [officer, school] = [await createOfficer(), await createSchool()]
  const [first, second, teacher] = await Promise.all([
    createApplicant(school, { grade: 11, hours: 5 }),
    createApplicant(school, { grade: 9, hours: 1.5 }),
    join(school, { role: 'teacher' }),
  ])
  await addReviewed(first, teacher, { last_grade: 4 })
  await addReviewed(first, teacher, { type: 'research', last_grade: 4 })
  const award = await addCertificate(first, { grade: 4 })
  await star(officer, [second, first], ['=1+1; звонить "утром"', null])
  await enter(page, officer)
  await open(page, SHORTLIST)
  await expect(page.getByTestId('shortlist-count')).toHaveText('2 ученика')
  for (const size of [COMPUTER, PHONE]) {
    await page.setViewportSize(size)
    await page.evaluate(() => new Promise(requestAnimationFrame))
    await checkScreen(page)
    await checkAxe(page)
  }

  const sheet = page.getByTestId('export-sheet')
  await page.getByTestId('shortlist-export').click()
  await expect(sheet).toContainText('Шортлист — 2 ученика')
  await expect(sheet).toContainText('Только проверенные данные, без контактов. Каждая выгрузка записывается.')
  await expect(sheet.getByTestId('export-format-xlsx')).toBeChecked()
  await checkScreen(page)
  await checkAxe(page)
  const xlsx = await kept(page, () => sheet.getByTestId('export-download').click())
  expect(xlsx.name).toBe(fileName('Шортлист', 'xlsx'))
  await expect(toast(page, 'Файл скачан')).toBeVisible()
  await noSheet(page)
  const head = ['ФИО', 'Класс', 'Школа', 'Часы', 'Проверенные работы', 'Коды грамот', 'Заметка']
  const schoolName = await schoolNameOf(school)
  const [book] = readXlsx(xlsx.bytes)
  expect(book).toMatchObject({ name: 'Шортлист', formulas: 0 })
  expect(book!.rows).toEqual([
    head,
    [legalName(first), 11, schoolName, 5, 2, award.code],
    [legalName(second), 9, schoolName, 1.5, 0, null, '=1+1; звонить "утром"'],
  ])
  expect([await viewsOf(first, officer), await viewsOf(second, officer)]).toEqual([1, 1])

  await page.getByTestId('shortlist-export').click()
  await sheet.getByTestId('export-format-csv').check()
  const csv = await kept(page, () => sheet.getByTestId('export-download').click())
  expect(csv.name).toBe(fileName('Шортлист', 'csv'))
  // With the mark that lets Excel read Cyrillic, and an apostrophe before what it would take for a formula
  expect(csv.bytes.toString('utf8').split('\r\n')).toEqual([
    `\uFEFF${head.join(',')}`,
    `${legalName(first)},11,${schoolName},5,2,${award.code},`,
    `${legalName(second)},9,${schoolName},1.5,0,,"'=1+1; звонить ""утром"""`,
  ])
  expect([await viewsOf(first, officer), await viewsOf(second, officer)]).toEqual([2, 2])
})

// P5-S13 · §8: at most 50 students in one file
test('of a longer shortlist the first fifty go into the file, and the sheet says so', async ({ page }) => {
  test.slow() // fifty-one students
  const [officer, school] = [await createOfficer(), await createSchool()]
  const students = await Promise.all(Array.from({ length: 51 }, () => createApplicant(school)))
  await star(officer, students)
  await enter(page, officer)
  await open(page, SHORTLIST)
  await page.getByTestId('shortlist-export').click()
  const sheet = page.getByTestId('export-sheet')
  await expect(sheet).toContainText('В файл войдут первые 50 учеников.')
  const { bytes } = await kept(page, () => sheet.getByTestId('export-download').click())
  const listed = readXlsx(bytes)[0]!
    .rows.slice(1)
    .map(([name]) => name)
  const [oldest, ...others] = students as [Member, ...Member[]]
  expect(listed).toEqual(others.reverse().map(legalName))
  expect(await viewsOf(oldest, officer)).toBe(0) // whoever is not in the file has not been looked at
})

// P5-S12 · F5.4, F4.3 · §9.4 committee 6
test('the PDF of a portfolio says on every page who has taken it, in the language of the reader', async ({ page }) => {
  test.slow() // two files
  const institution = `Университет${uniqueWord()}` // one word, so it stands on one line
  const [officer, school] = [await createOfficer(institution), await createSchool()]
  const student = await createApplicant(school, { grade: 11, hours: 7 })
  await addWorks(student, 30, () => ({ status: 'reviewed', visibility: 'school', reviewed_at: '2026-06-01T09:00:00Z' }))
  const award = await addCertificate(student, { kind: 'project_defense', grade: 4 })
  await enter(page, officer)
  await open(page, pageOf(student))
  await opened(page, student)
  const download = page.getByTestId('portfolio-download-pdf')
  await expect(download).toHaveText('Скачать PDF')
  const file = await kept(page, () => download.click())
  expect(file.name).toBe(fileName('Портфолио', 'pdf'))
  await expect(toast(page, 'Файл скачан')).toBeVisible()
  const pdf = await readPdf(file.bytes)
  expect(pdf.pages).toBeGreaterThan(1)
  const all = Array.from({ length: pdf.pages }, (_, i) => i + 1)
  expect(pdf.pagesWith('Выгружено:')).toEqual(all)
  expect(pdf.pagesWith(institution)).toEqual(all)
  expect(pdf.pagesWith(legalName(student))).toContain(1)
  expect(pdf.pagesWith('Всего: 7 ч')).toEqual([1])
  expect(pdf.pagesWith(award.code).length).toBeGreaterThan(0)
  expect(pdf.pagesWith(`/verify/${award.code}`).length).toBeGreaterThan(0)

  await page.context().addCookies([{ name: 'NEXT_LOCALE', value: 'kk', url: BASE_URL }])
  await page.reload()
  await opened(page, student)
  await hydrated(page)
  const kazakh = await readPdf((await kept(page, () => download.click())).bytes)
  expect(kazakh.pagesWith('Жүктелді:')).toHaveLength(kazakh.pages)
  expect(kazakh.pagesWith('Волонтерлік сағаттар')).toEqual([1])
  expect(await viewsOf(student, officer)).toBe(4) // two pages and two files
})

test.describe('a file that does not come', () => {
  test.use({ serviceWorkers: 'block' }) // in WebKit `page.route` sees nothing of a page that a worker controls

  // P5-S12, S13 · §8
  test('the page says why there is no file, and «Повторить» brings it', async ({ page }) => {
    const [officer, school] = [await createOfficer(), await createSchool()]
    const student = await createApplicant(school)
    await star(officer, [student])
    await enter(page, officer)
    const refuse = (error: string) =>
      page.route('**/api/export/**', (route) => route.fulfill({ status: 503, json: { error } }), { times: 1 })
    const problem = page.getByTestId('export-error')

    await open(page, pageOf(student))
    await refuse('errors.pdf_unavailable')
    await page.getByTestId('portfolio-download-pdf').click()
    await expect(problem).toContainText('Не получилось скачать файл.')
    await expect(problem).toContainText('PDF пока недоступен. Можно попробовать позже.')
    await checkScreen(page)
    const pdf = await kept(page, () => page.getByTestId('export-retry').click())
    expect((await readPdf(pdf.bytes)).pagesWith(legalName(student))).toEqual([1])
    await expect(problem).toHaveCount(0)

    await open(page, SHORTLIST)
    await page.getByTestId('shortlist-export').click()
    await refuse('errors.rate_limited')
    await page.getByTestId('export-download').click()
    await expect(problem).toContainText('Слишком много попыток. Подождите немного и попробуйте снова.')
    await checkScreen(page)
    const xlsx = await kept(page, () => page.getByTestId('export-retry').click())
    expect(readXlsx(xlsx.bytes)[0]!.rows).toHaveLength(2)
    await noSheet(page)
  })
})

// N7 · §9.4: «switch RU, KK, EN»
for (const language of ['kk', 'en'])
  test(`every page of a committee fits in the other languages too: ${language}`, async ({ page }) => {
    test.slow() // five pages at three widths
    const { officer, word, helper } = await createThree()
    await star(officer, [helper], ['Позвонить в школу'])
    await enter(page, officer)
    await page.context().addCookies([{ name: 'NEXT_LOCALE', value: language, url: BASE_URL }])
    for (const size of [PHONE, { width: 768, height: 1024 }, COMPUTER]) {
      await page.setViewportSize(size)
      for (const path of [bySkill(word), bySkill(word, '&hours=50'), pageOf(helper), SHORTLIST, '/verify']) {
        await open(page, path)
        await expect(page.locator('html')).toHaveAttribute('lang', language)
        await expect(page.getByRole('main').getByRole('heading').first()).toBeVisible()
        await checkScreen(page)
      }
      await open(page, SHORTLIST)
      await page.getByTestId('shortlist-export').click()
      await expect(page.getByTestId('export-sheet')).toBeVisible()
      await checkScreen(page)
      // The preview beside the table, or the sheet with the filters
      await open(page, bySkill(word))
      const wide = size === COMPUTER
      if (wide) await listed(page, helper).getByRole('cell', { name: '12', exact: true }).click()
      else await page.getByTestId('filter-trigger').click()
      await expect(page.getByTestId(wide ? 'committee-glance' : 'committee-filter-sheet')).toBeVisible()
      await checkScreen(page)
    }
  })

// Who may not ----------------------------------------------------------------------------------------------------------

const PDF_OF = ({ id }: Member) => `/api/export/students/${id}?format=pdf`
const LIST_FILES = ['/api/export/shortlist?format=xlsx', '/api/export/shortlist?format=csv']
/** Whoever takes the address of a file gets a reason instead of it. */
const expectRefused = async (page: Page, paths: readonly string[], status: number, error: string) => {
  for (const path of paths) {
    const response = await page.request.get(path)
    expect([response.status(), await response.json()], path).toEqual([status, { error }])
  }
}

/** Every hour on the clock begins a new count: steps in the middle of which that happens are taken once more. */
const inOneHour = async (steps: () => Promise<void>) => {
  const hour = () => new Date().getUTCHours()
  for (let began = -1; began !== hour();) {
    began = hour()
    await steps().catch((error: unknown) => {
      if (began === hour()) throw error
    })
  }
}

// P5-S10, S12, S13 · §8: 300 portfolios an hour
test('after 300 portfolios in one hour the page asks to wait, and names nobody', async ({ page }) => {
  test.slow() // three hundred looks
  const [officer, school, word] = [await createOfficer(), await createSchool(), uniqueWord()]
  const student = await createApplicant(school, { skills: [word] })
  await star(officer, [student])
  await enter(page, officer)
  const limited = page.getByTestId('portfolio-limited')
  await inOneHour(async () => {
    await useUpTheHour(officer, student)
    const looks = await viewsOf(student, officer)
    await open(page, pageOf(student))
    await expect(limited).toContainText('Слишком много просмотров за час.')
    await expect(limited).toContainText('Подождите немного и откройте портфолио снова.')
    await expect(page.locator('body')).not.toContainText(student.firstName)
    await expectRefused(page, [PDF_OF(student), ...LIST_FILES], 429, 'errors.rate_limited')
    expect(await viewsOf(student, officer)).toBe(looks) // what was refused was no look
  })
  await checkScreen(page)
  await checkAxe(page)
  await limited.getByRole('link', { name: 'К поиску' }).click()
  await arrived(page, '/committee', names(page))
  await open(page, bySkill(word)) // the search goes on
  await expectList(page, [student])
})

// P5-S13 · §8 · N9
test('a list that the hour has no room for gives no file, and nobody on it reads of a look', async ({ browser }) => {
  test.slow() // almost three hundred looks
  const school = await createSchool()
  const [seen, ...wanted] = (await Promise.all([1, 2, 3, 4].map(() => createApplicant(school)))) as [
    Member,
    ...Member[],
  ]
  await inOneHour(async () => {
    const officer = await createOfficer()
    await star(officer, wanted)
    await useUpTheHour(officer, seen, 2) // room for two of the three
    const page = await enterToo(browser, officer)
    await page.getByTestId('shortlist-export').click()
    await page.getByTestId('export-download').click()
    await expect(page.getByTestId('export-error')).toContainText('Слишком много попыток.')
    for (const student of wanted) expect(await viewsOf(student, officer)).toBe(0)
    await open(page, pageOf(wanted[0]!)) // the room is still there
    await opened(page, wanted[0]!)
    await page.close()
  })
})

// P5-S9 · ROLE4 · C7
test('a seat that the admin closes ends every page, every tap and every file at once', async ({ page }) => {
  const { officer, word, helper } = await createThree()
  await star(officer, [helper])
  await enter(page, officer)
  await open(page, bySkill(word))
  await expect(starOf(page, helper)).toHaveAttribute('aria-pressed', 'true')
  await closeSeat(officer)

  // The page that is still open
  await starOf(page, helper).click()
  await expect(toast(page, 'Это действие вам недоступно.')).toBeVisible()
  await expect(starOf(page, helper)).toHaveAttribute('aria-pressed', 'true')
  const closed = page.getByTestId('committee-seat-revoked')
  await nameOf(page, helper).click()
  await expect(closed).toContainText('Доступ к комиссии закрыт.')

  for (const path of ['/committee', SHORTLIST, pageOf(helper)]) {
    await open(page, path)
    await expect(closed).toBeVisible()
    await expect(page.locator('body')).not.toContainText(helper.firstName)
  }
  await checkScreen(page)
  await checkAxe(page)
  await expectRefused(page, [PDF_OF(helper), ...LIST_FILES], 403, 'errors.forbidden')
  expect(await viewsOf(helper, officer)).toBe(0)
  await closed.getByRole('link', { name: 'На главную' }).click()
  await arrived(page, '/explore', page.getByTestId(/^explore-all-/))
  await open(page, '/verify') // the check of a certificate is for everybody
  await expect(page.getByTestId('public-top-bar')).toBeVisible()
  await expect(page.getByTestId('verify')).toBeVisible()
})

// ROLE1, ROLE2, C7 · N6, N9
test('a student, a teacher and a guest who type the address learn nothing', async ({ page, browser }) => {
  test.slow() // three people
  const school = await createSchool()
  const [student, classmate, teacher] = await Promise.all([
    createApplicant(school),
    join(school),
    join(school, { role: 'teacher' }),
  ])
  const paths = ['/committee', pageOf(student), SHORTLIST]
  for (const [user, home] of [
    [classmate, 'home'],
    [teacher, 'inbox'],
  ] as const) {
    const own = await signInAs(browser, user, '/me')
    for (const path of paths) {
      await open(own, path)
      await expect(own.getByTestId('no-access')).toContainText('Эта страница для другой роли.')
      await expect(own.locator('body')).not.toContainText(student.firstName)
      await expect(own.getByTestId(new RegExp(`^(tab|rail)-${home}$`)).filter({ visible: true })).toBeVisible()
      await expect(own.getByTestId(/^(tab|rail)-shortlist$/)).toHaveCount(0)
    }
    await checkScreen(own)
    await expectRefused(own, [PDF_OF(student), ...LIST_FILES], 403, 'errors.forbidden')
    expect(await viewsOf(student, user)).toBe(0)
    await own.close()
  }

  for (const path of paths) {
    await page.goto(path)
    await expect(page).toHaveURL((url) => url.pathname === '/login' && url.searchParams.get('next') === path)
  }
  await expectRefused(page, [PDF_OF(student), ...LIST_FILES], 401, 'errors.not_authenticated')
})

// «Проверить» ----------------------------------------------------------------------------------------------------------

/** The page of a certificate is P7's: until then only the address counts. */
const expectCode = (page: Page, code: string) => expect(page).toHaveURL(`/verify/${code}`)
const codeField = (page: Page) => page.getByTestId('verify-code-input')

// P5-S21 · F4.3 · docs/02 §7.16 · §9.4 committee 7
test('a committee checks a code under its own tab, in whatever shape it is typed', async ({ page }) => {
  test.slow() // a dozen codes
  const officer = await createOfficer()
  await enter(page, officer)
  await page
    .getByTestId(/^(tab|rail)-verify$/)
    .filter({ visible: true })
    .click()
  await expect(page).toHaveURL('/verify')
  await expect(page.getByTestId('verify')).toContainText('Введите код с грамоты. Он начинается с QDM.')
  await expect(page.getByTestId(/^(tab|rail)-verify$/).filter({ visible: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(page.getByTestId('public-top-bar')).toHaveCount(0)
  for (const size of [PHONE, COMPUTER]) {
    await page.setViewportSize(size)
    await page.evaluate(() => new Promise(requestAnimationFrame))
    await checkScreen(page)
    await checkAxe(page)
  }

  const [first, second] = ['QDM-7F3K-9X2M', 'QDM-1F30-9X2M']
  const typed: [string, string][] = [
    ['QDM-7F3K-9X2M', first],
    ['qdm 7f3k-9x2m', first],
    ['QDM7F3K9X2M', first],
    ['7f3k 9x2m', first],
    ['QDM-7F3\u041a-9\u04252\u041c', first], // К, Х and М of a Russian keyboard
    ['qdm-if3o-9x2m', second], // no code has the letters I, L and O: they are a one and a zero
    ['QDM LF3O 9X2M', second],
  ]
  for (const [keys, code] of typed) {
    await open(page, '/verify')
    await codeField(page).pressSequentially(keys)
    await expect(codeField(page)).toHaveValue(code) // the dashes come by themselves
    await codeField(page).press('Enter')
    await expectCode(page, code)
  }
  const pasted = [
    'QDM\u20137F3K\u20139X2M', // long dashes
    '  QDM - 7F3K - 9X2M\n',
    'https://example.kz/verify/QDM-7F3K-9X2M?from=qr',
    'Код грамоты: QDM-7F3K-9X2M.',
  ]
  for (const words of pasted) {
    await open(page, '/verify')
    await codeField(page).fill(words)
    await page.getByTestId('verify-submit').click()
    await expectCode(page, first)
  }
})

// P5-S21 · F4.3
test('a guest checks a code without an account, and a wrong one stays in the field to be corrected', async ({
  page,
}) => {
  await open(page, '/verify')
  await expect(page.getByTestId('public-top-bar')).toBeVisible()
  await expect(page.getByTestId(/^(tab|rail)-verify$/)).toHaveCount(0)
  const field = codeField(page)
  const submit = page.getByTestId('verify-submit')
  await field.fill('QDM-7F3K-9')
  await submit.click()
  await expect(page.getByTestId('verify')).toContainText('Проверьте буквы и цифры.')
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await expect(field).toHaveValue('QDM-7F3K-9')
  await expect(field).toBeFocused()
  for (const size of [PHONE, COMPUTER]) {
    await page.setViewportSize(size)
    await page.evaluate(() => new Promise(requestAnimationFrame))
    await checkScreen(page)
    await checkAxe(page)
  }
  await field.pressSequentially('X2M')
  await expect(page.getByTestId('verify')).not.toContainText('Проверьте буквы и цифры.')
  await submit.click()
  await expectCode(page, 'QDM-7F3K-9X2M')
})
