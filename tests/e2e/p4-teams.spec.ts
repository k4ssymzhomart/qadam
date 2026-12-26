import { expect, test, type Locator, type Page } from '@playwright/test'
import { uniqueWord } from './fixtures/actions'
import { signIn, signInAs } from './fixtures/sign-in'
import {
  addApplication,
  addPlace,
  applicationsOf,
  createDraft,
  createHackathon,
  createTeam,
  dropTeams,
  loseNextAnswer,
  membersOf,
  newStudent,
  newStudents,
  newTeacher,
  rolesOf,
  teamRow,
  type TestTeam,
} from './fixtures/teams'
import { account, dropWaiting, service } from './fixtures/users'
import { hydrated, overflows, pick, smallTargets, squeezed } from './helpers'

test.afterEach(dropTeams)
test.afterEach(dropWaiting)

// P4-S9…S12 · F3.2, N9: the call of a team, applications and who is in it (§9.2). People and teams are new in every test:
// the seeded ones stay as they are, and the lists also hold what other tests have opened.
type Id = { id: string }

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
const openTeam = (page: Page, { id }: Id) => open(page, `/teams/${id}`)

const card = (page: Page, { id }: Id) => page.locator(`[data-testid="team-call-card"][data-id="${id}"]`)
const memberRow = (page: Page, { id }: Id) => page.locator(`[data-testid="team-member"][data-id="${id}"]`)
const applicationRow = (page: Page, id: string) => page.locator(`[data-testid="application-row"][data-id="${id}"]`)
/**
 * What the reader can do with the team: `apply`, `pending`, `declined`, `member`, `owner` … Visible, because a part of the
 * page that has arrived waits hidden for a moment until React puts it in its place.
 */
const expectState = (page: Page, state: string) =>
  expect(page.locator(`[data-testid="team-panel"][data-state="${state}"]`)).toBeVisible()
/** The team or the work whose page this is */
const idIn = (page: Page) => new URL(page.url()).pathname.split('/').at(-1)!
const toast = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })
const notified = (page: Page, text: string) => page.getByTestId('notification-item').filter({ hasText: text })

const statusesOf = async (team: Id, student: Id) => (await applicationsOf(team, student)).map(({ status }) => status)
const peopleOf = async (team: Id) => (await membersOf(team)).map(({ user_id }) => user_id)

// P4-S9, S10, S11
test('a call for a designer: contacts are refused, the application is accepted, the team is full', async ({
  page,
  browser,
}) => {
  test.slow() // two people, one after the other
  const [lead, designer] = await newStudents(2)
  const name = `Тестовая команда ${uniqueWord()}`
  await signIn(page, lead)
  await open(page, '/projects?seg=teams')
  await checkScreen(page, page.getByTestId('teams-open'))

  await page.getByTestId('teamcall-open').click()
  const call = page.getByTestId('teamcall-sheet')
  await call.getByTestId('teamcall-submit').click()
  await expect(call).toContainText('Название команды — от 2 до 80 символов.')
  await expect(call).toContainText('Добавь хотя бы одну роль.')
  await call.getByTestId('teamcall-name').fill(name)
  await call.getByTestId('teamcall-role-designer').click()
  await expect(call.getByTestId('teamcall-row')).toHaveCount(1)
  await expect(call.getByTestId('teamcall-role-slots')).toHaveValue('1')
  await checkScreen(page, call)
  await call.getByTestId('teamcall-submit').click()
  await expect(page).toHaveURL(/\/teams\/[0-9a-f-]{36}$/)
  const team = { id: idIn(page) }
  await expectState(page, 'owner')
  await expect(page.getByTestId('team-page')).toContainText(name)
  await expect(page.getByTestId('team-role')).toContainText('1 место')
  await checkScreen(page, page.getByTestId('team-role'))
  expect(await membersOf(team)).toEqual([{ user_id: lead.id, is_lead: true, role_title: 'lead' }])

  const theirs = await signInAs(browser, designer, '/projects?seg=teams')
  await card(theirs, team).getByRole('link', { name }).click()
  await expect(theirs).toHaveURL(new RegExp(`/teams/${team.id}$`))
  await expectState(theirs, 'apply')
  await checkScreen(theirs, theirs.getByTestId('team-apply'))
  await theirs.getByTestId('team-apply').click()
  const form = theirs.getByTestId('apply-sheet')
  const message = form.getByTestId('apply-message')
  await expect(form.getByRole('radio', { name: 'Дизайнер' })).toBeChecked() // the only free role
  await message.fill('Пишите мне: test@example.com')
  await form.getByTestId('apply-submit').click()
  await expect(form).toContainText('Без ссылок и контактов — познакомитесь в школе.')
  await expect(message).toBeFocused()
  await checkScreen(theirs, form)
  expect(await applicationsOf(team, designer)).toEqual([])
  await message.fill('Рисую в Figma')
  await form.getByTestId('apply-submit').click()
  await expect(theirs.getByTestId('team-status')).toHaveText('Заявка отправлена')
  await expect(theirs.getByTestId('team-apply')).toHaveCount(0)
  await expect(form).toHaveCount(0)

  await open(page, '/notifications')
  await notified(page, `Новая заявка в «${name}»: Дизайнер.`).click()
  await expect(page).toHaveURL(new RegExp(`/teams/${team.id}$`))
  await expect(page.getByTestId('team-applications')).toHaveText('Заявки (1)')
  await page.getByTestId('team-applications').click()
  const applications = page.getByTestId('applications-sheet')
  const row = applications.getByTestId('application-row')
  for (const words of [designer.displayName, '9 класс', 'Дизайнер', 'Рисую в Figma'])
    await expect(row).toContainText(words)
  await checkScreen(page, row)
  await row.getByTestId('application-accept').click()
  await expect(applications).toContainText(`${designer.displayName} в команде`)
  await expect(applications).toContainText('Новых заявок нет.')
  await applications.getByRole('button', { name: 'Закрыть' }).last().click()
  await expect(applications).toHaveCount(0)

  await expect(memberRow(page, designer)).toContainText(designer.displayName)
  await expect(memberRow(page, designer)).toContainText('Дизайнер')
  await expect(page.getByTestId('team-role')).toContainText('Собрано')
  await expect(page.getByTestId('team-full')).toHaveText('Команда собрана')
  expect(await applicationsOf(team, designer)).toEqual([
    { status: 'accepted', message: 'Рисую в Figma', decided_by: lead.id },
  ])
  expect((await membersOf(team)).at(-1)).toEqual({ user_id: designer.id, is_lead: false, role_title: 'designer' })

  await open(theirs, '/notifications')
  await notified(theirs, `Тебя приняли в команду «${name}».`).click()
  await expectState(theirs, 'member')
  await expect(theirs.getByTestId('team-status')).toHaveText('Ты в команде')
  await theirs.close()
})

// P4-S9 · N5
test('a call opened from a work makes it the work of the team; an anonymous one says why it cannot', async ({
  page,
}) => {
  const author = await newStudent()
  const work = await createDraft(author)
  const secret = await createDraft(author, { author_display: 'anonymous' })
  await signIn(page, author)
  await open(page, `/projects/${secret.id}`)
  const start = page.getByTestId('teamcall-open')
  await checkScreen(page, start)
  await expect(start).toHaveAttribute('aria-disabled', 'true')
  await expect(start).toHaveAccessibleDescription(
    'Анонимная работа не может искать команду: участникам важно знать, к кому они идут.',
  )
  await start.click({ force: true })
  await expect(page.getByTestId('teamcall-sheet')).toHaveCount(0)

  await open(page, `/projects/${work.id}`)
  await start.click()
  const call = page.getByTestId('teamcall-sheet')
  await expect(call.getByTestId('teamcall-work')).toHaveCount(0) // it is known for which one
  await call.getByTestId('teamcall-name').fill(`Команда ${uniqueWord()}`)
  await call.getByTestId('teamcall-role-analyst').click()
  await call.getByTestId('teamcall-submit').click()
  await expect(page).toHaveURL(/\/teams\/[0-9a-f-]{36}$/)
  const id = idIn(page)
  await page.getByTestId('team-works').getByRole('link', { name: work.title }).click()
  await expect(page.locator(`[data-testid="work-team"][data-id="${id}"]`)).toBeVisible()
  await expect(start).toHaveCount(0) // one work, one team
  const { data } = await service.from('works').select('id, team_id').eq('author_id', author.id)
  expect(new Map(data!.map((row) => [row.id, row.team_id]))).toEqual(
    new Map([
      [work.id, id],
      [secret.id, null],
    ]),
  )
})

// P4-S11 · N9
test('two want one place: one is accepted, the other gets a neutral answer that nobody else sees', async ({
  page,
  browser,
}) => {
  test.slow()
  const [lead, mate, first, second, onlooker] = await newStudents(5)
  const team = await createTeam(lead, { roles: [{ title: 'speaker' }, { title: 'editor' }], members: [mate] })
  const accepted = await addApplication(team, first, { role: 'speaker' })
  const declined = await addApplication(team, second, { role: 'speaker', message: 'Выступаю на дебатах' })
  await signIn(page, lead)
  await openTeam(page, team)
  await page.getByTestId('team-applications').click()
  const sheet = page.getByTestId('applications-sheet')
  await expect(sheet.getByTestId('application-row')).toHaveCount(2)
  await applicationRow(page, accepted).getByTestId('application-accept').click()
  await expect(sheet.getByTestId('application-row')).toHaveCount(1)
  // The place is taken, so there is one answer left for the other one
  await expect(applicationRow(page, declined)).toContainText('В этой роли уже нет мест.')
  await expect(applicationRow(page, declined).getByTestId('application-accept')).toHaveCount(0)
  await applicationRow(page, declined).getByTestId('application-decline').click()
  await expect(sheet).toContainText('Заявка отклонена')
  await expect(sheet).toContainText('Новых заявок нет.')
  expect(await statusesOf(team, first)).toEqual(['accepted'])
  expect(await applicationsOf(team, second)).toEqual([
    { status: 'declined', message: 'Выступаю на дебатах', decided_by: lead.id },
  ])
  expect(await peopleOf(team)).not.toContain(second.id)

  const theirs = await signInAs(browser, second, '/notifications')
  await notified(theirs, 'Команда выбрала другого участника. Посмотри другие команды.').click()
  await expect(theirs).toHaveURL(new RegExp(`/teams/${team.id}$`))
  await expectState(theirs, 'declined')
  await expect(theirs.getByTestId('team-status')).toHaveText('Не в этот раз')
  await expect(theirs.getByTestId('team-apply')).toHaveCount(0) // although «Монтажёр» is free
  await checkScreen(theirs, theirs.getByTestId('team-status'))
  await theirs.getByRole('link', { name: 'Все команды' }).click()
  await expect(theirs).toHaveURL(/\/projects\?seg=teams$/)
  await theirs.close()

  const stranger = await signInAs(browser, onlooker, `/teams/${team.id}`)
  await expectState(stranger, 'apply')
  await expect(stranger.locator('body')).toContainText(first.displayName)
  await expect(stranger.locator('body')).not.toContainText(second.displayName)
  await expect(stranger.locator('body')).not.toContainText('Не в этот раз')
  await stranger.close()
  // Neither the page nor the interface of the database: the other members do not learn it either
  for (const { client } of [onlooker, mate]) {
    const { data, error } = await client.from('team_applications').select('id').eq('team_id', team.id)
    expect({ data, error }).toEqual({ data: [], error: null })
  }
})

// P4-S10
test('a withdrawn application can no longer be accepted; the student may apply again', async ({ page, browser }) => {
  test.slow()
  const [lead, student] = await newStudents(2)
  const team = await createTeam(lead, {
    roles: [{ title: 'designer' }, { title: 'analyst', line: 'Считает результаты опроса' }],
  })
  await signIn(page, student)
  await openTeam(page, team)
  await page.getByTestId('team-apply').click()
  const form = page.getByTestId('apply-sheet')
  await form.getByTestId('apply-submit').click()
  await expect(form).toContainText('Выбери роль.') // two are free: nobody chooses for the student
  await pick(form.getByRole('radio', { name: 'Аналитик' }))
  await form.getByTestId('apply-submit').click()
  await expectState(page, 'pending')
  await expect(form).toHaveCount(0)
  await checkScreen(page, page.getByTestId('team-withdraw'))

  const leads = await signInAs(browser, lead, `/teams/${team.id}`)
  await leads.getByTestId('team-applications').click()
  const row = leads.getByTestId('application-row')
  await expect(row).toContainText('Аналитик')

  await page.getByTestId('team-withdraw').click()
  await expect(toast(page, 'Заявка отозвана')).toBeVisible()
  await expectState(page, 'apply')
  await row.getByTestId('application-accept').click() // the lead still has the old list
  await expect(leads.getByTestId('applications-sheet')).toContainText('Эта заявка больше недоступна.')
  await expect(row).toHaveCount(0)
  expect(await peopleOf(team)).toEqual([lead.id])

  await page.getByTestId('team-apply').click()
  await pick(form.getByRole('radio', { name: 'Дизайнер' }))
  await form.getByTestId('apply-submit').click()
  await expectState(page, 'pending')
  expect(await statusesOf(team, student)).toEqual(['withdrawn', 'pending'])
  await leads.reload()
  await expect(leads.getByTestId('team-applications')).toHaveText('Заявки (1)')
  await leads.close()
})

// P4-S10 · five at a time
test('with five applications waiting a sixth is not possible until one is withdrawn', async ({ page }) => {
  const [lead, student] = await newStudents(2)
  const teams = []
  for (let i = 0; i < 6; i++) teams.push(await createTeam(lead, { roles: [{ title: 'researcher' }] }))
  const [wanted, closed, begun, ...waiting] = teams as [TestTeam, TestTeam, TestTeam, ...TestTeam[]]
  const others = [closed, begun, ...waiting]
  for (const team of others) await addApplication(team, student, { role: 'researcher' })
  // Two leads never answered: one has closed the call, the hackathon of the other has begun
  const { error } = await service.from('teams').update({ is_recruiting: false }).eq('id', closed.id)
  if (error) throw error
  await addPlace(await createHackathon({ status: 'in_progress' }), begun)
  await signIn(page, student)
  await openTeam(page, wanted)
  await expectState(page, 'limit')
  await expect(page.getByTestId('team-panel')).toContainText('У тебя уже 5 заявок на рассмотрении.')
  await expect(page.getByTestId('team-apply')).toHaveAttribute('aria-disabled', 'true')
  await checkScreen(page, page.getByTestId('team-apply'))
  await page.getByTestId('team-apply').click({ force: true })
  await expect(page.getByTestId('apply-sheet')).toHaveCount(0)

  // The way out stands at the top of the list, whatever has become of those teams
  await open(page, '/projects?seg=teams')
  for (const team of others) await expect(card(page, team)).toContainText('Заявка отправлена')
  const cards = page.getByTestId('teams-open').getByTestId('team-call-card')
  const first = await cards.evaluateAll((all) => all.slice(0, 5).map((one) => one.dataset.id))
  expect(first.toSorted()).toEqual(others.map(({ id }) => id).toSorted())
  for (const team of [closed, begun]) await expect(card(page, team)).not.toContainText('Команда ищет')
  await checkScreen(page, card(page, begun))
  await card(page, begun).getByRole('link', { name: begun.name }).click()
  await page.getByTestId('team-withdraw').click()
  await expect(toast(page, 'Заявка отозвана')).toBeVisible()
  await expectState(page, 'closed')
  expect(await statusesOf(begun, student)).toEqual(['withdrawn'])
  await openTeam(page, wanted)
  await page.getByTestId('team-apply').click()
  await page.getByTestId('apply-submit').click()
  await expectState(page, 'pending')
  expect(await statusesOf(wanted, student)).toEqual(['pending'])
})

// P4-S10, S11 · a project has room for eight
test('a team of eight takes nobody, although a role is free', async ({ page, browser }) => {
  test.slow()
  const [lead, late, onlooker, ...others] = await newStudents(10)
  const team = await createTeam(lead, { roles: [{ title: 'analyst' }], members: others })
  const waiting = await addApplication(team, late, { role: 'analyst' })
  await signIn(page, onlooker)
  await open(page, '/projects?seg=teams')
  await expect(card(page, team)).toContainText('Команда собрана')
  await card(page, team).getByRole('link', { name: team.name }).click()
  await expect(page.getByTestId('team-full')).toHaveText('Команда собрана')
  await expectState(page, 'closed')
  await expect(page.getByTestId('team-panel')).toContainText('8 из 8 участников')
  await expect(page.getByTestId('team-apply')).toHaveCount(0)
  await checkScreen(page, page.getByTestId('team-full'))

  const leads = await signInAs(browser, lead, `/teams/${team.id}`)
  await expect(leads.getByTestId('team-full')).toBeVisible()
  await leads.getByTestId('team-applications').click()
  const row = applicationRow(leads, waiting)
  await expect(row).toContainText('В команде нет мест.')
  await expect(row.getByTestId('application-accept')).toHaveCount(0)
  await row.getByTestId('application-decline').click()
  await expect(row).toHaveCount(0)
  expect(await statusesOf(team, late)).toEqual(['declined'])
  expect(await peopleOf(team)).toHaveLength(8)
  await leads.close()
})

// P4-S12
test('a member leaves and the role is free again; the owner hands the team over before leaving', async ({
  page,
  browser,
}) => {
  test.slow()
  const [owner, developer, next] = await newStudents(3)
  const team = await createTeam(owner, { roles: [{ title: 'developer', who: [developer] }], members: [next] })
  const theirs = await signInAs(browser, developer, `/teams/${team.id}`)
  await expectState(theirs, 'member')
  await expect(theirs.getByTestId('team-role')).toContainText('Собрано')
  await theirs.getByTestId('team-leave').click()
  const question = theirs.getByTestId('team-leave-sheet')
  await expect(question).toContainText('Твоя роль снова откроется.')
  await checkScreen(theirs, question)
  await question.getByTestId('confirm-sheet-confirm').click()
  await expect(toast(theirs, 'Ты больше не в команде')).toBeVisible()
  await expectState(theirs, 'apply')
  await expect(theirs.getByTestId('team-role')).toContainText('1 место')
  expect(await rolesOf(team)).toEqual([{ title: 'developer', slots: 1, filled_count: 0, is_open: true }])
  expect(await peopleOf(team)).toEqual([next.id, owner.id])
  await theirs.close()

  await signIn(page, owner)
  await openTeam(page, team)
  await expect(page.getByTestId('team-leave')).toHaveCount(0)
  await expect(page.getByTestId('team-owner-leave')).toContainText('Сначала передай лидерство.')
  await page.getByTestId('team-hand-over').click()
  const sheet = page.getByTestId('hand-over-sheet')
  await expect(sheet.getByRole('radio', { name: next.displayName })).toBeChecked() // there is nobody else
  await checkScreen(page, sheet)
  await sheet.getByTestId('hand-over-submit').click()
  await expect(toast(page, `Лидер теперь — ${next.displayName}`)).toBeVisible()
  await expectState(page, 'member')
  await expect(memberRow(page, next)).toContainText('Лидер')
  await expect(memberRow(page, owner)).not.toContainText('Лидер')
  await expect(page.getByTestId('team-applications')).toHaveCount(0)
  // The button that was pressed has gone: the keyboard goes on from the list of the members
  await expect(page.getByTestId('team-members').getByRole('heading', { name: 'Участники' })).toBeFocused()
  expect((await teamRow(team)).owner_id).toBe(next.id)

  await page.getByTestId('team-leave').click()
  await expect(page.getByTestId('team-leave-sheet')).toContainText('Вернуться можно только по новой заявке.')
  await page.getByTestId('team-leave-sheet').getByTestId('confirm-sheet-confirm').click()
  await expect(toast(page, 'Ты больше не в команде')).toBeVisible()
  await expectState(page, 'apply')
  expect(await peopleOf(team)).toEqual([next.id])
})

// P4-S12 · N9
test('a removed member no longer sees what belongs to the team', async ({ page, browser }) => {
  test.slow()
  const [lead, gone, mate] = await newStudents(3)
  const team = await createTeam(lead, { roles: [{ title: 'researcher', who: [gone] }], members: [mate] })
  const draft = await createDraft(lead, { team_id: team.id })
  const theirs = await signInAs(browser, gone, '/projects?seg=teams')
  await theirs.getByTestId('teams-mine').getByRole('link', { name: team.name }).click()
  await theirs.getByTestId('team-works').getByRole('link', { name: draft.title }).click()
  await expect(theirs).toHaveURL(new RegExp(`/projects/${draft.id}$`))
  await expect(theirs.getByRole('heading', { level: 1, name: draft.title })).toBeVisible()

  await signIn(page, lead)
  await openTeam(page, team)
  const row = memberRow(page, gone)
  const menu = row.getByTestId('member-menu')
  const question = page.getByTestId('member-remove-sheet')
  await menu.click()
  await row.getByTestId('member-remove').click()
  await expect(question).toContainText(`Убрать ${gone.displayName} из команды?`)
  await checkScreen(page, question)
  await question.getByTestId('confirm-sheet-cancel').click()
  await expect(question).toHaveCount(0)
  await expect(menu).toBeFocused() // Safari does not focus what is tapped, and still the keyboard goes on from here
  expect(await peopleOf(team)).toContain(gone.id)

  await menu.click()
  await row.getByTestId('member-remove').click()
  await question.getByTestId('confirm-sheet-confirm').click()
  await expect(toast(page, 'Участник больше не в команде')).toBeVisible()
  await expect(row).toHaveCount(0)
  await expect(page.getByTestId('team-role')).toContainText('1 место')
  await expect(page.getByTestId('team-members').getByRole('heading', { name: 'Участники' })).toBeFocused()
  expect(await peopleOf(team)).toEqual([mate.id, lead.id])
  expect(await rolesOf(team)).toEqual([{ title: 'researcher', slots: 1, filled_count: 0, is_open: true }])

  await theirs.reload()
  await expect(theirs.locator('body')).toContainText('Работа недоступна')
  await expect(theirs.locator('body')).not.toContainText(draft.title)
  await open(theirs, '/projects?seg=teams')
  await expect(card(theirs, team)).toHaveCount(1) // as one of the open calls
  await expect(theirs.getByTestId('teams-mine')).toHaveCount(0)
  await openTeam(theirs, team)
  await expectState(theirs, 'apply')
  await expect(theirs.getByTestId('team-works')).toHaveCount(0)

  // A team that shows itself to its members only is not there for the others
  const hidden = await service.from('teams').update({ visibility: 'private' }).eq('id', team.id)
  expect(hidden.error).toBeNull()
  await openTeam(theirs, team)
  await expect(theirs.getByTestId('status-screen')).toHaveAttribute('data-kind', 'notFound')
  await expect(theirs.locator('body')).not.toContainText(team.name)
  await checkScreen(theirs, theirs.getByTestId('status-screen'))
  await page.reload()
  await expect(memberRow(page, mate)).toBeVisible()
  await theirs.close()
})

// P4-S10, S11, S12 · F3.3
test('once the hackathon has begun nobody joins or leaves, also not from an old page', async ({ page, browser }) => {
  test.slow()
  const [lead, mate, applicant, late] = await newStudents(4)
  const team = await createTeam(lead, { roles: [{ title: 'developer', who: [mate] }, { title: 'designer' }] })
  const hackathon = await createHackathon()
  await addPlace(hackathon, team)
  const waiting = await addApplication(team, applicant, { role: 'designer' })
  await signIn(page, mate)
  await openTeam(page, team)
  await expect(page.getByTestId('team-page')).toContainText(`Команда хакатона «${hackathon.title}»`)
  await page.getByTestId('team-leave').click()
  const leads = await signInAs(browser, lead, `/teams/${team.id}`)
  await leads.getByTestId('team-applications').click()
  const theirs = await signInAs(browser, late, `/teams/${team.id}`)
  await theirs.getByTestId('team-apply').click()

  const begun = await service.from('hackathons').update({ status: 'in_progress' }).eq('id', hackathon.id)
  expect(begun.error).toBeNull()
  const refusal = 'После старта хакатона состав команды не меняется.'
  await page.getByTestId('team-leave-sheet').getByTestId('confirm-sheet-confirm').click()
  await expect(page.getByTestId('team-leave-sheet')).toContainText(refusal)
  await page.getByTestId('confirm-sheet-cancel').click()
  await expect(page.getByTestId('team-frozen')).toHaveText(refusal)
  await expect(page.getByTestId('team-leave')).toHaveCount(0)
  await checkScreen(page, page.getByTestId('team-frozen'))

  await theirs.getByTestId('apply-submit').click()
  await expect(theirs.getByTestId('apply-sheet')).toContainText(refusal)
  await expect(theirs.getByTestId('team-apply')).toHaveCount(0)
  await theirs.close()

  const applications = leads.getByTestId('applications-sheet')
  const row = applicationRow(leads, waiting)
  await row.getByTestId('application-accept').click()
  await expect(applications).toContainText(refusal)
  await expect(row.getByTestId('application-accept')).toHaveCount(0)
  await expect(row.getByTestId('application-decline')).toBeVisible() // an answer is still possible
  await applications.getByRole('button', { name: 'Закрыть' }).last().click()
  await expect(applications).toHaveCount(0)
  // The lead can still change, the people cannot
  await memberRow(leads, mate).getByTestId('member-menu').click()
  await expect(memberRow(leads, mate).getByTestId('member-hand-over')).toBeVisible()
  await expect(memberRow(leads, mate).getByTestId('member-remove')).toHaveCount(0)
  await leads.close()
  expect(await peopleOf(team)).toEqual([mate.id, lead.id])
  expect(await statusesOf(team, applicant)).toEqual(['pending'])
  expect(await applicationsOf(team, late)).toEqual([])
})

// P4-S9
test('the lead closes the call, opens it again and changes the roles', async ({ page, browser }) => {
  test.slow()
  const [lead, developer, onlooker] = await newStudents(3)
  const team = await createTeam(lead, { roles: [{ title: 'developer', who: [developer] }, { title: 'designer' }] })
  await signIn(page, lead)
  await openTeam(page, team)
  await page.getByTestId('team-close').click()
  await expect(toast(page, 'Набор закрыт')).toBeVisible()
  await expect(page.getByTestId('team-reopen')).toBeVisible()
  const theirs = await signInAs(browser, onlooker, '/projects?seg=teams')
  await expect(theirs.getByTestId('teams-open')).toBeVisible()
  await expect(card(theirs, team)).toHaveCount(0)
  await openTeam(theirs, team)
  await expectState(theirs, 'closed')

  await page.getByTestId('team-reopen').click()
  await expect(toast(page, 'Набор снова открыт')).toBeVisible()
  await page.getByTestId('team-edit-roles').click()
  const sheet = page.getByTestId('team-roles-sheet')
  const role = (key: string) => sheet.locator(`[data-testid="teamcall-row"][data-id="${key}"]`)
  await expect(role('developer')).toContainText('Уже занято мест: 1')
  await expect(role('developer').getByTestId('teamcall-role-remove')).toHaveCount(0) // somebody has it
  await role('designer').getByTestId('teamcall-role-remove').click()
  await sheet.getByTestId('teamcall-role-custom').click()
  await role('custom').getByTestId('teamcall-role-title').fill('Инженер 3D-печати')
  await role('custom').getByTestId('teamcall-role-slots').fill('2')
  await checkScreen(page, sheet)
  await sheet.getByTestId('team-roles-save').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByTestId('team-role')).toHaveCount(2)
  await expect(page.getByTestId('team-role').last()).toContainText('Инженер 3D-печати')
  await expect(page.getByTestId('team-role').last()).toContainText('2 места')
  expect(await rolesOf(team)).toEqual([
    { title: 'developer', slots: 1, filled_count: 1, is_open: false },
    { title: 'Инженер 3D-печати', slots: 2, filled_count: 0, is_open: true },
  ])
  await openTeam(theirs, team)
  await expectState(theirs, 'apply')
  await theirs.close()
})

// N9 · R5
test('teams are for confirmed students: others do not learn the name of one', async ({ page, browser }) => {
  test.slow()
  const team = await createTeam(await newStudent(), { roles: [{ title: 'designer' }] })
  await signIn(page, await newStudent({ verified: false }))
  await openTeam(page, team)
  await expect(page.getByTestId('status-screen')).toHaveAttribute('data-kind', 'notFound')
  await expect(page.locator('body')).not.toContainText(team.name)
  await open(page, '/projects?seg=teams')
  await expect(page.getByTestId('teams-empty')).toBeVisible()
  await expect(card(page, team)).toHaveCount(0)
  await page.getByTestId('teamcall-open').click()
  await checkScreen(page, page.getByTestId('confirm-school-sheet'))
  await expect(page.getByTestId('teamcall-sheet')).toHaveCount(0)

  for (const person of [await newTeacher(), account('admissions@demo-university.test')]) {
    const theirs = await signInAs(browser, person, `/teams/${team.id}`)
    await expect(theirs.getByTestId('no-access')).toBeVisible()
    await expect(theirs.locator('body')).not.toContainText(team.name)
    await theirs.close()
  }
})

// P4-S20, docs/02 §5.4.4 · Safari does not focus what is tapped, and still the keyboard goes on from the menu
test('a sheet from the menu of the page gives the focus back to the menu', async ({ page }) => {
  const team = await createTeam(await newStudent(), { roles: [{ title: 'speaker' }] })
  await signIn(page, await newStudent())
  await openTeam(page, team)
  await expectState(page, 'apply')
  const menu = page.getByTestId('team-menu').filter({ visible: true }) // phones and wide screens have one each
  await menu.click()
  await page.getByTestId('report-open').filter({ visible: true }).click()
  const report = page.getByTestId('report-sheet')
  await checkScreen(page, report)
  await report.getByRole('button', { name: 'Отмена' }).click()
  await expect(report).toHaveCount(0)
  await expect(menu).toBeFocused()
})

test.describe('the answer is lost on its way', () => {
  test.use({ serviceWorkers: 'block' }) // for `loseNextAnswer`

  // P4-S9
  test('«Открыть набор» pressed again leads to the team that the first press has made', async ({ page }) => {
    const lead = await newStudent()
    const name = `Команда ${uniqueWord()}`
    await signIn(page, lead)
    await open(page, '/projects?seg=teams')
    await page.getByTestId('teamcall-open').click()
    const call = page.getByTestId('teamcall-sheet')
    await call.getByTestId('teamcall-name').fill(name)
    await call.getByTestId('teamcall-role-editor').click()

    const made = async () =>
      (await service.from('teams').select('id').eq('owner_id', lead.id)).data!.map(({ id }) => id)
    await loseNextAnswer(page)
    await call.getByTestId('teamcall-submit').click()
    await expect.poll(made).toHaveLength(1)
    await expect(call).toContainText('Не получилось. Попробуйте ещё раз.')
    await expect(call.getByTestId('teamcall-name')).toHaveValue(name) // nothing that was typed is gone
    await call.getByTestId('teamcall-submit').click()
    await expect(page).toHaveURL(/\/teams\/[0-9a-f-]{36}$/)
    const id = idIn(page)
    expect(await made()).toEqual([id])
    expect(await rolesOf({ id })).toEqual([{ title: 'editor', slots: 1, filled_count: 0, is_open: true }])
  })
})

// docs/02 §5.4.1, WCAG 1.4.4
test('a tall sheet can be used on a small phone with the text at 200 %', async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || !isMobile, 'once, in Mobile Chrome')
  await page.setViewportSize({ width: 320, height: 640 })
  await signIn(page, await newStudent())
  await open(page, '/projects?seg=teams')
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'))
  await page.getByTestId('teamcall-open').click()
  const sheet = page.getByTestId('teamcall-sheet')
  await expect(sheet).toHaveAttribute('data-size', 'tall')
  // What is left of the form between the title and the buttons
  const room = () =>
    sheet.locator('form').evaluate((form) => {
      const [body, dialog] = [form.parentElement!, form.closest('dialog')!].map((el) => el.getBoundingClientRect())
      return Math.min(body!.bottom, dialog!.bottom, innerHeight) - Math.max(body!.top, dialog!.top, 0)
    })
  await expect.poll(room).toBeGreaterThanOrEqual(100)
  expect(await overflows(page)).toEqual([])

  const submit = sheet.getByTestId('teamcall-submit')
  await submit.scrollIntoViewIfNeeded()
  await expect(submit).toBeInViewport({ ratio: 1 })
  await submit.click()
  const name = sheet.getByTestId('teamcall-name')
  await expect(name).toBeFocused() // back at the first field that is wrong, and it can be seen
  await expect(name).toBeInViewport({ ratio: 1 })
  await expect.poll(room).toBeGreaterThanOrEqual(100)
  await name.fill(`Команда ${uniqueWord()}`)
  await sheet.getByTestId('teamcall-role-speaker').click()
  await expect(sheet.getByTestId('teamcall-row')).toBeInViewport()
  await submit.scrollIntoViewIfNeeded()
  await expect(submit).toBeInViewport({ ratio: 1 })
  await submit.click()
  await expect(page).toHaveURL(/\/teams\/[0-9a-f-]{36}$/)
})
