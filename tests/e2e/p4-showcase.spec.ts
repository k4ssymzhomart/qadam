import { randomUUID } from 'node:crypto'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { createParticipant, type Participant } from './fixtures/attendance'
import { signIn } from './fixtures/sign-in'
import { createStudent, dropWaiting, service } from './fixtures/users'
import { createWork, dropWorks, savedAs } from './fixtures/works'
import { hydrated, overflows, smallTargets, squeezed } from './helpers'

// P4-S17…S19 · ROLE1, N5, N6, N9: what the schools show to everybody (§9.4). The seeded works, actions and the hackathon
// are only read here. Other specs publish at the same time and the showcase begins with six works, so a card is looked for
// by its title and taken by its id.
test.afterEach(dropWorks)
test.afterEach(dropWaiting)

const WATER = { id: '50000000-0000-4000-a000-000000000001', title: 'Качество воды в реке Есиль' }
const CITY_MAP = { id: '50000000-0000-4000-a000-000000000006', title: 'Карта доступной среды Астаны' }
/** For the school only; the next ones are sent, returned, a draft */
const GREENHOUSE = { id: '50000000-0000-4000-a000-000000000002', title: 'Умная теплица' }
const NOT_PUBLIC = [2, 3, 4, 5].map((n) => `50000000-0000-4000-a000-00000000000${n}`)
const MARATHON = { id: '20000000-0000-4000-a000-000000000002', title: 'Онлайн-марафон чтения для младших классов' }
const HACKATHON = { id: '40000000-0000-4000-a000-000000000001', title: 'BINOM × BI Group Smart City Hack' }

const checkScreen = async (page: Page) => {
  expect(await overflows(page)).toEqual([])
  expect(await smallTargets(page)).toEqual([])
  expect(await squeezed(page)).toEqual([])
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
const searchFor = (title: string) => `/explore?q=${encodeURIComponent(title)}`
const card = (page: Page, kind: 'work' | 'event' | 'hackathon', id: string) =>
  page.locator(`[data-testid="${kind}-card"][data-id="${id}"]`)
const idsIn = (list: Locator) =>
  list.getByTestId('work-card').evaluateAll((cards) => cards.map((card) => (card as HTMLElement).dataset.id))
/** Everything the server sends for this address, the data for React included, and not only what is drawn */
const source = async (page: Page, path: string) => {
  const response = await page.request.get(path)
  const html = await response.text()
  return { status: response.status(), has: (words: readonly string[]) => words.filter((word) => html.includes(word)) }
}

test('works signed as their authors wish, and a way to an account', async ({ page }) => {
  await open(page, '/explore')
  await expect(page.getByTestId('explore-works').getByTestId('work-card').first()).toBeVisible()
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  const signup = new URL((await page.getByTestId('explore-band-signup').getAttribute('href'))!, page.url())
  expect(signup.pathname).toBe('/signup')
  expect(Object.fromEntries(signup.searchParams)).toEqual({ role: 'student', src: 'showcase' })
  await checkScreen(page)

  for (const [{ id, title }, author] of [
    [WATER, 'Star-9'],
    [CITY_MAP, 'Автор скрыт'],
  ] as const) {
    await open(page, searchFor(title))
    await expect(card(page, 'work', id).getByTestId('work-card-author')).toContainText(author)
  }
})

// The placeholders come after 300 ms and take no place before: the footer stood on the screen and jumped out of it
test('the footer begins below the first screen, while the list loads and when it is short', async ({
  browser,
  page,
}) => {
  const footerAt = async (page: Page) => (await page.locator('footer').boundingBox())!.y
  const { height } = page.viewportSize()!
  const loading = await browser.newContext({ javaScriptEnabled: false, viewport: page.viewportSize() })
  const first = await loading.newPage()
  await first.goto('/explore')
  expect(await footerAt(first)).toBeGreaterThanOrEqual(height)
  await loading.close()

  await open(page, searchFor('zzz'))
  await expect(page.getByTestId('work-card')).toHaveCount(0)
  expect(await footerAt(page)).toBeGreaterThanOrEqual(height)
})

// docs/02 §5.7: two lines of a title, three of a hackathon's. In Safari the last one ended after its first letter
test('a long title is cut at the end of its last line', async ({ page }) => {
  await open(page, '/explore')
  for (const kind of ['work', 'event', 'hackathon'] as const) {
    const title = page.getByTestId(`${kind}-card`).first().locator('[class*="line-clamp-"]')
    await expect(title).toBeVisible()
    const filled = await title.evaluate((title) => {
      title.textContent = 'Исследование энергоэффективности и теплоизоляции учебных корпусов и общежитий города'
      const words = document.createRange()
      words.selectNodeContents(title)
      const box = title.getBoundingClientRect()
      // The lines after the cut have their places too, below the box
      const seen = [...words.getClientRects()].filter(({ top }) => top < box.bottom - 1)
      const last = Math.max(...seen.map(({ top }) => top))
      const end = Math.max(...seen.filter(({ top }) => top > last - 1).map(({ right }) => right))
      return (end - box.left) / box.width
    })
    expect(filled, kind).toBeGreaterThan(0.6)
  }
})

test('the last lines of the actions in a row stand level, however long the titles are', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, '/explore')
  const cards = page.getByTestId('initiative-card')
  await expect(cards.first()).toBeVisible()
  const under = await cards.evaluateAll((cards) =>
    cards.map((card) => {
      const [box, last] = [card, card.lastElementChild!].map((element) => element.getBoundingClientRect().bottom)
      return Math.round(box! - last!)
    }),
  )
  expect(under.length).toBeGreaterThan(1)
  expect(new Set(under).size, String(under)).toBe(1)
})

test('a research and what a guest reads of it', async ({ page }) => {
  await open(page, searchFor(WATER.title))
  await page.getByTestId('explore-chip-projects').click()
  await expect(page.getByTestId('explore-nothing-found')).toBeVisible()
  await page.getByTestId('explore-chip-research').click()
  await expect.poll(() => idsIn(page.getByTestId('explore-works'))).toEqual([WATER.id])
  await expect(page).toHaveURL(/[?&]chip=research/)
  await card(page, 'work', WATER.id).getByRole('link', { name: WATER.title }).click()
  await expect(page).toHaveURL(new RegExp(`/explore/works/${WATER.id}$`))

  const shown = page.getByTestId('public-work')
  await expect(shown.getByRole('heading', { name: WATER.title, level: 1 })).toBeVisible()
  await expect(shown.getByTestId('public-work-author')).toHaveText('Star-9')
  await expect(shown.getByText(/^Проверено/)).toBeVisible()
  await expect(shown.getByTestId('public-work-file')).toHaveCount(1)
  await expect(shown.getByTestId('public-work-file')).toContainText('Файл 1 · PDF')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  await checkScreen(page)

  // Neither the name of the file, nor the mark, nor the words and the name of the teacher
  const { status, has } = await source(page, `/explore/works/${WATER.id}`)
  expect(status).toBe(200)
  expect(has(['Файл 1 · PDF', 'Отчёт', 'Оценка 5', 'Отличная методика', 'Гульнара'])).toEqual(['Файл 1 · PDF'])
})

test('what is not public has no page', async ({ page }) => {
  const hidden = await createWork({ status: 'reviewed', visibility: 'public', is_hidden: true })
  const unread = await createWork({ status: 'submitted', visibility: 'public' })
  await open(page, `/explore/works/${GREENHOUSE.id}`)
  await expect(page.getByRole('heading', { name: 'Работа недоступна' })).toBeVisible()
  await expect(page.locator('body')).not.toContainText(GREENHOUSE.title)
  await checkScreen(page)

  const titles = [GREENHOUSE, hidden, unread].map(({ title }) => title)
  for (const id of [...NOT_PUBLIC, hidden.id, unread.id, randomUUID(), 'abc']) {
    const { status, has } = await source(page, `/explore/works/${id}`)
    expect(status, id).toBe(404)
    expect(has(['Работа недоступна', ...titles]), id).toEqual(['Работа недоступна'])
  }
  for (const { id, title } of [GREENHOUSE, hidden, unread]) {
    const { status, has } = await source(page, searchFor(title))
    expect(status).toBe(200)
    expect(has([id])).toEqual([])
  }
})

test('from a public action to the sign-up, which knows where to come back to', async ({ page }) => {
  await open(page, searchFor(MARATHON.title))
  await page.getByTestId('explore-chip-volunteering').click()
  await expect(page).toHaveURL(/[?&]chip=volunteering/)
  await card(page, 'event', MARATHON.id).getByRole('link', { name: MARATHON.title }).click()
  await expect(page.locator(`[data-testid="public-initiative"][data-id="${MARATHON.id}"]`)).toBeVisible()
  await checkScreen(page)

  await page.getByTestId('public-initiative-join').click()
  await expect(page).toHaveURL(/\/signup\?/)
  const { pathname, searchParams } = new URL(page.url())
  expect(pathname).toBe('/signup')
  expect(Object.fromEntries(searchParams)).toEqual({
    role: 'student',
    src: 'showcase',
    next: `/volunteer/${MARATHON.id}`,
  })
})

test('the search looks through the whole showcase and stays in the address', async ({ page }) => {
  const works = page.getByTestId('explore-works')
  const field = page.getByTestId('explore-search')
  await open(page, '/explore')
  await type(field, 'ў') // no title has this letter: nothing is searched for yet
  await expect(page.getByText('Введи хотя бы 2 символа.')).toBeVisible()
  await expect(works.getByTestId('work-card').first()).toBeVisible()

  // Without a search the newer map stands before the river, wherever the works of others have moved the two
  const isFound = async () => {
    const ids = await idsIn(works)
    return { river: ids.includes(WATER.id), map: ids.includes(CITY_MAP.id) }
  }
  await type(field, 'вод')
  await expect.poll(isFound).toEqual({ river: true, map: false })
  await expect(card(page, 'event', MARATHON.id)).toHaveCount(0)
  await expect(card(page, 'hackathon', HACKATHON.id)).toHaveCount(0)
  expect(new URL(page.url()).searchParams.get('q')).toBe('вод')
  await page.reload()
  await hydrated(page)
  await expect(field).toHaveValue('вод')
  expect(await isFound()).toEqual({ river: true, map: false })

  await type(field, `нет такого ${randomUUID()}`)
  await expect(page.getByTestId('explore-nothing-found')).toBeVisible()
  await checkScreen(page)
  await page.getByTestId('explore-reset').click()
  await expect(works.getByTestId('work-card').first()).toBeVisible()
  await expect(field).toHaveValue('')
  await expect(page).toHaveURL(/\/explore$/)
})

test('a hackathon opens in a sheet: a guest reads the announcement and cannot register', async ({ page }) => {
  await open(page, searchFor(HACKATHON.title))
  await page.getByTestId('explore-chip-hackathons').click()
  await expect(page).toHaveURL(/[?&]chip=hackathons/)
  const announcement = card(page, 'hackathon', HACKATHON.id).getByRole('button')
  await announcement.click()
  const sheet = page.getByTestId('hackathon-sheet')
  await expect(sheet).toContainText(HACKATHON.title)
  await expect(sheet.getByRole('list', { name: 'Партнёры' })).toContainText('BI Group')
  await expect(sheet.getByRole('link')).toHaveCount(0)
  await expect(sheet.getByRole('button', { name: 'Зарегистрировать команду' })).toHaveCount(0)
  await checkScreen(page)

  await sheet.getByRole('button', { name: 'Закрыть' }).last().click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect(announcement).toBeFocused()
})

test.describe('with a slow connection', () => {
  test.use({ serviceWorkers: 'block' }) // in WebKit `page.route` sees nothing of a page that a worker controls

  // The band for guests stands after the first section: one way it moves up in front of this one, the other way down
  for (const { from, to, chip } of [
    { from: '/explore', to: /\/explore\?.*chip=hackathons/, chip: 'hackathons' },
    { from: '/explore?chip=hackathons', to: /\/explore\?_rsc/, chip: 'all' },
  ]) {
    test(`the sheet of a hackathon stays when the list behind it arrives: ${chip}`, async ({ page }) => {
      let arrive = () => {}
      const arrived = new Promise<void>((resolve) => (arrive = resolve))
      await open(page, from)
      await page.route(to, async (route) => {
        await arrived
        await route.fallback()
      })
      await page.getByTestId(`explore-chip-${chip}`).click()
      await page.getByTestId('hackathon-card').first().getByRole('button').click()
      const sheet = page.getByTestId('hackathon-sheet')
      await expect(sheet).toBeVisible()
      arrive()
      await expect(page).toHaveURL(chip === 'all' ? /\/explore$/ : /[?&]chip=hackathons/)
      await expect(page.getByTestId('explore-works')).toHaveCount(chip === 'all' ? 1 : 0)
      await expect(sheet).toBeVisible()
      // Still over the page: a dialog that was taken out of the document and put back would only stand in it
      expect(await sheet.evaluate((dialog) => dialog.matches(':modal'))).toBe(true)
    })
  }
})

test('somebody with an account is not asked to sign up', async ({ page }) => {
  await signIn(page, await createStudent())
  await open(page, '/explore')
  await expect(page.getByTestId('explore-works')).toBeVisible()
  await expect(page.getByTestId('explore-band-signup')).toHaveCount(0)
  await open(page, `/explore/initiatives/${MARATHON.id}`)
  await expect(page.getByTestId('public-initiative-join')).toHaveAttribute('href', `/volunteer/${MARATHON.id}`)
  await expect(page.getByTestId('public-initiative-login')).toHaveCount(0)
})

/** Whatever says who has written a work. The pseudonym belongs here too, unless the work is signed with it. */
async function identityOf(author: Participant) {
  const { data, error } = await service
    .from('profile_private')
    .select('pseudonym')
    .eq('user_id', author.id)
    .single<{ pseudonym: string }>()
  if (error) throw error
  const [firstName] = author.legalName.split(' ')
  return { names: [firstName!, author.lastName, author.id, author.email], pseudonym: data.pseudonym }
}

// N5, N9, G8 of the database: grades 5 to 8 never show their name on the showcase, however they sign.
for (const { signature, grade, label } of [
  { signature: 'pseudonym', grade: 10, label: null },
  { signature: 'anonymous', grade: 10, label: 'Автор скрыт' },
  { signature: 'name', grade: 7, label: 'Автор скрыт' },
] as const) {
  test(`nobody learns who has written a work: ${signature}, grade ${grade}`, async ({ page }) => {
    const author = await createParticipant({ grade })
    const { names, pseudonym } = await identityOf(author)
    const { id, title } = await createWork({
      author,
      status: 'reviewed',
      visibility: 'public',
      author_display: signature,
      files: [`Отчёт ${author.legalName}.pdf`, `${author.lastName}.png`],
      comment: `${author.legalName}, отлично!`,
    })
    const secrets = [...names, ...(label ? [pseudonym] : [])]

    for (const path of [searchFor(title), `/explore/works/${id}`]) {
      const { status, has } = await source(page, path)
      expect(status, path).toBe(200)
      expect(has([id, ...secrets]), path).toEqual([id])
    }

    await open(page, searchFor(title))
    await expect(card(page, 'work', id).getByTestId('work-card-author')).toContainText(label ?? pseudonym)
    await card(page, 'work', id).getByRole('link', { name: title }).click()
    await expect(page.getByTestId('public-work-author')).toHaveText(label ?? pseudonym)
    const files = page.getByTestId('public-work-file')
    await expect(files).toHaveCount(2)
    await expect(files.nth(0)).toContainText('Файл 1 · PDF')
    await expect(files.nth(1)).toContainText('Файл 2 · PNG')

    // The preview asks for its links only now, and what is saved has no name in it either
    await files.nth(0).getByRole('button', { name: 'Открыть Файл 1 · PDF' }).click()
    await expect(page.getByTestId('file-preview')).toContainText('Файл 1 · PDF')
    expect(await savedAs(page)).toBe('qadam-file-1.pdf')
    const drawn = await page.content()
    expect(secrets.filter((secret) => drawn.includes(secret))).toEqual([])
  })
}

test('from grade 9 on, a work signed with the name shows it with its files', async ({ page }) => {
  const author = await createParticipant({ grade: 10 })
  const { pseudonym } = await identityOf(author)
  const file = `Отчёт ${author.lastName}.pdf`
  const { id } = await createWork({
    author,
    status: 'reviewed',
    visibility: 'public',
    author_display: 'name',
    files: [file],
  })
  // The other side of the test above: what is sent is found in the source. Never the whole name, the account, the pseudonym.
  const { has } = await source(page, `/explore/works/${id}`)
  const visible = [author.displayName, file]
  expect(has([...visible, author.legalName, author.id, author.email, pseudonym])).toEqual(visible)

  await open(page, `/explore/works/${id}`)
  await expect(page.getByTestId('public-work-author')).toHaveText(author.displayName)
  await expect(page.getByTestId('public-work-file')).toContainText(file)
})
