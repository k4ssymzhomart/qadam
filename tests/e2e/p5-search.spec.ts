import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Locator, type Page, type Request } from '@playwright/test'
import { readXlsx } from '../unit/export/read-xlsx'
import { uniqueWord } from './fixtures/actions'
import {
  addCertificate,
  addReviewed,
  closeSeat,
  createOfficer,
  dropCommittee,
  kept,
  legalName,
  readPdf,
  shareWork,
  viewsOf,
} from './fixtures/committee'
import { addWork, addWorks, createPeople, createSchool, join, type Item } from './fixtures/moderation'
import {
  addAction,
  addHackathon,
  addOneOfEach,
  addTeam,
  countedSearches,
  dropGuests,
  issuedBy,
  joinBinom,
  setProfile,
  SIGNATORY,
  takePart,
} from './fixtures/search'
import { signIn, signInAs } from './fixtures/sign-in'
import { account, clientFor } from './fixtures/users'
import { BASE_URL, hydrated, overflows, pick, smallTargets, squeezed } from './helpers'

// P5-S14, S17, S19, S20, §6.2.10–§6.2.12 · F5.1, F5.4, F4.1, ROLE4, N9: one search for every role, the portfolio to take
// along, who has looked at a student and what they saw, and the certificates. Every test has a school of its own, which
// goes afterwards.
test.afterEach(async () => {
  await dropCommittee()
  await dropGuests()
})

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
/** /me of somebody who has earned a medal: a new one is celebrated over the whole page (P7-S13) until it is closed. */
const openMe = async (page: Page) => {
  const party = page.getByTestId('medal-celebration')
  await page.addLocatorHandler(party, () => party.getByRole('button', { name: 'Продолжить' }).click())
  await open(page, '/me')
}
/** Taps first: before its part of the page has hydrated, `fill` alone can be lost. */
const type = async (into: Locator, text: string) => {
  await into.click()
  await into.fill(text)
}
/** What is in the page twice, for phones and for wider screens */
const seen = (page: Page, testId: string) => page.getByTestId(testId).filter({ visible: true })

// Search -------------------------------------------------------------------------------------------------------------

const field = (page: Page) => page.getByTestId('search-input')
const chip = (page: Page, section: string) => page.getByTestId(`search-chip-${section}`)
const results = (page: Page) => page.getByTestId('search-result')
const result = (page: Page, { id }: Pick<Item, 'id'>) => page.locator(`[data-testid="search-result"][data-id="${id}"]`)
const nothing = (page: Page) => page.getByTestId('search-empty')
const recent = (page: Page) => page.getByTestId('search-recent-item')
const headings = (page: Page) => page.getByTestId('search').getByRole('heading', { level: 2 })
/** The chips in their order, as the address names them */
const chips = (page: Page) =>
  page.getByTestId(/^search-chip-/).evaluateAll((all) => all.map((one) => (one as HTMLInputElement).value))
/** Exactly these were found, in whatever order */
const expectFound = async (page: Page, items: Pick<Item, 'id'>[]) => {
  const found = () => results(page).evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset.id).sort())
  await expect.poll(found).toEqual(items.map(({ id }) => id).sort())
}
/** From wherever this person is, by the icon in the bar */
const openSearch = async (page: Page) => {
  await seen(page, 'search-button').click()
  await expect(page).toHaveURL(/\/search$/)
  await expect(field(page)).toBeFocused()
}
/** The result is a link to this page, the page shows what was found, and Back leads to the list again. */
const visit = async (page: Page, item: Item, path: string) => {
  const link = result(page, item).getByRole('link')
  await expect(link).toHaveAttribute('href', path)
  await link.click()
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  await expect(page.getByRole('heading', { name: item.title })).toBeVisible()
  await page.goBack()
  await expect(result(page, item)).toBeVisible()
}

// P5-S14 · US-SRCH-01, F5.1
test('a student finds an action, a work, a hackathon and a team by one word, and opens each of them', async ({
  page,
}) => {
  test.slow() // four pages, one after another
  const { author, reader, teacher } = await createPeople()
  const word = uniqueWord()
  const found = await addOneOfEach(word, { author, teacher }, 'school')
  await signIn(page, reader)
  await openSearch(page)
  await expect(seen(page, 'tabbar')).toHaveCount(0)
  await checkScreen(page)
  await checkAxe(page)

  await type(field(page), word)
  await expect(headings(page)).toHaveText(['Волонтёрство', 'Работы', 'Хакатоны', 'Команды'])
  await expectFound(page, Object.values(found))
  await expect(page.getByRole('status').filter({ hasText: 'Найдено: 4' })).toHaveCount(1) // for a screen reader
  // Signed as its author has chosen, for the search as well
  await expect(result(page, found.work)).toContainText(author.pseudonym)
  await expect(page.getByTestId('search')).not.toContainText(author.firstName)
  await checkScreen(page)
  await checkAxe(page)
  await visit(page, found.action, `/volunteer/${found.action.id}`)
  await visit(page, found.work, `/projects/${found.work.id}`)
  await visit(page, found.hackathon, `/hackathons/${found.hackathon.id}`)
  await visit(page, found.team, `/teams/${found.team.id}`)
})

// P5-S14 · N6, N9, CAP-E6
test('a student finds no people, neither by a name nor by what somebody is good at', async ({ page }) => {
  const { author, reader, teacher } = await createPeople()
  const skill = uniqueWord()
  await setProfile(author, { skills: [skill], committee_visible: true })
  await signIn(page, reader)
  // The address of a chip that only others have
  await open(page, `/search?q=${encodeURIComponent(author.firstName)}&s=profiles`)
  await expect(nothing(page)).toHaveText('Ничего не нашли. Попробуй другое слово.')
  expect(await chips(page)).toEqual(['all', 'initiatives', 'works', 'hackathons', 'teams'])
  await expect(chip(page, 'all')).toBeChecked()
  await checkScreen(page)
  await checkAxe(page)
  const others = [author.lastName, skill, teacher.firstName, reader.firstName]
  for (const words of others) {
    await type(field(page), words)
    await expect(page).toHaveURL(new RegExp(encodeURIComponent(words)))
    await expect(nothing(page)).toBeVisible()
  }
  // Nor from the database itself
  const student = await clientFor(reader)
  for (const p_query of [author.firstName, ...others]) {
    const { data, error } = await student.rpc('global_search', { p_query, p_sections: ['profiles'] })
    expect(error).toBeNull()
    expect(data).toEqual([])
  }
})

// P5-S14, §6.2.10 (the table) · F5.1
for (const [name, role] of [
  ['teacher', 'teacher'],
  ['deputy head', 'school_admin'],
] as const) {
  test(`a ${name} finds everything of the school and its people, and what has a page opens in the cabinet`, async ({
    page,
  }) => {
    test.slow() // six pages, one after another
    const [school, elsewhere] = await Promise.all([createSchool(), createPeople()])
    const [author, colleague, viewer] = await Promise.all([
      join(school),
      join(school, { role: 'teacher' }),
      join(school, { role }),
    ])
    const word = uniqueWord()
    await setProfile(author, { skills: [word, 'химия'] })
    await setProfile(colleague, { staff_title: 'Учитель химии' })
    await setProfile(elsewhere.author, { skills: [word], committee_visible: true })
    const found = await addOneOfEach(word, { author, teacher: colleague }, 'school')
    const [proposal, sent, theirs] = await Promise.all([
      addAction(colleague, `Концерт ${word}`, { status: 'pending_approval' }),
      addWork(author, colleague, { title: `Робот ${word}`, status: 'submitted', visibility: 'school' }),
      addWork(elsewhere.author, elsewhere.teacher, { title: `Ракета ${word}` }), // public, of another school
    ])

    await signIn(page, viewer)
    await openSearch(page)
    await expect(field(page)).toHaveAttribute('placeholder', 'Акции, работы, хакатоны, люди')
    expect(await chips(page)).toEqual(['all', 'initiatives', 'works', 'hackathons', 'teams', 'profiles'])
    await type(field(page), word)
    await expect(headings(page)).toHaveText(['Волонтёрство', 'Работы', 'Хакатоны', 'Команды', 'Люди'])
    await expectFound(page, [...Object.values(found), proposal, sent, theirs, author])
    await expect(result(page, author)).toContainText(`${author.firstName} ${author.lastName[0]}.`)
    await expect(result(page, author)).toContainText(`9 класс · ${word} химия`)
    // Neither a student nor a team has a page in the cabinet
    for (const one of [author, found.team]) await expect(result(page, one).getByRole('link')).toHaveCount(0)
    await checkScreen(page)
    await checkAxe(page)
    await visit(page, found.action, `/teacher/initiatives/${found.action.id}`)
    await visit(page, proposal, `/teacher/initiatives/${proposal.id}`)
    await visit(page, found.work, `/teacher/reviews/${found.work.id}`)
    await visit(page, sent, `/teacher/reviews/${sent.id}`)
    await visit(page, theirs, `/explore/works/${theirs.id}`)
    await visit(page, found.hackathon, `/hackathons/${found.hackathon.id}`)

    await type(field(page), colleague.firstName)
    await expect(headings(page)).toHaveText(['Люди'])
    await expectFound(page, [colleague])
    await expect(result(page, colleague)).toContainText('Учитель химии')
    await expect(result(page, colleague).getByRole('link')).toHaveCount(0)
    await type(field(page), uniqueWord())
    await expect(nothing(page)).toHaveText('Ничего не нашли. Попробуйте другое слово.')
  })
}

// P5-S14, §6.2.10 · F1.3, N9
test('a committee finds what is public and the students who are open to it, and only opening one leaves a trace', async ({
  page,
}) => {
  test.slow() // four pages, one after another
  const { school, author, reader, teacher } = await createPeople()
  const waiting = await join(school, { waits: true })
  const word = uniqueWord()
  const [found] = await Promise.all([
    addOneOfEach(word, { author, teacher }),
    addOneOfEach(word, { author, teacher }, 'school'), // of these it finds nothing
    setProfile(author, { skills: [word], committee_visible: true }),
    setProfile(reader, { skills: [word] }),
    setProfile(waiting, { skills: [word], committee_visible: true }),
  ])
  const officer = await createOfficer()
  await signIn(page, officer)
  await openSearch(page)
  expect(await chips(page)).toEqual(['all', 'initiatives', 'works', 'hackathons', 'profiles'])
  await type(field(page), word)
  await expect(headings(page)).toHaveText(['Волонтёрство', 'Работы', 'Хакатоны', 'Люди'])
  await expectFound(page, [found.action, found.work, found.hackathon, author])
  await checkScreen(page)
  await checkAxe(page)
  await result(page, author).getByRole('link').hover() // a link that is fetched ahead would leave a trace, too
  await visit(page, found.action, `/explore/initiatives/${found.action.id}`)
  await visit(page, found.work, `/explore/works/${found.work.id}`)
  await visit(page, found.hackathon, `/hackathons/${found.hackathon.id}`)

  // «Кто смотрел мой профиль» lists every opening: a list on the way there is none
  expect(await viewsOf(author, officer)).toBe(0)
  await expect(result(page, author).getByRole('link')).toHaveAttribute('href', `/committee/students/${author.id}`)
  await result(page, author).getByRole('link').click()
  await expect(page.getByTestId('portfolio-legal-name')).toHaveText(legalName(author))
  expect(await viewsOf(author, officer)).toBe(1)
})

// ROLE4, N9
test('once the seat of a committee is closed, the search finds no students', async ({ page }) => {
  const { author, teacher } = await createPeople()
  const word = uniqueWord()
  await setProfile(author, { skills: [word], committee_visible: true })
  const work = await addWork(author, teacher, { title: `Датчик ${word}` })
  const officer = await createOfficer()
  await signIn(page, officer)
  await openSearch(page)
  await type(field(page), word)
  await expectFound(page, [work, author])

  await closeSeat(officer)
  await type(field(page), word.slice(0, -1)) // on the page that is still open
  await expectFound(page, [work])
  await open(page, `/search?q=${encodeURIComponent(word)}&s=profiles`)
  await expectFound(page, [work])
  expect(await chips(page)).toEqual(['all', 'initiatives', 'works', 'hackathons'])
})

// F5.1, N8: a student reads every view, so one visit must be one
test('a second tap on a student opens the page once', async ({ page }) => {
  const { author } = await createPeople()
  await setProfile(author, { committee_visible: true })
  const officer = await createOfficer()
  await signIn(page, officer)
  await openSearch(page)
  await type(field(page), author.firstName)
  await expectFound(page, [author])
  await result(page, author).getByRole('link').dblclick()
  await expect(page.getByTestId('portfolio')).toBeVisible()
  await page.goBack()
  await expect(result(page, author)).toBeVisible()
  expect(await viewsOf(author, officer)).toBe(1)
})

// P5-S14, §6.2.10 · ROLE2
test('the admin finds everything, and a link only where there is a page for everybody', async ({ page }) => {
  test.slow() // three pages, one after another
  const { author, teacher } = await createPeople()
  const word = uniqueWord()
  await setProfile(author, { skills: [word] })
  const [found, own, draft] = await Promise.all([
    addOneOfEach(word, { author, teacher }),
    addAction(teacher, `Концерт ${word}`, { visibility: 'school' }),
    addWork(author, teacher, { title: `Черновик ${word}`, status: 'draft' }),
  ])
  await signIn(page, account('admin@qadam.test'))
  await openSearch(page)
  expect(await chips(page)).toEqual(['all', 'initiatives', 'works', 'hackathons', 'teams', 'profiles'])
  await type(field(page), word)
  await expectFound(page, [...Object.values(found), own, draft, author])
  for (const one of [own, draft, found.team, author]) await expect(result(page, one).getByRole('link')).toHaveCount(0)
  await visit(page, found.action, `/explore/initiatives/${found.action.id}`)
  await visit(page, found.work, `/explore/works/${found.work.id}`)
  await visit(page, found.hackathon, `/hackathons/${found.hackathon.id}`)
})

// P5-S14 · N9: neither the cabinet nor the school is open to them yet
for (const role of ['student', 'teacher'] as const) {
  test(`a ${role} whom the school has not confirmed finds only what is public`, async ({ page }) => {
    test.slow() // three pages, one after another
    const school = await createSchool()
    const [author, teacher, viewer] = await Promise.all([
      join(school, { grade: 8 }),
      join(school, { role: 'teacher' }),
      join(school, { role, waits: true }),
    ])
    const word = uniqueWord()
    await setProfile(author, { skills: [word] })
    const [action, work, hackathon] = await Promise.all([
      addAction(teacher, `Субботник ${word}`, { visibility: 'public' }),
      addWork(author, teacher, { title: `Датчик ${word}`, author_display: 'name' }),
      addHackathon(teacher, `Хакатон ${word}`, 'public'),
      addOneOfEach(word, { author, teacher }, 'school'),
    ])
    await signIn(page, viewer)
    await open(page, '/search')
    expect(await chips(page)).toEqual(['all', 'initiatives', 'works', 'hackathons', 'teams'])
    await type(field(page), word)
    await expectFound(page, [action, work, hackathon])
    // «Имя Ф.» of an author up to grade 8 stays in the school, and so does the pseudonym that would betray it (N5)
    for (const name of [author.firstName, author.pseudonym])
      await expect(page.getByTestId('search')).not.toContainText(name)
    const pages = role === 'student' ? ['/volunteer', '/projects'] : ['/explore/initiatives', '/explore/works']
    await visit(page, action, `${pages[0]}/${action.id}`)
    await visit(page, work, `${pages[1]}/${work.id}`)
    await visit(page, hackathon, `/hackathons/${hackathon.id}`)
  })
}

// P5-S14 · N9, docs/03 §5.8 (`public_hold`)
test('what is not for a student is not found, and the school finds it', async ({ page, browser }) => {
  test.slow() // three people, one after another
  const [{ author, reader, teacher }, elsewhere] = await Promise.all([createPeople(), createPeople()])
  const word = uniqueWord()
  const work = (columns: Parameters<typeof addWork>[2]) =>
    addWork(author, teacher, { title: `Датчик ${word}`, visibility: 'school', ...columns })
  const [draft, ...ofSchool] = await Promise.all([
    work({ status: 'draft' }),
    work({ status: 'submitted' }),
    work({ status: 'needs_revision' }),
    work({ is_hidden: true, hidden_reason: 'moderation' }),
    work({ visibility: 'private' }),
    addAction(teacher, `Субботник ${word}`, { status: 'draft' }),
    addAction(teacher, `Субботник ${word}`, { status: 'pending_approval' }),
    addAction(teacher, `Субботник ${word}`, { status: 'cancelled' }),
    addAction(teacher, `Субботник ${word}`, { visibility: 'private' }),
    addHackathon(teacher, `Хакатон ${word}`, 'private'),
    addTeam(author, `Команда ${word}`, 'private'),
  ])
  await Promise.all([
    addOneOfEach(word, elsewhere, 'school'),
    // Public until somebody has complained
    addWork(elsewhere.author, elsewhere.teacher, { title: `Датчик ${word}`, public_hold: true }),
  ])
  await signIn(page, reader)
  await open(page, `/search?q=${word}`)
  await expect(nothing(page)).toBeVisible()
  await expect(results(page)).toHaveCount(0)

  const staff = await browser.newPage()
  await signIn(staff, teacher)
  await open(staff, `/search?q=${word}`)
  await expectFound(staff, ofSchool)
  await staff.close()

  // Their own works are there in every state
  const own = await browser.newPage()
  await signIn(own, author)
  await open(own, `/search?q=${word}`)
  await expectFound(own, [draft, ...ofSchool.filter(({ type }) => type === 'work' || type === 'team')])
  await expect(result(own, draft).getByRole('link')).toHaveAttribute('href', `/projects/${draft.id}`)
  await own.close()
})

// §6.2.10 (`?q=&s=`), N9: nothing of it in the title, which stays in the history of the browser
test('the address keeps the words and the list, Back finds both, and «Отмена» leads out of the search', async ({
  page,
}) => {
  const { author, reader, teacher } = await createPeople()
  const word = uniqueWord()
  const found = await addOneOfEach(word, { author, teacher }, 'school')
  await signIn(page, reader)
  await open(page, '/volunteer')
  await openSearch(page)
  await type(field(page), `  ${word}  датчик `)
  await expectFound(page, [found.work])
  await expect(page).toHaveURL(`/search?q=${encodeURIComponent(word)}+${encodeURIComponent('датчик')}`)
  await type(field(page), word)
  await expectFound(page, Object.values(found))
  await pick(chip(page, 'works'))
  await expectFound(page, [found.work])
  const address = `/search?q=${encodeURIComponent(word)}&s=works`
  await expect(page).toHaveURL(address)
  await expect(page).toHaveTitle(/^Поиск · \S+$/)

  await page.reload()
  await hydrated(page)
  await expect(field(page)).toHaveValue(word)
  await expect(field(page)).not.toBeFocused() // a keyboard would hide the list
  await expect(chip(page, 'works')).toBeChecked()
  await expectFound(page, [found.work])
  await visit(page, found.work, `/projects/${found.work.id}`)
  await expect(page).toHaveURL(address)
  await expect(field(page)).toHaveValue(word)
  await expect(chip(page, 'works')).toBeChecked()

  await pick(chip(page, 'all'))
  await expect(page).toHaveURL(`/search?q=${encodeURIComponent(word)}`)
  await expectFound(page, Object.values(found))
  // However much has been typed, it is one step back
  await page.getByTestId('search-cancel').click()
  await expect(page).toHaveURL(/\/volunteer$/)
})

// §6.2.10: whoever came by a link or the address has nothing to go back to
test('«Отмена» opens the own home page when the visit began with the search', async ({ page }) => {
  const { reader } = await createPeople()
  await signIn(page, reader)
  const fresh = await page.context().newPage()
  await open(fresh, '/search')
  await fresh.getByTestId('search-cancel').click()
  await expect(fresh).toHaveURL(/\/home$/)
})

// P5-S14, §5.6 (ten of a section)
test('five results of a kind stand in the list, and «Показать ещё» brings the others', async ({ page }) => {
  const { author, reader, teacher } = await createPeople()
  const word = uniqueWord()
  await addWorks(author, 12, () => ({ title: `Датчик ${word}`, status: 'reviewed', visibility: 'school' }))
  const action = await addAction(teacher, `Субботник ${word}`)
  await signIn(page, reader)
  await open(page, `/search?q=${word}`)
  await expect(results(page)).toHaveCount(6)
  const more = page.getByTestId('search-more-works')
  await expect(more).toHaveText('Показать ещё: Работы')
  await more.click()
  await expect(chip(page, 'works')).toBeChecked()
  await expect(results(page)).toHaveCount(10)
  await expect(more).toHaveCount(0)
  await expect(result(page, action)).toHaveCount(0)
  await expect(page).toHaveURL(/&s=works$/)
  // From the top, although the button stood below
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await checkScreen(page)
})

// P5-S14, docs/03 §5.13: the name counts most, then the tags, then the text
test('what is called by the word stands above what only mentions it', async ({ page }) => {
  const { author, reader, teacher } = await createPeople()
  const word = uniqueWord()
  const [mentioned, tagged, named] = await Promise.all([
    addReviewed(author, teacher, { title: `Робот ${uniqueWord()}`, description: `Мерим ${word} в каждом классе.` }),
    addWork(author, teacher, { title: `Карта ${uniqueWord()}`, tags: [word] }),
    addWork(author, teacher, { title: `Датчик ${word}` }),
  ])
  await signIn(page, reader)
  await open(page, `/search?q=${encodeURIComponent(word)}`)
  const inOrder = () => results(page).evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset.id))
  await expect.poll(inOrder).toEqual([named.id, tagged.id, mentioned.id])
})

// P5-S14, §6.2.10
test('the last eight searches that found something stand on the device until they are cleared', async ({ page }) => {
  test.slow() // ten searches, one after another
  const { author, reader, teacher } = await createPeople()
  const words = Array.from({ length: 9 }, uniqueWord)
  await addWork(author, teacher, { title: words.join(' ') })
  await signIn(page, reader)
  await openSearch(page)
  await expect(recent(page)).toHaveCount(0)
  for (const word of words) {
    await type(field(page), word)
    await expect(results(page)).toHaveCount(1)
  }
  await type(field(page), uniqueWord()) // finds nothing, so it is no help next time either
  await expect(nothing(page)).toBeVisible()
  const lastEight = words.toReversed().slice(0, 8)
  await expect(recent(page)).toHaveText(lastEight)
  await field(page).clear()
  await expect(recent(page)).toHaveText(lastEight)
  await expect(page.getByTestId('search-recent')).toContainText('Хранятся только на этом устройстве.')
  await checkScreen(page)
  await checkAxe(page)
  await page.reload()
  await hydrated(page)
  await expect(recent(page)).toHaveText(lastEight)

  const old = lastEight[5]!
  await recent(page).filter({ hasText: old }).getByRole('button').click()
  await expect(field(page)).toHaveValue(old)
  await expect(results(page)).toHaveCount(1)
  await field(page).clear()
  await expect(recent(page)).toHaveText([old, ...lastEight.filter((word) => word !== old)])

  await page.getByRole('button', { name: 'Очистить недавние' }).click()
  await expect(page.getByTestId('search-recent')).toHaveCount(0)
  await page.reload()
  await hydrated(page)
  await expect(field(page)).toBeFocused()
  await expect(page.getByTestId('search-recent')).toHaveCount(0)
})

// US-PRIV-07, N9: one phone for two people
test('what somebody has searched for is gone when they sign out, and when another person comes in without that', async ({
  page,
  browser,
}) => {
  test.slow() // three times signed in
  const { author, reader, teacher } = await createPeople()
  const work = await addWork(author, teacher)
  const word = work.title.split(' ')[1]!
  const kept = () => page.evaluate(() => localStorage.getItem('qadam:search:recent'))
  const searchOnce = async () => {
    await signIn(page, reader)
    await open(page, `/search?q=${word}`)
    await expectFound(page, [work])
    expect(await kept()).toContain(word)
  }
  await searchOnce()
  await open(page, '/me')
  await page.getByTestId('settings-sign-out').click()
  await expect(page).toHaveURL('/')
  expect(await kept()).toBeNull()

  await searchOnce()
  // As a link from a letter would sign somebody in, past the sign-in page
  const theirs = await signInAs(browser, author, '/home')
  await page.context().clearCookies()
  await page.context().addCookies(await theirs.context().cookies())
  await theirs.close()
  await open(page, '/search')
  await expect(field(page)).toBeFocused()
  await expect(recent(page)).toHaveCount(0)
  expect(await kept()).toBeNull()
})

// N6, N9: one computer for two people, and the session of the first one ends by itself
test('what one person has found is not shown to the next one in the same tab', async ({ page }) => {
  const { author, reader, teacher } = await createPeople()
  const word = uniqueWord()
  await setProfile(author, { skills: [word] })
  const work = await addWork(author, teacher, { title: `Датчик ${word}`, status: 'submitted' })
  await signIn(page, teacher)
  await open(page, '/teacher')
  await openSearch(page)
  await type(field(page), word)
  await expectFound(page, [author, work])
  await page.context().clearCookies()
  await result(page, work).getByRole('link').click()
  // Without a new load of the page, which would forget everything
  await page.getByTestId('auth-with-password').click()
  await page.getByTestId('auth-email').fill(reader.email)
  await page.getByTestId('auth-password').fill(reader.password)
  await page.getByTestId('auth-sign-in').click()
  await expect(page).toHaveURL(new RegExp(`/teacher/reviews/${work.id}$`))
  await expect(page.getByRole('heading', { name: 'Здесь нужен другой доступ.' })).toBeVisible()
  await page.goBack()
  await page.goBack()
  await expect(page).toHaveURL(`/search?q=${encodeURIComponent(word)}`)
  await expect(nothing(page)).toBeVisible({ timeout: 15_000 }) // two pages are asked for again before the question
  await expect(results(page)).toHaveCount(0)
})

// P5-S14, docs/02 §7.34
test('the arrows lead from the field through the results and back, Escape clears the field and then leaves', async ({
  page,
}) => {
  const { author, reader, teacher } = await createPeople()
  const word = uniqueWord()
  const { action, work, hackathon, team } = await addOneOfEach(word, { author, teacher }, 'school')
  await signIn(page, reader)
  await open(page, '/volunteer')
  await openSearch(page)
  await type(field(page), word)
  const link = (item: Item) => result(page, item).getByRole('link')
  await expect(link(team)).toBeVisible()
  for (const item of [action, work, hackathon, team]) {
    await page.keyboard.press('ArrowDown')
    await expect(link(item)).toBeFocused()
  }
  await page.keyboard.press('ArrowDown') // nothing comes after the last one
  await expect(link(team)).toBeFocused()
  for (const item of [hackathon, work, action]) {
    await page.keyboard.press('ArrowUp')
    await expect(link(item)).toBeFocused()
  }
  await page.keyboard.press('ArrowUp')
  await expect(field(page)).toBeFocused()

  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/projects/${work.id}$`))
  await page.goBack()
  await expect(link(work)).toBeVisible()

  await field(page).focus()
  await page.keyboard.press('ArrowDown')
  await expect(link(action)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(field(page)).toBeFocused()
  await expect(field(page)).toHaveValue(word)
  await page.keyboard.press('Escape')
  await expect(field(page)).toHaveValue('')
  await expect(results(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/volunteer$/)
})

// P5-S14
test('Enter searches without the pause, and puts the keyboard of a phone away', async ({ page, isMobile }) => {
  const { author, reader, teacher } = await createPeople()
  const work = await addWork(author, teacher)
  await signIn(page, reader)
  await page.clock.install()
  await openSearch(page)
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  await type(field(page), work.title)
  await page.keyboard.press('Enter')
  await expectFound(page, [work])
  await (isMobile ? expect(field(page)).not.toBeFocused() : expect(field(page)).toBeFocused())
})

// docs/01 §4.5
test('Ctrl or ⌘ and K open the search from a page, but never throw away what somebody is typing', async ({ page }) => {
  const { reader } = await createPeople()
  await signIn(page, reader)
  await open(page, '/home')
  await page.keyboard.press('Control+k')
  await expect(page).toHaveURL(/\/search$/)
  await expect(field(page)).toBeFocused()
  await page.keyboard.type('вода')
  await page.keyboard.press('Meta+k') // the whole text is chosen, so the next letters replace it
  await page.keyboard.type('снег')
  await expect(field(page)).toHaveValue('снег')

  await open(page, '/volunteer/new')
  const title = page.getByTestId('initiative-form-title')
  await type(title, 'Кормушки')
  await page.keyboard.press('Meta+k')
  await page.keyboard.type(' для птиц')
  await expect(title).toHaveValue('Кормушки для птиц')
  await expect(page).toHaveURL(/\/volunteer\/new$/)

  await open(page, '/me')
  await page.getByTestId('me-download-portfolio').click()
  const sheet = page.getByTestId('export-sheet')
  await expect(sheet).toBeVisible()
  await page.keyboard.press('Control+k')
  await page.keyboard.press('Meta+k')
  await sheet.getByTestId('export-cancel').click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect(page).toHaveURL(/\/me$/)
})

// P5-S14
test('one letter is not enough, and the search says so', async ({ page }) => {
  const { author, reader, teacher } = await createPeople()
  const work = await addWork(author, teacher, { title: 'Датчик ъы', visibility: 'school' })
  await signIn(page, reader)
  await openSearch(page)
  await type(field(page), 'ъ')
  await expect(page.getByText('Нужно хотя бы 2 символа.')).toBeVisible()
  await expect(field(page)).toHaveAccessibleDescription('Нужно хотя бы 2 символа.')
  await expect(results(page)).toHaveCount(0)
  await checkScreen(page)
  await field(page).press('End')
  await page.keyboard.type('ы')
  await expectFound(page, [work])
  await expect(page.getByText('Нужно хотя бы 2 символа.')).toHaveCount(0)
})

// P5-S14: «Russian and Kazakh text match»
test('Russian and Kazakh words are found in any case, by their first letters, and as they are pasted', async ({
  page,
}) => {
  const { reader, teacher } = await createPeople()
  const word = uniqueWord()
  const action = await addAction(teacher, `Қыстақтағы ӘҢГІМЕ ${word}`)
  await signIn(page, reader)
  await openSearch(page)
  const queries = [
    `қыстақтағы әңгіме ${word}`,
    `ӘҢГІ ${word.toUpperCase()}`,
    `${word.slice(0, 6)} қыст`, // in another order
    `Қыс\u00ADтақ\u00ADтағы ${word}`, // the soft hyphens of our own Kazakh screens
    `  ${word} \t `,
  ]
  for (const query of queries) {
    await field(page).clear()
    await expect(results(page)).toHaveCount(0)
    await type(field(page), query)
    await expectFound(page, [action])
  }
})

// §9.4 (a guest)
test('a guest signs in first, and then the search is open', async ({ page }) => {
  const { reader } = await createPeople()
  await page.goto('/search')
  await expect(page).toHaveURL(/\/login\?next=(\/|%2F)search$/)
  await signIn(page, reader, new URL(page.url()).search)
  await expect(page).toHaveURL('/search')
  await expect(field(page)).toBeFocused()
})

// P5-S14 · N9, docs/01 §12: numbers only
test('a search is counted once, without a word of it', async ({ page }) => {
  const { school, author, reader, teacher } = await createPeople()
  const word = uniqueWord()
  const work = await addWork(author, teacher, { title: `Датчик ${word}` })
  await signIn(page, reader)
  await open(page, '/volunteer')
  await openSearch(page)
  for (const typed of [word.slice(0, 5), word]) {
    await type(field(page), typed)
    await expect(page).toHaveURL(`/search?q=${encodeURIComponent(typed)}`)
    await expectFound(page, [work])
  }
  await result(page, work).getByRole('link').click()
  await expect(page.getByRole('heading', { name: work.title })).toBeVisible()
  await open(page, '/volunteer')
  await openSearch(page)
  const missing = uniqueWord()
  await type(field(page), missing)
  await expect(nothing(page)).toBeVisible()
  await pick(chip(page, 'teams'))
  await page.getByTestId('search-cancel').click()
  await expect(page).toHaveURL(/\/volunteer$/)

  await expect.poll(async () => (await countedSearches(school)).length).toBe(2)
  const counted = await countedSearches(school)
  expect(counted).toMatchObject([
    { props: { surface: 'global', filters_count: 0, results_bucket: '1-2', clicked: true } },
    { props: { surface: 'global', filters_count: 1, results_bucket: '0', clicked: false } },
  ])
  for (const words of [word.slice(0, 5), missing, work.id]) expect(JSON.stringify(counted)).not.toContain(words)
})

// In WebKit `page.route` sees nothing of a page that a service worker controls
test.describe('on a bad connection', () => {
  test.use({ serviceWorkers: 'block' })
  const isAction = (request: Request) => request.method() === 'POST' && Boolean(request.headers()['next-action'])

  // P5-S14, docs/01 §9.4
  test('a search that fails says so and keeps the words, and «Повторить» asks again', async ({ page }) => {
    const { author, reader, teacher } = await createPeople()
    const work = await addWork(author, teacher)
    await signIn(page, reader)
    await openSearch(page)
    await page.route('**/*', (route) => (isAction(route.request()) ? route.abort('connectionreset') : route.fallback()))
    await type(field(page), work.title)
    const failed = page.getByTestId('search-failed')
    await expect(failed).toContainText('Не получилось загрузить.')
    await expect(nothing(page)).toHaveCount(0) // nobody knows yet whether there is something
    await expect(field(page)).toHaveValue(work.title)
    await checkScreen(page)
    await checkAxe(page)
    await failed.getByRole('button', { name: 'Повторить' }).click()
    await expect(failed).toBeVisible()
    await page.unrouteAll()
    await failed.getByRole('button', { name: 'Повторить' }).click()
    await expectFound(page, [work])
    await expect(failed).toHaveCount(0)
  })

  test('without a connection the search says so at once, and finds as soon as it is back', async ({
    page,
    context,
  }) => {
    const { author, reader, teacher } = await createPeople()
    const work = await addWork(author, teacher)
    await signIn(page, reader)
    await openSearch(page)
    await context.setOffline(true)
    await type(field(page), work.title)
    await expect(page.getByTestId('search-failed')).toBeVisible()
    await context.setOffline(false)
    await expectFound(page, [work])
    await expect(page.getByTestId('search-failed')).toHaveCount(0)
  })

  // F5.1: a phone may wait for minutes for an answer that was lost on the way, and Next sends its actions one after another
  test('a search that nobody answers says so after ten seconds, and neither «Повторить» nor other words wait for it', async ({
    page,
  }) => {
    const { author, reader, teacher } = await createPeople()
    const [work, other] = await Promise.all([addWork(author, teacher), addWork(author, teacher)])
    await signIn(page, reader)
    await page.clock.install()
    await openSearch(page)
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
    let lost = 0
    await page.route('**/*', async (route) => {
      if (!isAction(route.request()) || lost-- <= 0) await route.fallback()
    })
    /** The question goes out after the pause, and its answer never comes */
    const searchInVain = async (words: string) => {
      lost = 1
      const asked = page.waitForRequest(isAction)
      await type(field(page), words)
      await page.clock.runFor(250)
      await asked
    }
    const failed = page.getByTestId('search-failed')

    await searchInVain(work.title)
    await page.clock.runFor(9_000)
    await expect(failed).toHaveCount(0)
    await page.clock.runFor(1_000)
    await expect(failed).toContainText('Не получилось загрузить.')
    await failed.getByRole('button', { name: 'Повторить' }).click()
    await expectFound(page, [work])

    await searchInVain(uniqueWord())
    await type(field(page), other.title)
    await page.clock.runFor(10_000)
    await expectFound(page, [other])
    await expect(failed).toHaveCount(0)
  })

  /** Holds the answer to every request for this address until it is let go */
  const hold = async (page: Page, address: string) => {
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route(address, async (route) => {
      await held
      await route.fallback()
    })
    return () => release()
  }

  // P5-S14: the pause after the last letter ends while the page of the work is on its way. For the router the new address
  // would be a newer step than the tap.
  test('a tap right after the last letter opens the result', async ({ page }) => {
    const { author, reader, teacher } = await createPeople()
    const word = uniqueWord()
    const work = await addWork(author, teacher, { title: `Датчик ${word}` })
    await signIn(page, reader)
    await page.clock.install()
    await openSearch(page)
    await type(field(page), word.slice(0, 5))
    await expectFound(page, [work])
    const release = await hold(page, `**/projects/${work.id}*`)
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
    await field(page).press('End')
    await page.keyboard.type(word.slice(5))
    await result(page, work).getByRole('link').click()
    await page.clock.runFor(500) // the page of the work takes longer than the search waits after a letter
    release()
    await page.clock.resume()
    await expect(page).toHaveURL(new RegExp(`/projects/${work.id}$`))
  })

  // The same pause: the feed must not come back under `/search?q=…`
  test('«Отмена» right after the last letter leaves the address of the search behind, too', async ({ page }) => {
    const { reader } = await createPeople()
    await signIn(page, reader)
    await open(page, '/volunteer')
    await page.clock.install()
    await openSearch(page)
    await page.reload() // the page before has to be asked for again
    await hydrated(page)
    const release = await hold(page, '**/volunteer*')
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
    await type(field(page), 'вода')
    await page.getByTestId('search-cancel').click()
    await page.clock.runFor(500)
    release()
    await page.clock.resume()
    await expect(page.getByRole('heading', { level: 1, name: 'Волонтёрство' })).toBeVisible()
    await expect(page).toHaveURL(/\/volunteer$/)
  })

  // P5-S17, docs/01 §9.4
  test('a file that does not come says so, and «Повторить» fetches it', async ({ page }) => {
    const { reader } = await createPeople()
    await signIn(page, reader)
    await open(page, '/me')
    await page.getByTestId('me-download-portfolio').click()
    await pick(page.getByTestId('export-format-xlsx'))
    await page.route('**/api/export/**', (route) => route.abort('connectionreset'))
    await page.getByTestId('export-download').click()
    await expect(page.getByTestId('export-error')).toContainText('Не получилось скачать файл.')
    await checkScreen(page)
    await checkAxe(page)

    await page.unrouteAll()
    const release = await hold(page, '**/api/export/**')
    const file = kept(page, () => page.getByTestId('export-retry').click())
    await expect(page.getByTestId('export-preparing')).toContainText('Готовим файл…')
    await expect(page.getByTestId('export-download')).toBeFocused() // «Повторить» has gone, the keyboard has not
    release()
    expect((await file).name).toMatch(/\.xlsx$/)
    await expect(page.getByTestId('toast')).toContainText('Файл скачан')
    await noSheet(page)
  })

  // P5-S14: «an older answer never wins»
  test('an answer that comes late never replaces what was typed last', async ({ page }) => {
    const { author, reader, teacher } = await createPeople()
    const word = uniqueWord()
    const [, last] = await Promise.all([
      addWork(author, teacher, { title: `Датчик ${word}` }),
      addWork(author, teacher, { title: `Робот ${word}` }),
    ])
    await signIn(page, reader)
    await openSearch(page)
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    let asked = 0
    await page.route('**/*', async (route) => {
      if (isAction(route.request()) && ++asked === 1) await held
      await route.fallback()
    })
    // Every row that has ever stood in the list
    await page.evaluate(() => {
      const shown = ((window as { shown?: Set<string> }).shown = new Set())
      new MutationObserver(() => {
        for (const row of document.querySelectorAll<HTMLElement>('[data-testid="search-result"]'))
          shown.add(row.dataset.id!)
      }).observe(document.body, { childList: true, subtree: true })
    })
    const first = page.waitForRequest(isAction)
    await type(field(page), `датчик ${word}`)
    await first
    await type(field(page), `робот ${word}`)
    await expect(page).toHaveURL(new RegExp(encodeURIComponent('робот'))) // it is what is searched for now
    release()
    await expectFound(page, [last])
    expect(await page.evaluate(() => [...(window as { shown?: Set<string> }).shown!])).toEqual([last.id])
    await field(page).clear()
    await expect(recent(page)).toHaveText([`робот ${word}`])
  })
})

// The own profile --------------------------------------------------------------------------------------------------

const noSheet = (page: Page) => expect(page.locator('dialog[open]')).toHaveCount(0)
const sheet = (page: Page) => page.getByTestId('me-sheet')
const closeSheet = async (page: Page) => {
  await sheet(page).getByRole('button', { name: 'Закрыть' }).click()
  await noSheet(page)
}
const views = (page: Page) => page.getByTestId('profile-views-row')
/** «27 дек.» */
const today = () =>
  new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'Asia/Almaty' }).format(new Date())

// P5-S17, §9.3 item 3 · US-PRIV-05, N9
test('a student reads which university has opened the profile and when, and nobody else learns it', async ({
  page,
  browser,
}) => {
  test.slow() // two people take turns
  const { author, reader } = await createPeople()
  const officer = await createOfficer()
  await setProfile(author, { committee_visible: true })
  await signIn(page, author)
  await open(page, '/me')
  await page.getByTestId('me-row-profile-views').click()
  await expect(page).toHaveURL('/me?sheet=profile-views')
  await expect(page.getByTestId('profile-views-empty')).toContainText('Пока никто не смотрел.')
  await checkScreen(page)
  await checkAxe(page)
  await closeSheet(page)
  await expect(page).toHaveURL(/\/me$/)

  const visitor = await signInAs(browser, officer, '/search')
  await type(field(visitor), author.firstName)
  await result(visitor, author).getByRole('link').click()
  await expect(visitor.getByTestId('portfolio')).toBeVisible()
  await visitor.close()

  await page.getByTestId('me-row-profile-views').click()
  await expect(views(page)).toHaveText([`${officer.institution} · ${today()}`])
  await checkScreen(page)
  // The page of a student is closed to an admin, but the data are not
  const admin = await clientFor(account('admin@qadam.test'))
  expect((await admin.rpc('committee_student_detail', { p_student_id: author.id })).error).toBeNull()
  await page.reload()
  await expect(views(page)).toHaveText([/^Администратор \S+ · /, `${officer.institution} · ${today()}`])

  // The sheet by its address, with nothing behind it to go back to
  const next = await signInAs(browser, reader, '/me?sheet=profile-views')
  await expect(next.getByTestId('profile-views-empty')).toBeVisible()
  await closeSheet(next)
  await expect(next).toHaveURL(/\/me$/)
  await next.close()
})

// P5-S19 · ROLE4, D1, N9
test('what a student sees of the own portfolio is what a committee sees, without marks and without a trace', async ({
  page,
  browser,
}) => {
  test.slow() // two people, and works with files
  const [author, friend, teacher, officer] = await Promise.all([
    joinBinom(),
    joinBinom(), // closed to committees
    joinBinom({ role: 'teacher' }),
    createOfficer(),
  ])
  await setProfile(author, { skills: ['химия'], interests: ['экология'], bio: 'Люблю реки.', committee_visible: true })
  const comment = `Хорошо ${uniqueWord()}`
  /** The later the day, the higher in the list */
  const about = (name: string, day: number) => ({
    reviewed_at: `2026-06-0${day}T09:00:00Z`,
    files: [`${name}.pdf`],
    links: [{ url: `https://github.com/qadam/${name}`, label: 'github.com', kind: 'repo' }],
  })
  const together = async (columns: Parameters<typeof addReviewed>[2]) =>
    shareWork(await addReviewed(friend, teacher, columns), friend, [author])
  await Promise.all([
    addReviewed(author, teacher, {
      ...about('river', 4),
      type: 'research',
      visibility: 'public',
      defended_at: '2026-05-20',
      comment,
    }),
    addReviewed(author, teacher, about('garden', 3)), // for the school: the files, but not the links
    together({ ...about('bridge', 2), visibility: 'public' }), // what everybody gets: no name of a file
    together(about('tower', 1)), // for the school, by somebody who is closed to committees: nothing but the card
    addWork(author, teacher, { title: 'Только для меня', visibility: 'private' }),
    addWork(author, teacher, { title: 'Ещё не проверена', status: 'submitted' }),
    addCertificate(author, { title: 'Лучший доклад', grade: 5 }),
    addCertificate(author, { title: 'По ошибке', status: 'revoked' }),
    takePart(author, teacher),
  ])

  await signIn(page, author)
  await openMe(page)
  await page.getByTestId('me-row-committee-preview').click()
  await expect(page).toHaveURL('/me?sheet=committee-preview')
  const preview = page.getByTestId('committee-preview')
  await expect(preview).toBeVisible()
  await expect(page.getByTestId('committee-preview-notice')).toHaveText('Так твой профиль видит приёмная комиссия.')
  await checkScreen(page)
  await checkAxe(page)
  expect(await viewsOf(author, officer)).toBe(0)

  const visitor = await signInAs(browser, officer, `/committee/students/${author.id}`)
  const portfolio = visitor.getByTestId('portfolio')
  await expect(portfolio).toBeVisible()
  expect(await viewsOf(author, officer)).toBe(1)

  const told = async (root: Locator) => {
    const all = await root.getByTestId(/^portfolio-(legal-name|work|file|certificate|hours|hours-row)$/).allInnerTexts()
    // The button that phase 7 gives a committee (P7-S2) is no part of what it sees
    return all.map((text) =>
      text
        .replaceAll(/\s+/g, ' ')
        .replace(/ Проверить грамоту «.+»$/, '')
        .trim(),
    )
  }
  expect(await told(preview)).toEqual(await told(portfolio))
  for (const root of [preview, portfolio]) {
    await expect(root.getByTestId('portfolio-work')).toHaveCount(4)
    await expect(root.getByTestId('portfolio-file')).toHaveCount(3)
    await expect(root.getByTestId('portfolio-certificate')).toHaveCount(2)
    await expect(root.getByTestId('portfolio-hours')).toContainText('3 ч · 1 акция')
    for (const words of ['Люблю реки.', 'химия', 'экология', 'river.pdf', 'garden.pdf'])
      await expect(root).toContainText(words)
    const absent = ['Только для меня', 'Ещё не проверена', 'По ошибке', comment, author.email]
    for (const words of [...absent, 'qadam/garden', 'bridge.pdf', 'tower']) await expect(root).not.toContainText(words)
    await expect(root.getByTestId('work-mark')).toHaveCount(0)
  }
  await visitor.close()
})

// §6.2.11 (`committee_visible` is false) · N9
test('a student whom committees cannot see is told so, and where to change it', async ({ page, browser }) => {
  const { school, author } = await createPeople()
  const HIDDEN = 'Сейчас комиссии тебя не видят. Включить показ можно в настройках.'
  // Open, but the school has not confirmed them: no committee finds them either
  const waiting = await join(school, { waits: true })
  await setProfile(waiting, { committee_visible: true })
  const other = await signInAs(browser, waiting, '/me?sheet=committee-preview')
  await expect(other.getByTestId('committee-preview-notice')).toContainText(HIDDEN)
  await other.close()

  await signIn(page, author)
  await open(page, '/me?sheet=committee-preview')
  const notice = page.getByTestId('committee-preview-notice')
  await expect(notice).toContainText(HIDDEN)
  await expect(page.getByTestId('committee-preview')).toContainText('Пока показывать нечего.')
  await checkScreen(page)
  await checkAxe(page)
  await notice.getByRole('link', { name: 'Открыть настройки' }).click()
  await expect(page).toHaveURL('/me/settings?section=privacy')
  await expect(page.getByTestId('settings-committee-toggle')).not.toBeChecked()
})

// §6.2.11 · US-PRIV-05
test('both sheets open from the privacy settings, too, and their button and Back lead there again', async ({
  page,
}) => {
  const { author } = await createPeople()
  await signIn(page, author)
  await open(page, '/me/settings?section=privacy')
  for (const [row, name, leave] of [
    ['settings-committee-preview', 'committee-preview', closeSheet],
    ['settings-profile-views', 'profile-views', (page: Page) => page.goBack()],
  ] as const) {
    await page.getByTestId(row).click()
    await expect(page).toHaveURL(`/me?sheet=${name}`)
    await expect(sheet(page)).toBeVisible()
    await leave(page)
    await noSheet(page)
    await expect(page).toHaveURL('/me/settings?section=privacy')
    await expect(page.getByTestId(row)).toBeVisible()
    // docs/02 §9: the keyboard goes on where it was, if the browser can tell which entry of its history this is
    const tells = await page.evaluate(() => 'navigation' in window)
    if (tells) await expect(page.getByTestId(row).getByRole('link')).toBeFocused()
  }
})

// P5-S19, §9.3 item 3 · N5: committees see nobody below grade 9
test('up to grade 8 there is nothing about committees, neither in the profile nor in the settings', async ({
  page,
}) => {
  const { school } = await createPeople()
  await signIn(page, await join(school, { grade: 8 }))
  await open(page, '/me')
  await expect(page.getByTestId('me-download-portfolio')).toBeVisible()
  await expect(page.getByTestId('me-certificates-row')).toBeVisible()
  await expect(page.getByTestId(/^me-row-/)).toHaveCount(0)
  for (const name of ['committee-preview', 'profile-views']) {
    await open(page, `/me?sheet=${name}`)
    await expect(page.getByTestId('me-hero')).toBeVisible()
    await noSheet(page)
  }
  await open(page, '/me/settings?section=privacy')
  await expect(page.getByTestId('settings-privacy')).toBeVisible()
  await expect(page.getByTestId(/^settings-(committee-|profile-views)/)).toHaveCount(0)
})

// The portfolio to take along --------------------------------------------------------------------------------------

/** What has been proven, and what must not get into a file: marks, comments, drafts and what has been taken back */
const arrangePortfolio = async () => {
  const { author, teacher } = await createPeople()
  const comment = `Хорошо ${uniqueWord()}`
  const june = (day: number) => `2026-06-0${day}T09:00:00Z`
  const defended = { subject: 'chemistry', defended_at: '2026-05-20', reviewed_at: june(2) }
  const [research, own, sent, award, revoked, action] = await Promise.all([
    addReviewed(author, teacher, { type: 'research', comment, ...defended }),
    addWork(author, teacher, { title: `Для себя ${uniqueWord()}`, visibility: 'private', reviewed_at: june(1) }),
    addWork(author, teacher, { title: `Не проверена ${uniqueWord()}`, status: 'submitted' }),
    addCertificate(author, { grade: 5, issued_at: june(3) }),
    addCertificate(author, { status: 'revoked' }),
    takePart(author, teacher),
  ])
  const absent = [sent.title, revoked.title, revoked.code, comment, author.email]
  return { author, research, own, award, action, absent }
}
const exportSheet = (page: Page) => page.getByTestId('export-sheet')

// P5-S17, §9.4 · FLOW4, D1
test('a student takes the own portfolio along as a PDF, without marks and without comments', async ({ page }) => {
  const { author, research, own, award, action, absent } = await arrangePortfolio()
  await signIn(page, author)
  await openMe(page)
  await page.getByTestId('me-download-portfolio').click()
  await expect(exportSheet(page)).toContainText('Моё портфолио')
  await expect(page.getByTestId('export-format-pdf')).toBeChecked()
  await checkScreen(page)
  await checkAxe(page)
  const { name, bytes } = await kept(page, () => page.getByTestId('export-download').click())
  await expect(page.getByTestId('toast')).toContainText('Файл скачан')
  await noSheet(page)
  expect(name).toMatch(/^Портфолио-\d{4}-\d\d-\d\d\.pdf$/)

  const pdf = await readPdf(bytes)
  for (const words of [
    legalName(author),
    'В этом учебном году: 3 ч · Всего: 3 ч',
    action.title,
    research.title,
    'Ресерч · Химия · Проверено 2 июня 2026 г. · Защищено',
    own.title,
    'Проект · Физика · Проверено 1 июня 2026 г.',
    award.title,
    `Награда · 3 июня 2026 г. · ${award.code}`,
    `/verify/${award.code}`,
    'Стр. 1 из 1',
  ])
    expect(pdf.pagesWith(words), words).toEqual([1])
  // «Выгружено: …» stands in the files of a committee
  for (const words of [...absent, 'Оценка', 'Выгружено']) expect(pdf.pagesWith(words), words).toEqual([])
  expect(pdf.about).not.toContain(author.lastName)
})

// P5-S17 · FLOW4
test('as a spreadsheet the portfolio has a sheet each for the hours, the works and the certificates', async ({
  page,
}) => {
  const { author, research, own, award, action } = await arrangePortfolio()
  await signIn(page, author)
  await openMe(page)
  await page.getByTestId('me-download-portfolio').click()
  await pick(page.getByTestId('export-format-xlsx'))
  const { name, bytes } = await kept(page, () => page.getByTestId('export-download').click())
  expect(name).toMatch(/^Портфолио-\d{4}-\d\d-\d\d\.xlsx$/)
  /** A day of Almaty as a spreadsheet counts it, from the end of 1899 */
  const day = (moment: string) =>
    Date.parse(new Date(Date.parse(moment) + 5 * 3_600_000).toISOString().slice(0, 10)) / 86_400_000 + 25_569
  /** Where anybody checks it; with the code of an award that the action has brought, whichever it is */
  const check = (code: string) => expect.stringMatching(new RegExp(`/verify/${code}$`))
  const anyCode = 'QDM-[0-9A-Z]{4}-[0-9A-Z]{4}'
  // Whole rows, so that nothing else can stand in them: no mark, no comment, nothing unproven or taken back
  expect(readXlsx(bytes).map(({ name, rows }) => ({ name, rows }))).toEqual([
    {
      name: 'Волонтёрские часы',
      rows: [
        ['Название', 'Дата', 'Часы'],
        ['В этом учебном году: 3 ч'],
        ['Всего: 3 ч'],
        [action.title, day(action.ends_at), 3],
      ],
    },
    {
      name: 'Проверенные работы',
      rows: [
        ['Название', 'Тип', 'Предмет', 'Дата', 'Защищено'],
        [research.title, 'Ресерч', 'Химия', day('2026-06-02T09:00:00Z'), day('2026-05-20')],
        [own.title, 'Проект', 'Физика', day('2026-06-01T09:00:00Z')],
      ],
    },
    {
      name: 'Грамоты',
      rows: [
        ['Название', 'Вид', 'Дата', 'Код', 'Ссылка для проверки'],
        [action.title, 'Волонтёрские часы', expect.any(Number), expect.stringMatching(anyCode), check(anyCode)],
        [award.title, 'Награда', day('2026-06-03T09:00:00Z'), award.code, check(award.code)],
      ],
    },
  ])
})

/** The file as the link of the sheet gets it */
const askForFile = (page: Page, format: string) => page.request.get(`/api/export/portfolio?format=${format}`)

// P5-S17
test('a student who has nothing yet gets a file that says so', async ({ page }) => {
  const { reader } = await createPeople()
  await signIn(page, reader)
  const pdf = await readPdf(await (await askForFile(page, 'pdf')).body())
  for (const words of [legalName(reader), 'В этом учебном году: 0 ч · Всего: 0 ч', 'Пока нет записей.'])
    expect(pdf.pagesWith(words), words).toEqual([1])
  const [hours, works, certificates] = readXlsx(await (await askForFile(page, 'xlsx')).body())
  expect(hours!.rows.slice(1)).toEqual([['В этом учебном году: 0 ч'], ['Всего: 0 ч']])
  for (const { rows } of [works!, certificates!]) expect(rows.slice(1)).toEqual([['Пока нет записей.']])
})

// P5-S17, §5.4 · N9
test('nobody but a student gets a portfolio of their own, and no cache keeps the file', async ({ page, browser }) => {
  const { reader, teacher } = await createPeople()
  expect((await askForFile(page, 'pdf')).status()).toBe(401)
  await signIn(page, reader)
  for (const [format, type] of [
    ['pdf', 'application/pdf'],
    ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ] as const) {
    const answer = await askForFile(page, format)
    expect(answer.status()).toBe(200)
    expect(answer.headers()).toMatchObject({
      'content-type': type,
      'cache-control': 'private, no-store',
      'x-robots-tag': expect.stringContaining('noindex'),
    })
  }
  for (const format of ['csv', '']) expect((await askForFile(page, format)).status()).toBe(400)
  const staff = await browser.newPage()
  await signIn(staff, teacher)
  expect((await askForFile(staff, 'pdf')).status()).toBe(403)
  await staff.close()
})

// The certificates -------------------------------------------------------------------------------------------------

const cards = (page: Page) => page.getByTestId('certificate-card')
const cardOf = (page: Page, { title }: { title: string }) => cards(page).filter({ hasText: title })
/** Everything that the server says about them, shown or not */
const answerOf = async (page: Page) => (await page.request.get('/me/certificates')).text()
const tab = (page: Page, segment: string) => page.getByTestId(`certificates-segment-${segment}`)
/** «Твоя первая грамота!» has been there already */
const celebrated = (page: Page) =>
  page.addInitScript(() => localStorage.setItem('qadam:celebrated:first_certificate', '1'))

// P5-S20, §6.2.12 · F4.1
test('the certificates stand by kind, the newest first, and the address keeps the choice', async ({ page }) => {
  const { author } = await createPeople()
  const kinds = ['participation', 'volunteer_hours', 'project_defense', 'hackathon', 'award'] as const
  const [participation, hours, defence, hackathon, award] = await Promise.all(
    kinds.map((kind, i) => addCertificate(author, { kind, issued_at: `2026-0${i + 1}-15T09:00:00Z` })),
  )
  await celebrated(page)
  await signIn(page, author)
  await openMe(page)
  await expect(page.getByTestId('me-certificates-row')).toContainText('Грамоты · 5')
  await page.getByTestId('me-certificates-row').click()
  const expectCards = async (all: ({ title: string } | undefined)[]) => {
    await expect(cards(page)).toHaveCount(all.length)
    for (const [i, one] of all.entries()) await expect(cards(page).nth(i)).toContainText(one!.title)
  }
  await expectCards([award, hackathon, defence, hours, participation])
  await checkScreen(page)
  await checkAxe(page)

  await tab(page, 'volunteering').click()
  await expectCards([hours, participation])
  await expect(page).toHaveURL('/me/certificates?seg=volunteering')
  await page.keyboard.press('ArrowRight')
  await expect(tab(page, 'projects')).toBeFocused()
  await expect(tab(page, 'projects')).toHaveAttribute('aria-selected', 'true')
  await expectCards([defence])
  await tab(page, 'hackathons').click()
  await expectCards([hackathon])
  await page.reload()
  await hydrated(page)
  await expectCards([hackathon])
  // An award is neither of these, so it stands only here
  await tab(page, 'all').click()
  await expect(page).toHaveURL('/me/certificates')
  await expectCards([award, hackathon, defence, hours, participation])
})

// P5-S20, §6.2.12 · D1
test('the sheet of a certificate says what it is for, when, by whom and with which code, but no mark', async ({
  page,
}) => {
  const { author } = await createPeople()
  const issued = { issued_at: '2026-03-05T09:00:00Z', snapshot: issuedBy('Школа BINOM', 'Экоклуб') }
  const all = await Promise.all(
    (
      [
        ['Грамота за участие', { kind: 'participation' }],
        ['Грамота за волонтёрские часы', { kind: 'volunteer_hours', hours: 2.5 }],
        ['Грамота за защиту проекта', { kind: 'project_defense', grade: 5 }],
        ['Грамота за хакатон', { kind: 'hackathon' }],
        ['Награда', { kind: 'award' }],
      ] as const
    ).map(async ([heading, columns]) => ({ heading, ...(await addCertificate(author, { ...columns, ...issued })) })),
  )
  await celebrated(page)
  await signIn(page, author)
  await open(page, '/me/certificates')
  const sheet = page.getByTestId('certificate-sheet')
  for (const { heading, title, code } of all) {
    await cardOf(page, { title }).click()
    await expect(sheet.getByRole('heading', { name: heading })).toBeVisible()
    await expect(sheet).toContainText(heading === 'Грамота за волонтёрские часы' ? `${title} · 2,5 ч` : title)
    await expect(sheet).toContainText('Выдана 5 марта 2026 г.')
    await expect(sheet.getByTestId('certificate-issuers').getByRole('listitem')).toHaveText(['Школа BINOM', 'Экоклуб'])
    await expect(sheet).toContainText(code)
    await expect(sheet).toContainText('Действителен')
    await expect(sheet).toContainText('Подтверждено: Школа BINOM')
    await expect(sheet).not.toContainText(/оценка/i)
    if (heading === 'Грамота за защиту проекта') {
      await checkScreen(page)
      await checkAxe(page)
    }
    await sheet.getByRole('button', { name: 'Закрыть' }).click()
    await noSheet(page)
  }
  const answer = await answerOf(page)
  for (const { title } of all) expect(answer).toContain(title)
  expect(answer).not.toContain(SIGNATORY)
  await page.context().addCookies([{ name: 'NEXT_LOCALE', value: 'kk', url: BASE_URL }])
  await page.reload()
  await hydrated(page)
  await cardOf(page, all[4]!).click()
  await expect(sheet.getByTestId('certificate-issuers')).toContainText('Школа BINOM (kk)')
})

// P5-S20, P3-S21 · F4.1
test('a certificate that was taken back says so and is no reason to celebrate; the first valid one is, once', async ({
  page,
}) => {
  const { author } = await createPeople()
  const reason = `Не тот человек ${uniqueWord()}`
  const taken = await addCertificate(author, {
    status: 'revoked',
    revoke_reason: reason,
    snapshot: issuedBy('Школа BINOM'),
  })
  await signIn(page, author)
  await open(page, '/me/certificates')
  const party = page.getByTestId('first-certificate')
  await expect(cardOf(page, taken)).toContainText('Отозван')
  await cardOf(page, taken).click()
  const sheet = page.getByTestId('certificate-sheet')
  await expect(sheet).toContainText('Эта грамота больше не действует. О причине можно спросить в школе.')
  await expect(sheet).not.toContainText('Подтверждено')
  const answer = await answerOf(page)
  expect(answer).toContain(taken.title)
  expect(answer).not.toContain(reason)
  await checkScreen(page)
  await checkAxe(page)
  await sheet.getByRole('button', { name: 'Закрыть' }).click()
  await noSheet(page)
  await expect(party).toHaveCount(0)
  await tab(page, 'projects').click()
  await expect(page.getByTestId('certificates-segment-empty')).toHaveText('В этом разделе пока пусто.')

  const first = await addCertificate(author)
  await open(page, '/me/certificates')
  await expect(party).toContainText('Твоя первая грамота!')
  await checkScreen(page)
  await party.getByRole('button', { name: 'Открыть' }).click()
  await expect(party).toHaveCount(0)
  await expect(cards(page)).toHaveCount(2)
  await page.reload()
  await hydrated(page)
  await cardOf(page, first).click() // what the celebration would cover
  await expect(sheet).toContainText(first.code)
  await expect(party).toHaveCount(0)
})

// §6.2.12: certificates belong to students
test('a teacher who opens the address of the certificates lands on the own profile', async ({ page }) => {
  const { teacher } = await createPeople()
  await signIn(page, teacher)
  await page.goto('/me/certificates')
  await expect(page).toHaveURL(/\/me$/)
  await expect(page.getByTestId('me-hero')).toBeVisible()
  // Nothing of a student's portfolio is there, either
  for (const row of ['me-certificates-row', 'me-download-portfolio', /^me-row-/])
    await expect(page.getByTestId(row)).toHaveCount(0)
})

// The people of the demo -------------------------------------------------------------------------------------------

// §9.3 item 3, §9.4: what the pilot school will be shown; nothing is written
test('with the seed, a student, a teacher and a committee find what the demo names', async ({ browser }) => {
  test.slow() // three people, one after another
  const RIVER = '50000000-0000-4000-a000-000000000001'
  const ARU = '10000000-0000-4000-a000-000000000005'
  const search = async (email: string, words: string) => {
    const page = await signInAs(browser, account(email), '/search')
    await type(field(page), words)
    return page
  }
  const works = (page: Page) => page.getByTestId('search-group-works')
  const people = (page: Page) => page.getByTestId('search-group-profiles')

  const student = await search('aru@binom.test', 'Есиль')
  await expect(works(student)).toContainText('Качество воды в реке Есиль')
  await expect(result(student, { id: RIVER }).getByRole('link')).toHaveAttribute('href', `/projects/${RIVER}`)
  await type(field(student), 'Тимур')
  await expect(student).toHaveURL(new RegExp(encodeURIComponent('Тимур')))
  await expect(student.getByTestId('search').locator('[aria-busy]')).toHaveCount(0) // the answer is there
  await expect(people(student)).toHaveCount(0)
  await student.close()

  const teacher = await search('g.serikovna@binom.test', 'Тимур')
  await expect(people(teacher)).toContainText('Тимур К.')
  await type(field(teacher), 'Есиль')
  await expect(result(teacher, { id: RIVER }).getByRole('link')).toHaveAttribute('href', `/teacher/reviews/${RIVER}`)
  await teacher.close()

  // Not opened: that would stand in her «Кто смотрел мой профиль»
  const committee = await search('admissions@demo-university.test', 'Аружан')
  await expect(result(committee, { id: ARU }).getByRole('link')).toHaveAttribute('href', `/committee/students/${ARU}`)
  await committee.close()
})
