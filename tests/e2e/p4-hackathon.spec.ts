import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { uniqueWord } from './fixtures/actions'
import { DAY, inMinutes } from './fixtures/attendance'
import { signIn, signInAs } from './fixtures/sign-in'
import {
  addApplication,
  addPlace,
  createDraft,
  createHackathon,
  createTeam,
  dropTeams,
  loseNextAnswer,
  materialsOf,
  newStudent,
  newStudents,
  newTeacher,
  placeOf,
  teamRow,
  type TestHackathon,
  type TestTeam,
} from './fixtures/teams'
import { account, createConfirmedUser, dropWaiting, service } from './fixtures/users'
import { hydrated, overflows, smallTargets, squeezed } from './helpers'

test.afterEach(dropTeams)
test.afterEach(dropWaiting)

// P4-S13…S16 · F3.3, N4, N9: a hackathon from its announcement to the final materials (§9.3). Teachers, teams and
// hackathons are new in every test; the seeded hackathon is only read.
type Id = { id: string }

const SEEDED = '40000000-0000-4000-a000-000000000001'
/** At least 100 characters are asked for */
const SOLUTION =
  'Приложение считает, сколько воды уходит на полив школьного двора, и подсказывает, когда поливать реже. Прототип работает на трёх датчиках.'
const REPOSITORY = 'https://github.com/example/eco-coders'
/** The organiser gets it back under this name: a team has nothing to hide from its judges (N5) */
const SLIDES = {
  name: 'Презентация команды.pdf',
  mimeType: 'application/pdf',
  buffer: readFileSync('tests/e2e/fixtures/sample.pdf'),
}

/** `part` is what is looked at: a page arrives in parts, and without it only its frame would be measured. */
const checkScreen = async (page: Page, part: Locator) => {
  await expect(part).toBeVisible()
  expect(await overflows(page)).toEqual([])
  expect(await smallTargets(page)).toEqual([])
  expect(await squeezed(page)).toEqual([])
}
const open = async (page: Page, path: string) => {
  await page.goto(path)
  await hydrated(page)
}
/**
 * Taps the field, then types, as people do. The parts of a page hydrate after its shell: a tap makes React finish the one
 * it hits, but `fill` alone sends an `input` event without a tap or a key before it, and that text can be lost.
 */
const type = async (field: Locator, text: string) => {
  await field.click()
  await field.fill(text)
}

/** What the page offers the reader: `register`, `upload`, `submitted`, `readOnly` … Visible, not only on its way. */
const expectState = (page: Page, state: string) =>
  expect(page.locator(`[data-testid="hackathon-detail"][data-state="${state}"]`)).toBeVisible()
const openHackathon = async (page: Page, { id }: Id, state: string) => {
  await open(page, `/hackathons/${id}`)
  await expectState(page, state)
}
const pill = (page: Page) => page.getByTestId('hackathon-status')
const teamOf = (page: Page, { id }: Id) => page.locator(`[data-testid="organiser-team"][data-id="${id}"]`)
const card = (page: Page, { id }: Id) => page.locator(`[data-testid="hackathon-card"][data-id="${id}"]`)
const toast = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })
const notified = (page: Page, text: string) => page.getByTestId('notification-item').filter({ hasText: text })

/** The organiser's next step, and the question before it */
const step = async (page: Page, name: string) => {
  await expect(page.getByTestId('organiser-next-status')).toHaveText(name)
  await page.getByTestId('organiser-next-status').click()
  await expect(page.getByTestId('status-sheet')).toContainText('Статус меняется только вперёд.')
  await page.getByTestId('status-confirm').click()
  await expect(toast(page, 'Статус обновлён')).toBeVisible()
}
/** As the organiser would, without a page: the order of the statuses holds here too. */
const setStatus = async ({ id }: Id, status: 'in_progress' | 'judging') => {
  const { error } = await service.from('hackathons').update({ status }).eq('id', id)
  if (error) throw error
}
/** «Загрузить материалы»: the sheet with the draft of the team */
const openMaterials = async (page: Page) => {
  await page.getByTestId('hackathon-upload').click()
  const sheet = page.getByTestId('materials-sheet')
  await expect(sheet.getByTestId('materials-description')).toBeVisible()
  return sheet
}
/** The draft of the team with everything that is asked for: it only has to be sent. */
const fillMaterials = (team: TestTeam, { id, title }: TestHackathon) =>
  createDraft(team.owner, {
    title,
    team_id: team.id,
    hackathon_id: id,
    body: SOLUTION,
    links: [{ url: REPOSITORY, label: 'github.com', kind: 'repo' }],
  })
/** «Отправить финальные материалы», and «yes» */
const send = async (sheet: Locator) => {
  await sheet.getByTestId('materials-submit').click()
  await sheet.getByTestId('materials-confirm').getByTestId('confirm-sheet-confirm').click()
}

// P4-S11, S14, S15, S16
test('from the last teammate to the final materials, with the organiser on the other side', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000) // two people, three pages, each seen several times
  const [lead, mate] = await newStudents(2)
  const teacher = await newTeacher()
  const hackathon = await createHackathon({ teacher })
  const team = await createTeam(lead, { roles: [{ title: 'designer' }] })
  await addApplication(team, mate, { role: 'designer' })

  await signIn(page, lead)
  await openHackathon(page, hackathon, 'sizeHint')
  await expect(page.getByTestId('hackathon-register')).toHaveCount(0)
  await checkScreen(page, page.getByTestId('hackathon-actions'))
  const hint = page.getByTestId('hackathon-size-hint')
  await expect(hint).toHaveText('В команде 1, нужно 2–5. Позови ещё участников.')
  await hint.click()
  await expect(page).toHaveURL(new RegExp(`/teams/${team.id}$`))
  await page.getByTestId('team-applications').click()
  await page.getByTestId('application-accept').click()
  await expect(page.getByTestId('applications-sheet')).toContainText('Новых заявок нет.')

  await openHackathon(page, hackathon, 'register')
  await page.getByTestId('hackathon-register').click()
  const question = page.getByTestId('register-sheet')
  await expect(question).toContainText(`Зарегистрировать «${team.name}»?`)
  for (const person of [lead, mate]) await expect(question.getByTestId('team-people')).toContainText(person.displayName)
  await checkScreen(page, question)
  await question.getByTestId('register-confirm').click()
  await expect(page.getByTestId('hackathon-registered')).toHaveText('Команда зарегистрирована')
  await expectState(page, 'registered')
  await expect(page.getByTestId('hackathon-team')).toHaveAttribute('data-id', team.id)
  for (const person of [lead, mate]) await expect(page.getByTestId('hackathon-team')).toContainText(person.displayName)
  await expect(page.getByTestId('organiser-panel')).toHaveCount(0)
  expect(await placeOf(team)).toEqual({
    hackathon_id: hackathon.id,
    registered_by: lead.id,
    submission_work_id: null,
    submitted_at: null,
  })

  const staff = await signInAs(browser, teacher, `/hackathons/${hackathon.id}`)
  await expect(pill(staff)).toHaveText('Регистрация открыта')
  await expect(staff.getByTestId('organiser-panel')).toContainText('Команды (1)')
  for (const words of [team.name, 'Регистрация ', lead.displayName, mate.displayName, '9 класс'])
    await expect(teamOf(staff, team)).toContainText(words)
  await expect(staff.getByTestId('organiser-below-min')).toHaveCount(0)
  await checkScreen(staff, teamOf(staff, team))
  await step(staff, 'Начать')
  await expect(pill(staff)).toHaveText('Идёт')
  await expect(teamOf(staff, team)).toContainText('Материалы не сданы')

  // From the list: one step back too many would show it again instead of what has become of the materials
  await open(page, '/hackathons')
  await card(page, hackathon).click()
  await expectState(page, 'upload')
  await expect(pill(page)).toHaveText('Идёт')
  await expect(page.getByTestId('hackathon-deadline')).toContainText('До дедлайна')
  const sheet = await openMaterials(page)
  await sheet.getByTestId('materials-submit').click()
  await expect(sheet).toContainText('Опиши работу подробнее: нужно хотя бы 100 символов.')
  await sheet.getByTestId('builder-file-input').setInputFiles(SLIDES)
  await expect(sheet.locator('[data-testid="file-row"][data-state="done"]')).toContainText(SLIDES.name)
  await sheet.getByTestId('builder-link-input').fill(REPOSITORY)
  await sheet.getByTestId('builder-link-add').click()
  await expect(sheet.getByTestId('link-row')).toContainText('github.com')
  await sheet.getByTestId('materials-description').fill(SOLUTION)
  // The school would read a pseudonym: a surname inside the file must not give it away
  await sheet.getByTestId('materials-submit').click()
  await expect(sheet.getByTestId('builder-no-surname')).toHaveAttribute('aria-invalid', 'true')
  await sheet.getByTestId('builder-no-surname').check()
  await checkScreen(page, sheet)
  await sheet.getByTestId('materials-submit').click()
  await expect(sheet.getByTestId('materials-confirm')).toContainText('После этого их нельзя изменить.')
  expect((await placeOf(team))!.submitted_at).toBeNull()
  await sheet.getByTestId('materials-confirm').getByTestId('confirm-sheet-confirm').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByTestId('materials-submitted')).toContainText('Материалы отправлены · ')
  await expectState(page, 'submitted')
  await expect(page.getByTestId('hackathon-upload')).toHaveCount(0)
  await expect(page).toHaveURL(new RegExp(`/hackathons/${hackathon.id}$`))
  // The upload has left nothing in the history either: one «back» is the list
  await page.goBack()
  await expect(page).toHaveURL(/\/hackathons$/)
  await expect(card(page, hackathon)).toBeVisible()
  const work = (await materialsOf(team, hackathon))!
  expect(work).toMatchObject({
    title: hackathon.title, // never the name of the team: it would tell the school who is behind a pseudonym
    body: SOLUTION,
    status: 'submitted',
    visibility: 'school',
    work_files: [{ file_name: SLIDES.name }],
  })
  expect((await placeOf(team))!.submission_work_id).toBe(work.id)

  await openHackathon(staff, hackathon, 'readOnly')
  await expect(teamOf(staff, team)).toHaveAttribute('data-submitted', 'true')
  await expect(teamOf(staff, team).getByTestId('organiser-submitted')).toContainText('Сдано ')
  await expect(teamOf(staff, team).getByRole('link', { name: 'github.com' })).toHaveAttribute('href', REPOSITORY)
  const solution = teamOf(staff, team).getByRole('group').filter({ hasText: 'О решении' }) // a native <details>
  await expect(solution.getByRole('paragraph')).toHaveCount(0)
  await solution.click()
  await expect(solution.getByRole('paragraph')).toHaveText(SOLUTION)
  await checkScreen(staff, teamOf(staff, team))
  // What Storage answers, not the `download` event: Playwright's WebKit loses one now and then
  const asked = staff.waitForRequest((one) => new URL(one.url()).searchParams.has('download'))
  await staff
    .getByTestId('organiser-download')
    .getByRole('button', { name: `Скачать ${SLIDES.name}` })
    .click()
  const saved = await staff.request.get((await asked).url())
  const { 'content-disposition': kept = '' } = saved.headers()
  expect(decodeURIComponent(/^attachment;.*filename\*=UTF-8''([^;]+)/.exec(kept)?.[1] ?? '')).toBe(SLIDES.name)
  expect((await saved.body()).equals(SLIDES.buffer)).toBe(true)

  await step(staff, 'Подвести итоги')
  await expect(pill(staff)).toHaveText('Итоги готовятся')
  await expect(staff.getByTestId('organiser-next-status')).toHaveCount(0)
  await expect(teamOf(staff, team).getByTestId('organiser-download')).toBeVisible()
  await staff.close()
  await openHackathon(page, hackathon, 'judging')
  await expect(page.getByTestId('materials-submitted')).toBeVisible()
})

// P4-S13
test('a hackathon from the form: an end before the start is refused, then the school hears of it', async ({
  page,
  browser,
}) => {
  test.slow()
  const [teacher, student] = await Promise.all([newTeacher(), newStudent()])
  const title = `Хакатон ${uniqueWord()}`
  const made = async () => {
    const { data, error } = await service
      .from('hackathons')
      .select('id, status, visibility, min_team_size, max_team_size')
      .eq('title', title)
    if (error) throw error
    return data
  }
  const today = Date.now()
  const day = (n: number) => new Date(today + n * 86_400_000).toISOString().slice(0, 10)
  await signIn(page, teacher)
  await open(page, '/teacher/hackathons')
  await checkScreen(page, page.getByTestId('teacher-hackathons-list'))
  await page.getByTestId('hb-new').click()
  const form = page.getByTestId('hb-form')
  const field = (name: string) => form.getByTestId(`hb-${name}`)
  await type(field('title'), title)
  await field('summary').fill('Два дня решаем задачи города.')
  await field('description').fill('Соберите команду и покажите рабочий прототип.')
  await field('start').fill(day(10))
  await field('start-time').fill('10:00')
  await field('end').fill(day(9))
  await field('end-time').fill('18:00')
  await field('max').fill('4')
  await field('open-now').click()
  await expect(field('open-now')).toBeChecked()
  await checkScreen(page, form)
  await field('publish').click()
  await expect(field('end')).toHaveAttribute('aria-invalid', 'true')
  await expect(form.getByTestId('error-summary')).toContainText('Финиш должен быть позже старта.')
  await expect(page).toHaveURL(/\/teacher\/hackathons\?new=1$/)
  expect(await made()).toEqual([])

  await field('end').fill(day(11))
  await field('publish').click()
  await expect(page).toHaveURL(/\/hackathons\/[0-9a-f-]{36}$/)
  await expect(toast(page, 'Хакатон опубликован')).toBeVisible()
  await expect(pill(page)).toHaveText('Регистрация открыта')
  await expect(page.getByTestId('organiser-panel')).toContainText('Пока ни одна команда не зарегистрировалась.')
  const hackathon = { id: new URL(page.url()).pathname.split('/').at(-1)! }
  expect(await made()).toEqual([
    { id: hackathon.id, status: 'registration_open', visibility: 'school', min_team_size: 2, max_team_size: 4 },
  ])
  // The page has taken the place of the form: «back» must not lead to a form that is done with
  await page.goBack()
  await expect(page).toHaveURL(/\/teacher\/hackathons$/)
  await expect(page.locator(`[data-testid="teacher-hackathon"][data-id="${hackathon.id}"]`)).toContainText(title)

  const theirs = await signInAs(browser, student, '/notifications')
  await notified(theirs, `Открыта регистрация на хакатон «${title}».`).click()
  await expectState(theirs, 'buildTeam')
  await expect(theirs.getByTestId('hackathon-detail')).toContainText('Команды 2–4 человека')
  await checkScreen(theirs, theirs.getByTestId('hackathon-build-team'))
  await theirs.getByTestId('hackathon-build-team').click()
  await expect(theirs.getByTestId('teamcall-name')).toHaveValue(`Команда · ${title}`)
  await open(theirs, '/hackathons')
  await expect(card(theirs, hackathon).getByTestId('hackathon-card-status')).toHaveText('Регистрация открыта')
  await checkScreen(theirs, card(theirs, hackathon))
  await theirs.close()
})

/** How many pixels of the field are as dark as our ink */
const inkIn = async (page: Page, field: Locator) => {
  const picture = await field.screenshot({ animations: 'disabled' })
  return page.evaluate(async (png) => {
    const bytes = Uint8Array.from(atob(png), (char) => char.charCodeAt(0))
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, image.width, image.height)
    return data.filter((value, i) => i % 4 === 0 && value < 60).length
  }, picture.toString('base64'))
}

test('Safari: a date and a time that are not given do not look as if they were', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'Chrome writes «дд.мм.гггг», Safari the date of today and 12:30')
  await signIn(page, await newTeacher())
  await open(page, '/teacher/hackathons?new=1')
  for (const [name, value] of [
    ['start', '2027-01-15'],
    ['start-time', '09:00'],
  ] as const) {
    const field = page.getByTestId(`hb-${name}`)
    const empty = await inkIn(page, field)
    await field.fill(value)
    await field.blur() // or the part with the focus is painted over
    // The digits are pale; the dots and the colon between them are not
    expect(empty, name).toBeLessThan((await inkIn(page, field)) / 2)
  }
})

// docs/02 §9, WCAG 2.4.11: on a phone the button of a long form stays at the bottom of the window
test('the keyboard goes through the form without a stop behind the bar below it', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, await newTeacher())
  await open(page, '/teacher/hackathons?new=1')
  const bar = page.getByTestId('action-bar')
  await expect(bar).toBeVisible()
  await expect(bar).toHaveCSS('position', 'sticky')

  const behindBar: string[] = []
  for (let stop = 0, done = false; !done; stop++) {
    expect(stop, 'the end of the form').toBeLessThan(80)
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
    const { id, end, hidden } = await bar.evaluate(async (bar) => {
      await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)))
      const control = document.activeElement!
      return {
        id: control.id || control.getAttribute('aria-label') || control.tagName,
        end: bar.contains(control),
        // One pixel for Safari, which scrolls to the words in a field and not to its edge
        hidden: control.getBoundingClientRect().bottom > bar.getBoundingClientRect().top + 1,
      }
    })
    done = end
    if (hidden && !end) behindBar.push(id)
  }
  expect(behindBar).toEqual([])

  // Turned sideways the bar would leave a strip to write in: it stands at the end of the form, and no room is kept for it
  await page.setViewportSize({ width: 667, height: 375 })
  await expect(bar).toHaveCSS('position', 'static')
  await expect(page.locator('html')).toHaveCSS('scroll-padding-bottom', '84px') // the tab bar's, as on every page
})

// docs/02 §9: the focus ring is white on violet, but a menu that opens there is white itself
test('the keyboard shows where it stands in the menu over the picture', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }) // from 768 px a list beside its button, below that a sheet
  await signIn(page, await newStudent())
  await open(page, `/hackathons/${SEEDED}`)
  await page.getByTestId('hackathon-menu').filter({ visible: true }).focus()
  await page.keyboard.press('Enter')
  const item = page.getByTestId('hackathon-share')
  await expect(item).toBeFocused()
  await expect(item).toHaveCSS('outline-style', 'solid')
  const surface = await page.getByRole('menu').evaluate((menu) => getComputedStyle(menu).backgroundColor)
  await expect(item).not.toHaveCSS('outline-color', surface)
})

/** Words that go on in the next line where no hyphen may stand. */
const torn = (part: Locator) =>
  part.evaluate((part) => {
    const out: string[] = []
    const texts = document.createTreeWalker(part, NodeFilter.SHOW_TEXT)
    while (texts.nextNode()) {
      const text = texts.currentNode
      const element = text.parentElement!
      if (!element.checkVisibility() || element.closest('.sr-only')) continue
      if (getComputedStyle(element).hyphens === 'auto') continue
      for (const { 0: word, index } of text.textContent!.matchAll(/\p{L}{2,}/gu)) {
        const range = document.createRange()
        range.setStart(text, index)
        range.setEnd(text, index + word.length)
        const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top)))
        if (lines.size > 1) out.push(word)
      }
    }
    return out
  })

// docs/02 §9: 320 px is the narrowest phone
test('no word is torn in the sheets on a narrow phone', async ({ page, browser }) => {
  const NARROW = { width: 320, height: 640 }
  await page.setViewportSize(NARROW)
  const [lead, mate] = await newStudents(2)
  const hackathon = await createHackathon()
  await signIn(page, lead)
  await openHackathon(page, hackathon, 'buildTeam')
  await page.getByTestId('hackathon-build-team').click()
  await page.getByTestId('teamcall-role-designer').click()
  await expect(page.getByTestId('teamcall-row')).toBeVisible()
  expect(await torn(page.locator('dialog[open]'))).toEqual([])

  await createTeam(lead, { members: [mate] })
  await openHackathon(page, hackathon, 'register')
  await page.getByTestId('hackathon-register').click()
  await expect(page.getByTestId('register-confirm')).toBeVisible()
  expect(await torn(page.locator('dialog[open]'))).toEqual([])

  // The longest word that is a title, beside the button that closes the sheet
  const theirs = await browser.newPage({ viewport: NARROW })
  await signIn(theirs, await createConfirmedUser(), '?role=student')
  await theirs
    .locator('label', { has: theirs.getByTestId('onb-consent') })
    .getByRole('button')
    .last()
    .click()
  const title = theirs.getByRole('dialog').getByRole('heading', { name: 'Конфиденциальность' })
  await expect(title).toBeVisible()
  expect(await torn(title)).toEqual([])
  await theirs.close()
})

const PHONE = { width: 390, height: 844 }
const enlargeText = (page: Page) => page.evaluate(() => (document.documentElement.style.fontSize = '200%'))

// docs/02 §9: text at 200 % without loss
test('with large text the words of a title and of a row stay whole', async ({ page, browser }) => {
  await page.setViewportSize(PHONE)
  await signIn(page, await newStudent())
  for (const [path, title] of [
    ['/projects/new', 'Что публикуешь?'], // of a step
    ['/notifications', 'Уведомления'], // of a page
  ] as const) {
    await open(page, path)
    await enlargeText(page)
    const heading = page.getByRole('heading', { level: 1, name: title })
    await expect(heading).toBeVisible()
    expect(await torn(heading)).toEqual([])
  }

  const staff = await signInAs(browser, await newTeacher(), '/teacher/hackathons?new=1')
  await staff.setViewportSize(PHONE)
  await enlargeText(staff)
  const row = staff.locator('label', { has: staff.getByTestId('hb-open-now') })
  await expect(row).toBeVisible()
  expect(await torn(row)).toEqual([])
})

// P4-S20
test('with large text the report sheet still begins with what to do in danger, and its words stay whole', async ({
  page,
}) => {
  await page.setViewportSize(PHONE)
  await signIn(page, await newStudent())
  await open(page, `/hackathons/${SEEDED}`)
  await enlargeText(page)
  await page.getByTestId('hackathon-menu').filter({ visible: true }).click()
  await page.getByTestId('report-open').filter({ visible: true }).click()
  const report = page.getByTestId('report-sheet')
  await expect(report.getByTestId('report-danger')).toBeInViewport({ ratio: 0.7 }) // taller than the room it has
  expect(await torn(report)).toEqual([])
})

// P4-S14, S16
test('a team below the minimum cannot register, and «Начать» names the one that has become too small', async ({
  page,
  browser,
}) => {
  test.slow()
  const [lead, mate] = await newStudents(2)
  const teacher = await newTeacher()
  const hackathon = await createHackathon({ teacher, min_team_size: 2, max_team_size: 3 })
  const alone = await createTeam(lead)
  const pair = await createTeam(lead, { members: [mate] })
  // Whoever goes past the page gets the same answer
  const past = await lead.client.rpc('register_hackathon_team', { p_hackathon_id: hackathon.id, p_team_id: alone.id })
  expect(past.error?.message).toBe('team_size_out_of_range')

  await signIn(page, lead)
  await openHackathon(page, hackathon, 'register')
  await page.getByTestId('hackathon-register').click()
  const question = page.getByTestId('register-sheet')
  await expect(question).toContainText(`Зарегистрировать «${pair.name}»?`)
  await expect(question.getByTestId('register-unfit')).toHaveText(`${alone.name} · Сейчас 1, нужно 2–3`)
  await question.getByTestId('register-confirm').click()
  await expectState(page, 'registered')
  expect(await placeOf(alone)).toBeNull()

  const left = await mate.client.from('team_members').delete().eq('team_id', pair.id).eq('user_id', mate.id)
  expect(left.error).toBeNull()
  const staff = await signInAs(browser, teacher, `/hackathons/${hackathon.id}`)
  await expect(teamOf(staff, pair).getByTestId('organiser-below-min')).toHaveText('Меньше минимума: 1 из 2')
  await staff.getByTestId('organiser-next-status').click()
  const start = staff.getByTestId('status-sheet')
  await expect(start.getByTestId('status-small-teams')).toContainText(pair.name)
  await expect(start.getByTestId('status-small-teams')).toContainText('Меньше минимума: 1 из 2')
  await checkScreen(staff, start)
  await start.getByRole('button', { name: 'Отмена' }).click()
  await expect(start).toHaveCount(0)
  await expect(staff.getByTestId('organiser-next-status')).toBeFocused()
  await expect(pill(staff)).toHaveText('Регистрация открыта')
  await staff.close()
})

// P4-S14
test('the lead takes the registration back while it is open; a member cannot', async ({ page, browser }) => {
  test.slow()
  const [lead, mate] = await newStudents(2)
  const team = await createTeam(lead, { members: [mate] })
  const hackathon = await createHackathon({ max_teams: 1 })
  await addPlace(hackathon, team)
  await signIn(page, lead)
  await openHackathon(page, hackathon, 'registered')
  await page.getByTestId('hackathon-unregister').click()
  const question = page.getByTestId('unregister-sheet')
  await expect(question).toContainText('Отменить регистрацию команды?')
  await checkScreen(page, question)
  await question.getByTestId('confirm-sheet-confirm').click()
  await expect(toast(page, 'Регистрация отменена')).toBeVisible()
  await expectState(page, 'register')
  await expect(page.getByTestId('hackathon-team')).toHaveCount(0)
  expect(await placeOf(team)).toBeNull()
  expect((await teamRow(team)).hackathon_id).toBeNull()

  // The only place is free again, and it is the same team that takes it
  await page.getByTestId('hackathon-register').click()
  await page.getByTestId('register-confirm').click()
  await expectState(page, 'registered')
  const theirs = await signInAs(browser, mate, '/notifications')
  await notified(theirs, `Команда «${team.name}» зарегистрирована на «${hackathon.title}».`).click()
  await expectState(theirs, 'registered')
  await checkScreen(theirs, theirs.getByTestId('hackathon-registered'))
  await expect(theirs.getByTestId('hackathon-unregister')).toHaveCount(0)
  await theirs.close()
  // Nor past the page
  const past = await mate.client.from('hackathon_teams').delete().eq('team_id', team.id).select('team_id')
  expect(past).toMatchObject({ data: [], error: null })
  expect(await placeOf(team)).not.toBeNull()

  await setStatus(hackathon, 'in_progress') // the organiser begins while the page is open
  await page.getByTestId('hackathon-unregister').click()
  await question.getByTestId('confirm-sheet-confirm').click()
  await expect(question).toContainText('Регистрация закрыта.')
  await question.getByTestId('confirm-sheet-cancel').click()
  await expectState(page, 'upload')
  expect((await placeOf(team))!.hackathon_id).toBe(hackathon.id)
})

// P4-S14
test('the registration is over at its time and when every place is taken, and it does not begin early', async ({
  page,
}) => {
  const [lead, mate, rival, friend] = await newStudents(4)
  await createTeam(lead, { members: [mate] })
  const over = await createHackathon({ registration_closes_at: inMinutes(-1) })
  const full = await createHackathon({ max_teams: 1 })
  await addPlace(full, await createTeam(rival, { members: [friend] }))
  const ahead = await createHackathon({ registration_opens_at: inMinutes(DAY) })
  await signIn(page, lead)
  const closed = page.getByTestId('hackathon-registration-closed')
  await openHackathon(page, over, 'registrationClosed')
  await expect(closed).toHaveText('Регистрация закрыта.')
  await expect(pill(page)).toHaveText('Скоро')
  await checkScreen(page, closed)
  await openHackathon(page, full, 'registrationClosed')
  await expect(closed).toHaveText('Мест для команд больше нет.')
  await expect(pill(page)).toHaveText('Регистрация открыта')
  await openHackathon(page, ahead, 'soon')
  await expect(page.getByTestId('hackathon-actions')).toContainText('Регистрация ещё не открылась.')
  await expect(page.getByTestId('hackathon-register')).toHaveCount(0)
})

// P4-S15
test('two teammates fill one draft at the same time; the lead sends it, once', async ({ page, browser }) => {
  test.setTimeout(120_000)
  const [lead, mate] = await newStudents(2)
  const team = await createTeam(lead, { members: [mate] })
  const hackathon = await createHackathon({ status: 'in_progress' })
  await addPlace(hackathon, team)
  const stored = async () => (await materialsOf(team, hackathon))!

  const theirs = await signInAs(browser, mate, `/hackathons/${hackathon.id}`)
  const matesSheet = await openMaterials(theirs)
  await expect(matesSheet).toContainText('Отправить может только лидер команды.')
  await expect(matesSheet.getByTestId('materials-submit')).toHaveCount(0)
  await checkScreen(theirs, matesSheet)
  await signIn(page, lead)
  await openHackathon(page, hackathon, 'upload')
  const sheet = await openMaterials(page)

  // One writes the text, the other adds a link: both are there after both have saved
  const [matesText, text] = [matesSheet, sheet].map((one) => one.getByTestId('materials-description')) as [
    Locator,
    Locator,
  ]
  const write = async (words: string) => {
    await matesText.fill(words)
    await matesText.blur()
    await expect.poll(async () => (await stored()).body).toBe(words)
  }
  await write(SOLUTION)
  await expect(matesSheet.getByTestId('materials-saved')).toHaveText('Черновик сохранён')
  await expect(text).toHaveValue('')
  await sheet.getByTestId('builder-link-input').fill(REPOSITORY)
  await sheet.getByTestId('builder-link-add').click()
  await expect(text).toHaveValue(SOLUTION)
  await expect.poll(async () => (await stored()).links).toMatchObject([{ url: REPOSITORY }])
  expect((await stored()).body).toBe(SOLUTION)

  // Both change the text: the second one is asked, and nothing is lost until there is an answer
  await write(`${SOLUTION} Данные видны на карте.`)
  await text.fill(`${SOLUTION} Код открыт.`)
  await text.blur()
  const other = sheet.getByTestId('other-description')
  await expect(other.getByTestId('other-text')).toHaveText(`${SOLUTION} Данные видны на карте.`)
  await checkScreen(page, other)
  await sheet.getByTestId('materials-submit').click()
  await expect(sheet).toContainText('Выбери, какое описание оставить.')
  await expect(sheet.getByTestId('materials-confirm')).toHaveCount(0)
  await other.getByTestId('other-text-mine').click()
  await expect(other).toHaveCount(0)
  await expect(text).toBeFocused()
  await expect(text).toHaveValue(`${SOLUTION} Код открыт.`)
  await expect.poll(async () => (await stored()).body).toBe(`${SOLUTION} Код открыт.`)

  // The lead sends what the sheet has shown, not what a teammate has added a second ago
  await matesSheet.getByTestId('builder-link-input').fill('https://youtu.be/dQw4w9WgXcQ')
  await matesSheet.getByTestId('builder-link-add').click()
  await expect.poll(async () => (await stored()).links).toHaveLength(2)
  await send(sheet)
  await expect(sheet).toContainText('Черновик только что изменили. Проверь его и отправь ещё раз.')
  await expect(sheet.getByTestId('link-row')).toHaveCount(2)
  expect(await placeOf(team)).toMatchObject({ submission_work_id: null, submitted_at: null })
  expect((await stored()).status).toBe('draft')
  await expect(sheet.getByTestId('materials-confirm')).toHaveCount(0)
  await send(sheet)
  await expect(sheet).toHaveCount(0)
  await expect(page.getByTestId('materials-submitted')).toBeVisible()
  await expectState(page, 'submitted')
  await expect(page.getByTestId('hackathon-upload')).toHaveCount(0)
  const place = (await placeOf(team))!
  expect(place.submission_work_id).toBe((await stored()).id)

  // The teammate is still writing: the words do not reach what was sent, and the sheet says so
  await matesText.fill(`${SOLUTION} Поздно.`)
  await matesText.blur()
  await expect(matesSheet.getByTestId('materials-problem')).toHaveText('Этот текст не вошёл в материалы.')
  await expect(matesSheet).toContainText('Материалы отправлены · ')
  await expect(matesText).toHaveJSProperty('readOnly', true)
  await expect(matesText).toHaveValue(`${SOLUTION} Поздно.`)
  await theirs.close()
  expect(await stored()).toMatchObject({ status: 'submitted', body: `${SOLUTION} Код открыт.` })

  // Once: neither another work nor another time
  const another = await createDraft(lead, { team_id: team.id, body: SOLUTION })
  const past = await lead.client.rpc('submit_hackathon_materials', {
    p_hackathon_id: hackathon.id,
    p_team_id: team.id,
    p_work_id: another.id,
  })
  expect(past.error?.message).toBe('submission_closed')
  expect(await placeOf(team)).toEqual(place)
})

// P4-S15, S16
test('when the time is over nothing can be sent, also from a sheet that is still open', async ({ page }) => {
  test.slow()
  const [lead, mate] = await newStudents(2)
  const team = await createTeam(lead, { members: [mate] })
  const hackathon = await createHackathon({ status: 'in_progress' })
  await addPlace(hackathon, team)
  await fillMaterials(team, hackathon)
  await signIn(page, lead)
  await openHackathon(page, hackathon, 'upload')
  const sheet = await openMaterials(page)
  await expect(sheet.getByTestId('materials-description')).toHaveValue(SOLUTION)
  await setStatus(hackathon, 'judging')
  await send(sheet)
  await expect(sheet.getByTestId('materials-closed')).toHaveText('Приём материалов закрыт.')
  await expect(sheet.getByTestId('materials-submit')).toHaveCount(0)
  await expect(sheet.getByTestId('materials-description')).toHaveValue(SOLUTION) // still there to be copied
  await checkScreen(page, sheet)
  await sheet.getByRole('button', { name: 'Закрыть' }).last().click()
  await expect(sheet).toHaveCount(0)
  await expectState(page, 'judging')
  await expect(page.getByTestId('materials-submitted')).toHaveCount(0)
  expect(await placeOf(team)).toMatchObject({ submission_work_id: null, submitted_at: null })

  // The deadline comes before the end of the hackathon
  const late = await createHackathon({ status: 'in_progress', submission_deadline: inMinutes(-1) })
  const pair = await createTeam(lead, { members: [mate] })
  await addPlace(late, pair)
  await openHackathon(page, late, 'submissionClosed')
  await expect(pill(page)).toHaveText('Идёт')
  await expect(page.getByTestId('hackathon-closed')).toHaveText('Приём материалов закрыт.')
  await expect(page.getByTestId('hackathon-upload')).toHaveCount(0)
})

test.describe('the answer is lost on its way', () => {
  test.use({ serviceWorkers: 'block' }) // for `loseNextAnswer`

  // P4-S15
  test('sending the materials again after a lost answer is quiet: they are in already', async ({ page }) => {
    const [lead, mate] = await newStudents(2)
    const team = await createTeam(lead, { members: [mate] })
    const hackathon = await createHackathon({ status: 'in_progress' })
    await addPlace(hackathon, team)
    await fillMaterials(team, hackathon)
    await signIn(page, lead)
    await openHackathon(page, hackathon, 'upload')
    const sheet = await openMaterials(page)
    await sheet.getByTestId('materials-submit').click()
    const question = sheet.getByTestId('materials-confirm')
    await loseNextAnswer(page)
    await question.getByTestId('confirm-sheet-confirm').click()
    await expect.poll(async () => (await placeOf(team))!.submitted_at).not.toBeNull()
    const place = await placeOf(team)
    await expect(question).toContainText('Не получилось. Попробуйте ещё раз.')
    await question.getByTestId('confirm-sheet-confirm').click()
    await expect(sheet).toHaveCount(0)
    await expectState(page, 'submitted')
    await expect(page.getByTestId('materials-submitted')).toBeVisible()
    expect(await placeOf(team)).toEqual(place)
  })
})

// P4-S13, S16
test('an announced hackathon is changed, opens no earlier than it says, and can be deleted', async ({ page }) => {
  const teacher = await newTeacher()
  const hackathon = await createHackathon({
    teacher,
    status: 'announced',
    registration_opens_at: inMinutes(2 * DAY),
    registration_closes_at: inMinutes(5 * DAY),
  })
  await signIn(page, teacher)
  await openHackathon(page, hackathon, 'readOnly')
  await expect(pill(page)).toHaveText('Скоро')
  await expect(page.getByTestId('organiser-next-status')).toHaveText('Открыть регистрацию')
  await page.getByTestId('organiser-next-status').click()
  const early = page.getByTestId('status-too-early')
  await expect(early).toContainText('Регистрация начнётся позже. Откройте её тогда на странице хакатона.')
  await expect(page.getByTestId('status-confirm')).toHaveCount(0)
  await checkScreen(page, early)
  await early.getByRole('button', { name: 'Закрыть' }).click()
  await expect(early).toHaveCount(0)

  await page.getByTestId('organiser-edit').click()
  await expect(page).toHaveURL(new RegExp(`edit=${hackathon.id}$`))
  await expect(page.getByTestId('hb-title')).toHaveValue(hackathon.title)
  await expect(page.getByTestId('hb-open-now')).toHaveCount(0)
  await type(page.getByTestId('hb-title'), `${hackathon.title} 2`)
  await page.getByTestId('hb-publish').click()
  await expect(toast(page, 'Сохранено')).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/hackathons/${hackathon.id}$`))
  await expect(page.getByRole('heading', { level: 1, name: `${hackathon.title} 2` })).toBeVisible()

  await page.getByTestId('organiser-edit').click()
  await page.getByTestId('hb-delete').click()
  const question = page.getByTestId('hb-delete-sheet')
  await expect(question).toContainText('Это нельзя отменить.')
  await question.getByTestId('confirm-sheet-confirm').click()
  await expect(page).toHaveURL(/\/teacher\/hackathons$/)
  await expect(toast(page, 'Хакатон удалён')).toBeVisible()
  await expect(page.getByTestId('teacher-hackathons-list')).toBeVisible()
  await expect(page.locator(`[data-testid="teacher-hackathon"][data-id="${hackathon.id}"]`)).toHaveCount(0)
  const { count } = await service.from('hackathons').select('id', { count: 'exact', head: true }).eq('id', hackathon.id)
  expect(count).toBe(0)
})

// §9 manual QA 11 and 12 · R5, N9. The seeded hackathon is the public one: another would stand on the showcase meanwhile.
test('an unconfirmed student and the committee read the announcement and nothing about the teams', async ({
  page,
  browser,
}) => {
  test.slow()
  const [lead, mate] = await newStudents(2)
  const team = await createTeam(lead, { members: [mate] })
  const inner = await createHackathon()
  await addPlace(inner, team)
  const visibleTo = async ({ client }: Pick<typeof lead, 'client'>) => {
    const { data, error } = await client.from('hackathon_teams').select('team_id').eq('hackathon_id', inner.id)
    if (error) throw error
    return data
  }
  expect(await visibleTo(mate)).toEqual([{ team_id: team.id }])

  const student = await newStudent({ verified: false })
  await signIn(page, student)
  await open(page, '/hackathons')
  await expect(card(page, { id: SEEDED })).toBeVisible()
  await expect(card(page, inner)).toHaveCount(0)
  expect(await visibleTo(student)).toEqual([])
  await openHackathon(page, { id: SEEDED }, 'readOnly')
  await expect(page.getByTestId('hackathon-read-only')).toHaveText('Участвовать можно, когда школа подтвердит тебя.')
  await expect(page.getByTestId('confirm-school-card')).toBeVisible()

  const reader = await signInAs(browser, account('admissions@demo-university.test'), '/hackathons')
  await expect(reader).toHaveURL(/\/committee$/) // no list of its own
  await openHackathon(reader, { id: SEEDED }, 'readOnly')
  await expect(reader.getByTestId('hackathon-stages')).toBeVisible()
  await expect(reader.getByTestId('hackathon-read-only')).toHaveCount(0) // nobody asked whether they may take part
  for (const view of [page, reader]) {
    await expect(view.getByTestId('hackathon-actions')).toHaveCount(0)
    await expect(view.getByTestId('organiser-panel')).toHaveCount(0)
    await checkScreen(view, view.getByTestId('hackathon-stages'))
    await open(view, `/hackathons/${inner.id}`)
    await expect(view.locator('[data-testid="status-screen"][data-kind="notFound"]')).toBeVisible()
    await expect(view.locator('body')).not.toContainText(inner.title)
  }
  await reader.close()
})
