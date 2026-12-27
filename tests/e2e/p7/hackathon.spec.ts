import { expect, test, type Locator, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { createOfficer, dropCommittee } from '../fixtures/committee'
import { createSchool, join, newsOf, type Member } from '../fixtures/moderation'
import {
  certificatesOf,
  checkScreen,
  createFinal,
  createHackathon,
  createTeam,
  finishHackathon,
  handIn,
  outcomeOf,
  prepareMaterials,
  unconfirm,
  type Hackathon,
  type Team,
} from '../fixtures/results'
import { signIn, signInAs } from '../fixtures/sign-in'
import { loseNextAnswer } from '../fixtures/teams'
import { clientFor, service } from '../fixtures/users'
import { hydrated, pick } from '../helpers'

// P7-S4 · US-HACK-05, F3.3, F4.1, P2.1, N5, N9: the end of a hackathon (§9.3). The places, the question before, the
// certificates that the members find, and what a guest reads of it. Every test has a school of its own, which goes
// afterwards.
test.afterEach(dropCommittee) // the schools with everybody in them as well

const open = async (page: Page, path: string) => {
  await page.goto(path)
  await hydrated(page)
}
/** What the page offers this reader: `register`, `upload`, `certificate`, `results`, `readOnly` … */
const expectState = (page: Page, state: string) =>
  expect(page.locator(`[data-testid="hackathon-detail"][data-state="${state}"]`)).toBeVisible()
const openHackathon = async (page: Page, { id }: Hackathon, state: string) => {
  await open(page, `/hackathons/${id}`)
  await expectState(page, state)
}
const pill = (page: Page) => page.getByTestId('hackathon-status')
const toast = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })
const notified = (page: Page, text: string) => page.getByTestId('notification-item').filter({ hasText: text })
const notFound = (page: Page) => page.locator('[data-testid="status-screen"][data-kind="notFound"]')

/** The organiser's next step, and the question before it */
const step = async (page: Page, name: string) => {
  await expect(page.getByTestId('organiser-next-status')).toHaveText(name)
  await page.getByTestId('organiser-next-status').click()
  await page.getByTestId('status-confirm').click()
  await expect(toast(page, 'Статус обновлён')).toBeVisible()
}

// «Итоги» of the organiser -----------------------------------------------------------------------------------------

const place = (page: Page, n: number) => page.getByTestId(`organiser-place-${n}`)
/** The list of teams that a place opens, once it has slid up */
const teamsFor = async (page: Page, n: number) => {
  await place(page, n).click()
  const list = page.getByRole('dialog', { name: `${n} место` })
  await expect(list.getByRole('radio').last()).toBeInViewport({ ratio: 1 })
  return list
}
const choose = async (page: Page, n: number, { name }: Pick<Team, 'name'>) => {
  const list = await teamsFor(page, n)
  await pick(list.getByRole('radio', { name }))
  await expect(list).toBeHidden()
  await expect(place(page, n)).toHaveText(name)
}
const NOBODY = { name: 'Не выбрано' }
/** «Завершить и выдать грамоты», and what is asked before it happens */
const ask = async (page: Page) => {
  await page.getByTestId('organiser-finish').click()
  const question = page.getByTestId('organiser-finish-sheet')
  await expect(question).toContainText('Завершить хакатон?')
  return question
}
const confirm = (page: Page) => page.getByTestId('organiser-finish-confirm').click()
const rows = (part: Locator) => part.getByRole('listitem')
/** «1 место  Команда», as the page says it to everybody who may read it */
const places = (...teams: Pick<Team, 'name'>[]) => teams.map(({ name }, i) => `${i + 1} место${name}`)
const finished = async (page: Page, ...teams: Pick<Team, 'name'>[]) => {
  await expect(pill(page)).toHaveText('Завершён')
  await expect(rows(page.getByTestId('organiser-results'))).toHaveText(places(...teams))
  await expect(page.getByTestId('organiser-finish')).toHaveCount(0)
}

/** What this person has got at this hackathon: `hackathon`, and `award 1` for the first place */
const earned = async (hackathon: Hackathon, { id }: Member) =>
  (await certificatesOf(hackathon))
    .filter(({ recipient_id }) => recipient_id === id)
    .map(({ kind, snapshot }) => [kind, (snapshot as { place?: number }).place].filter(Boolean).join(' '))
    .sort()

// P4-S13…S16, P7-S4 · F3.3, F4.1, F4.2
test('an organiser leads the teams from the registration to the results, and every member finds the certificates', async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000) // two people, four stages, and what comes after them
  const school = await createSchool()
  const [teacher, lead, mate, second, third] = await Promise.all([
    join(school, { role: 'teacher' }),
    join(school),
    join(school),
    join(school),
    join(school),
  ])
  const { data: partner } = await service.from('partners').select('id, name_ru').eq('slug', 'bi-group').single()
  const hackathon = await createHackathon(teacher, { status: 'announced', partner_id: partner!.id })
  const winners = await createTeam(lead, mate)
  const others = [await createTeam(second), await createTeam(third)] as const

  await signIn(page, teacher)
  await openHackathon(page, hackathon, 'readOnly')
  await step(page, 'Открыть регистрацию')
  await expect(pill(page)).toHaveText('Регистрация открыта')

  const theirs = await signInAs(browser, lead, '/notifications')
  await notified(theirs, `Открыта регистрация на хакатон «${hackathon.title}».`).click()
  await expectState(theirs, 'register')
  await theirs.getByTestId('hackathon-register').click()
  await expect(theirs.getByTestId('register-sheet')).toContainText(`Зарегистрировать «${winners.name}»?`)
  await theirs.getByTestId('register-confirm').click()
  await expectState(theirs, 'registered')
  for (const team of others) {
    const { error } = await (
      await clientFor(team.members[0])
    ).rpc('register_hackathon_team', { p_hackathon_id: hackathon.id, p_team_id: team.id })
    expect(error).toBeNull()
  }

  await openHackathon(page, hackathon, 'readOnly')
  await expect(page.getByTestId('organiser-panel')).toContainText('Команды (3)')
  await step(page, 'Начать')
  await prepareMaterials(hackathon, winners)
  await openHackathon(theirs, hackathon, 'upload')
  await theirs.getByTestId('hackathon-upload').click()
  await theirs.getByTestId('materials-submit').click()
  await theirs.getByTestId('materials-confirm').getByTestId('confirm-sheet-confirm').click()
  await expectState(theirs, 'submitted')
  for (const team of others) await handIn(hackathon, team)

  await openHackathon(page, hackathon, 'readOnly')
  await expect(page.getByTestId('organiser-places')).toHaveCount(0) // while the teams work there is nothing to decide
  await step(page, 'Подвести итоги')
  await expect(pill(page)).toHaveText('Итоги готовятся')
  await choose(page, 1, winners)
  await choose(page, 2, others[1])
  await choose(page, 3, others[0])
  await checkScreen(page, page.getByTestId('organiser-places'))
  const question = await ask(page)
  await expect(question).toContainText('Участники команд с финальными материалами получат грамоты, призёры — награды.')
  await expect(question).toContainText('Итоги нельзя изменить.')
  const inOrder = [winners, others[1], others[0]] as const
  for (const row of places(...inOrder))
    await expect(question.getByTestId('organiser-question-places')).toContainText(row)
  await checkScreen(page, question)
  await confirm(page)
  await expect(toast(page, 'Грамоты выданы: 8')).toBeVisible() // four people, each with a certificate and an award
  await expect(question).toHaveCount(0)
  await finished(page, ...inOrder)
  await checkScreen(page, page.getByTestId('organiser-results'))
  expect(await outcomeOf(hackathon)).toEqual({
    status: 'finished',
    places: { 1: winners.id, 2: others[1].id, 3: others[0].id },
  })
  for (const [person, award] of [
    [lead, 'award 1'],
    [mate, 'award 1'],
    [third, 'award 2'],
    [second, 'award 3'],
  ] as const)
    expect(await earned(hackathon, person)).toEqual([award, 'hackathon'])

  // The lead: from the news to the hackathon, its results and the certificates
  await open(theirs, '/notifications')
  await expect(notified(theirs, `Новая грамота: «${hackathon.title}».`)).toHaveCount(2)
  await openHackathon(theirs, hackathon, 'certificate')
  await theirs.getByTestId('hackathon-results').click()
  await expect(rows(theirs.getByTestId('results-sheet'))).toHaveText(places(...inOrder))
  await checkScreen(theirs, theirs.getByTestId('results-sheet'))
  await theirs.getByTestId('results-sheet').getByRole('button', { name: 'Закрыть' }).last().click()
  await theirs.getByTestId('hackathon-certificate').click()
  await expect(theirs).toHaveURL(/\/me\/certificates$/)
  await theirs.getByTestId('first-certificate').getByRole('button', { name: 'Открыть' }).click()
  const cards = theirs.getByTestId('certificate-card').filter({ hasText: hackathon.title })
  await expect(cards).toHaveCount(2)
  for (const [kind, heading, about] of [
    ['Награда', 'Награда', `${hackathon.title} · 1 место`],
    ['Хакатон', 'Грамота за хакатон', hackathon.title],
  ] as const) {
    await cards.filter({ has: theirs.getByText(kind, { exact: true }) }).click()
    const sheet = theirs.getByTestId('certificate-sheet')
    await expect(sheet.getByRole('heading', { name: heading })).toBeVisible()
    await expect(sheet.getByText(about, { exact: true }).last()).toBeVisible()
    // The school, and the partner of the hackathon: by its seal, or by its name when there is no picture
    await expect(rows(sheet.getByTestId('certificate-issuers'))).toHaveCount(2)
    const seal = rows(sheet.getByTestId('certificate-issuers')).last()
    await expect(seal.getByAltText(partner!.name_ru).or(seal.getByText(partner!.name_ru))).toBeVisible()
    await expect(sheet.getByTestId('certificate-pdf')).toBeVisible()
    await sheet.getByRole('button', { name: 'Закрыть' }).click()
    await expect(sheet).toHaveCount(0)
  }
  await theirs.close()
})

// P7-S4 · §9.3: «second click → no new certificates»
test('two taps, or a second try in a tab that is still old, issue every certificate only once', async ({ page }) => {
  const { teacher, hackathon, teams } = await createFinal([{ people: 2 }])
  const [team] = teams
  await signIn(page, teacher)
  const old = await page.context().newPage()
  for (const tab of [page, old]) {
    await openHackathon(tab, hackathon, 'readOnly')
    await choose(tab, 1, team)
    await ask(tab)
  }
  await page.getByTestId('organiser-finish-confirm').dblclick()
  await expect(toast(page, 'Грамоты выданы: 4')).toHaveCount(1) // for both of them a certificate and an award
  await finished(page, team)
  const issued = await certificatesOf(hackathon)
  expect(issued.map(({ kind }) => kind)).toEqual(['hackathon', 'hackathon', 'award', 'award'])

  await confirm(old)
  await expect(toast(old, 'Грамоты выданы: 4')).toBeVisible()
  await finished(old, team)
  expect(await certificatesOf(hackathon)).toEqual(issued)
  for (const member of team.members)
    expect((await newsOf(member)).filter((kind) => kind === 'certificate.issued')).toHaveLength(2)
})

test.describe('with a weak network', () => {
  test.use({ serviceWorkers: 'block' }) // for `loseNextAnswer`

  // P7-S4 · N5: done, and nobody was told
  test('when the answer gets lost, the question stays open, and the next press shows what was decided', async ({
    page,
  }) => {
    const { teacher, hackathon, teams } = await createFinal([{}, {}])
    const [first, second] = teams
    await signIn(page, teacher)
    await openHackathon(page, hackathon, 'readOnly')
    await choose(page, 1, second)
    const question = await ask(page)
    await loseNextAnswer(page)
    await confirm(page)
    await expect(question).toContainText('Не получилось. Попробуйте ещё раз.')
    const issued = await certificatesOf(hackathon)
    expect(issued).toHaveLength(3)

    await confirm(page)
    await expect(toast(page, 'Грамоты выданы: 3')).toBeVisible()
    await finished(page, second)
    expect(await certificatesOf(hackathon)).toEqual(issued)
    expect(await earned(hackathon, first.members[0])).toEqual(['hackathon'])
  })
})

// P7-S4 · «different places after finishing → Итоги уже опубликованы»
test('two organisers end it at the same moment with different places: one decides, the other one reads that', async ({
  page,
  browser,
}) => {
  const { school, teacher, hackathon, teams } = await createFinal([{}, {}])
  const deputy = await join(school, { role: 'school_admin' })
  await signIn(page, teacher)
  await openHackathon(page, hackathon, 'readOnly')
  const other = await signInAs(browser, deputy, `/hackathons/${hackathon.id}`)
  const organisers = [
    { page, order: teams },
    { page: other, order: teams.toReversed() },
  ]
  for (const { page, order } of organisers) {
    await choose(page, 1, order[0]!)
    await choose(page, 2, order[1]!)
    await ask(page)
  }
  const answers = Promise.all(organisers.map(({ page }) => page.getByTestId('toast').textContent()))
  await Promise.all(organisers.map(({ page }) => confirm(page)))
  expect((await answers).sort()).toEqual(['Грамоты выданы: 4', 'Итоги уже опубликованы'])

  const { status, places: stored } = await outcomeOf(hackathon)
  expect(status).toBe('finished')
  const { order } = organisers.find(({ order }) => order[0]!.id === stored[1])!
  expect(stored).toEqual({ 1: order[0]!.id, 2: order[1]!.id })
  for (const { page } of organisers) {
    await finished(page, ...order)
    await expect(page.getByTestId('organiser-finish-sheet')).toHaveCount(0)
  }
  for (const [i, { members }] of order.entries())
    expect(await earned(hackathon, members[0])).toEqual([`award ${i + 1}`, 'hackathon'])
  await other.close()
})

// P7-S4, G1 · docs/01 §7.7: certificates are for confirmed students
test('a member whom the school has not confirmed gets no certificate, and the organiser reads it before and after', async ({
  page,
  browser,
}) => {
  const { teacher, hackathon, teams } = await createFinal([{ people: 3 }])
  const [team] = teams
  const stranger = team.members.at(-1)!
  await unconfirm(stranger)
  await signIn(page, teacher)
  await openHackathon(page, hackathon, 'readOnly')
  await choose(page, 1, team)
  const sentence = '1 участник останется без грамоты: школа его не подтвердила.'
  await expect(await ask(page)).toContainText(sentence)
  await confirm(page)
  await expect(toast(page, 'Грамоты выданы: 4')).toBeVisible()
  await expect(page.getByTestId('organiser-left-out')).toHaveText(sentence)
  await checkScreen(page, page.getByTestId('organiser-left-out'))
  for (const member of team.members)
    expect(await earned(hackathon, member)).toEqual(member === stranger ? [] : ['award 1', 'hackathon'])
  expect(await newsOf(stranger)).not.toContain('certificate.issued')

  const theirs = await signInAs(browser, stranger, '/me/certificates')
  await expect(theirs.getByTestId('certificates')).toContainText('Здесь появятся грамоты.')
  await theirs.close()
})

// P7-S4 · «only teams with final materials can have a place», and only they get certificates
test('a team that has sent no materials can be given no place and gets no certificate, but reads the results', async ({
  page,
  browser,
}) => {
  const { teacher, hackathon, teams } = await createFinal([{}, { late: true }])
  const [winners, late] = teams
  await signIn(page, teacher)
  await openHackathon(page, hackathon, 'readOnly')
  const list = await teamsFor(page, 1)
  await expect(list.getByRole('radio', { name: late.name })).toBeDisabled()
  await expect(list).toContainText('нет материалов')
  await checkScreen(page, list)
  // Past the page the database refuses it, and nothing has happened
  expect(await finishHackathon(teacher, hackathon, late)).toBe('invalid_input')
  expect(await outcomeOf(hackathon)).toEqual({ status: 'judging', places: {} })

  await pick(list.getByRole('radio', { name: winners.name }))
  await ask(page)
  await confirm(page)
  await expect(toast(page, 'Грамоты выданы: 2')).toBeVisible()
  await finished(page, winners)
  expect(await earned(hackathon, late.members[0])).toEqual([])

  const theirs = await signInAs(browser, late.members[0], `/hackathons/${hackathon.id}`)
  await expectState(theirs, 'results')
  await expect(theirs.getByTestId('hackathon-certificate')).toHaveCount(0)
  await theirs.getByTestId('hackathon-results').click()
  await expect(rows(theirs.getByTestId('results-sheet'))).toHaveText(places(winners))
  await theirs.close()
})

// P7-S4 · docs/03 §6.4: one team, one place
test('the same team on two places is refused at the second one, before anything is asked', async ({ page }) => {
  const { teacher, hackathon, teams } = await createFinal([{}, {}])
  const [first, second] = teams
  await signIn(page, teacher)
  await openHackathon(page, hackathon, 'readOnly')
  await choose(page, 1, first)
  await choose(page, 2, first)
  await page.getByTestId('organiser-finish').click()
  await expect(page.getByTestId('organiser-places')).toContainText('Одна команда — одно место.')
  await expect(place(page, 2)).toBeFocused()
  await expect(page.getByTestId('organiser-finish-sheet')).toHaveCount(0)

  // Taken away again, the second place stays empty: that is allowed, and the question says so
  await choose(page, 2, NOBODY)
  await choose(page, 3, second)
  const question = await ask(page)
  for (const row of [`1 место${first.name}`, '2 местоНе выбрано', `3 место${second.name}`])
    await expect(question.getByTestId('organiser-question-places')).toContainText(row)
  expect(await outcomeOf(hackathon)).toEqual({ status: 'judging', places: {} })
  await page.getByTestId('confirm-sheet-cancel').click()
  await expect(question).toHaveCount(0)
  expect(await certificatesOf(hackathon)).toEqual([])
})

// P7-S4, G1: a hackathon that nobody has finished can still be closed
test('without any materials the hackathon ends with no places and no certificates, and that is what is asked', async ({
  page,
}) => {
  const { teacher, hackathon, teams } = await createFinal([{ late: true }])
  await signIn(page, teacher)
  await openHackathon(page, hackathon, 'readOnly')
  await expect(page.getByTestId('organiser-no-materials')).toHaveText(
    'Ни одна команда не сдала материалы — грамоты не выдаются.',
  )
  await expect(place(page, 1)).toHaveCount(0)
  await checkScreen(page, page.getByTestId('organiser-no-materials'))
  await expect(await ask(page)).toContainText('Материалов нет, поэтому грамот не будет. Это нельзя отменить.')
  await confirm(page)
  await expect(toast(page, 'Статус обновлён')).toBeVisible()
  await expect(pill(page)).toHaveText('Завершён')
  await expect(page.getByTestId('organiser-results')).toHaveText('Призовые места не назначены.')
  expect(await outcomeOf(hackathon)).toEqual({ status: 'finished', places: {} })
  expect(await certificatesOf(hackathon)).toEqual([])
  expect(await newsOf(teams[0].members[0])).not.toContain('certificate.issued')
})

// P7-S4: the organiser has been told «Итоги нельзя изменить.», so nobody may be told to wait for them
test('after an end without places a student reads that there are none, not that the results are still to come', async ({
  page,
}) => {
  const { teacher, hackathon, teams } = await createFinal([{ late: true }])
  expect(await finishHackathon(teacher, hackathon)).toBe(0)
  await signIn(page, teams[0].members[0])
  await openHackathon(page, hackathon, 'results')
  await expect(pill(page)).toHaveText('Завершён')
  await expect(page.getByTestId('hackathon-actions')).toHaveText('Призовые места не назначены.')
})

// P7-S4: «Участвовать можно, когда школа подтвердит тебя.» is said only as long as that is so
test('after the end a member whom the school has not confirmed does not read that taking part is still possible', async ({
  page,
}) => {
  // Whom the school has not confirmed only finds the public ones
  const { teacher, hackathon, teams } = await createFinal([{ people: 2 }], { visibility: 'public' })
  const [team] = teams
  const stranger = team.members.at(-1)!
  await unconfirm(stranger)
  const expectNoInvitation = async () => {
    await expect(page.getByTestId('hackathon-detail')).not.toContainText('Участвовать можно')
    await expect(page.getByTestId('confirm-school-card')).toHaveCount(0)
  }
  await signIn(page, stranger)
  await openHackathon(page, hackathon, 'judging')
  await expectNoInvitation()

  expect(await finishHackathon(teacher, hackathon, team)).toBe(2)
  await openHackathon(page, hackathon, 'results')
  await expect(pill(page)).toHaveText('Завершён')
  await expectNoInvitation()
  // The teams are hidden from them, who has won is not
  await page.getByTestId('hackathon-results').click()
  await expect(rows(page.getByTestId('results-sheet'))).toHaveText(places(team))
})

// P7-S4 · §9.3, N9, P2.1
test('a guest reads the places after the end, by the names of the teams and of nobody in them', async ({ page }) => {
  const { teacher, hackathon, teams } = await createFinal([{ people: 2 }, {}], {
    visibility: 'public',
    min_team_size: 2,
  })
  const openSheet = async () => {
    await open(page, `/explore?q=${encodeURIComponent(hackathon.title)}`)
    await page.locator(`[data-testid="hackathon-card"][data-id="${hackathon.id}"]`).getByRole('button').click()
    const sheet = page.getByTestId('hackathon-sheet')
    await expect(sheet).toContainText('Команды 2–4 человека · Команд: 2')
    return sheet
  }
  const before = await openSheet()
  await expect(before).toContainText('Итоги готовятся')
  await expect(before.getByTestId('hackathon-results')).toHaveCount(0)

  expect(await finishHackathon(teacher, hackathon, ...teams)).toBe(6)
  const after = await openSheet()
  await expect(after).toContainText('Завершён')
  await expect(rows(after.getByTestId('hackathon-results'))).toHaveText(places(...teams))
  await checkScreen(page, after)

  // Not even in what the server sends besides
  const sent = await (await page.request.get(page.url())).text()
  expect(sent).toContain(teams[0].name)
  for (const { members } of teams)
    for (const { id, firstName, lastName, pseudonym } of members)
      for (const secret of [id, firstName, lastName, pseudonym]) expect(sent).not.toContain(secret)
})

// P7-S4 · docs/03 §6.4: staff of the school and the admin
test('nobody but the organisers can end a hackathon, and nobody else sees their panel', async ({ page }) => {
  const { school, hackathon, teams } = await createFinal([{}], { visibility: 'public' })
  const elsewhere = await createSchool()
  const [waiting, colleague, deputy, officer] = await Promise.all([
    join(school, { role: 'teacher', waits: true }),
    join(elsewhere, { role: 'teacher' }),
    join(elsewhere, { role: 'school_admin' }),
    createOfficer(),
  ])
  for (const person of [teams[0].members[0], waiting, colleague, deputy, officer])
    expect(await finishHackathon(person, hackathon, teams[0])).toBe('forbidden')
  expect(await outcomeOf(hackathon)).toEqual({ status: 'judging', places: {} })
  expect(await certificatesOf(hackathon)).toEqual([])

  await signIn(page, colleague)
  await openHackathon(page, hackathon, 'readOnly')
  await expect(pill(page)).toHaveText('Итоги готовятся')
  await expect(page.getByTestId('organiser-panel')).toHaveCount(0)
  await expect(page.getByTestId('organiser-places')).toHaveCount(0)
})

// P4 §6 · the layout above the skeleton: a page that has begun to stream could only say 200
test('an address without a hackathon, or with one of another school, answers with the status 404', async ({ page }) => {
  const [mine, foreign] = await Promise.all([createFinal([]), createFinal([])])
  await signIn(page, await join(mine.school))
  const status = async (id: string) => (await page.goto(`/hackathons/${id}`))!.status()
  expect(await status(mine.hackathon.id)).toBe(200)
  await expect(page.getByRole('heading', { name: mine.hackathon.title })).toBeVisible()

  for (const id of [randomUUID(), 'no-such-hackathon', foreign.hackathon.id]) {
    expect(await status(id), id).toBe(404)
    await expect(notFound(page)).toBeVisible()
    await expect(page.getByText(foreign.hackathon.title)).toHaveCount(0)
  }
  await checkScreen(page, notFound(page))
})
