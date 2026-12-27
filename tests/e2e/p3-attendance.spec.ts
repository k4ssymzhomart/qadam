import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  askedFor,
  clockTimes,
  createAction,
  createParticipant,
  DAY,
  grantCoordinator,
  HOUR,
  scan,
  signUp,
  signupOf,
  tokenOf,
  watchMarks,
  type Action,
  type Participant,
} from './fixtures/attendance'
import { signIn, signInAs } from './fixtures/sign-in'
import { account, clientFor, createTeacher, dropWaiting, service, type TestUser } from './fixtures/users'
import { BASE_URL, hydrated, pick } from './helpers'

test.afterEach(dropWaiting)

// P3-S12–S18, S21, S25 · F2.3, F1.2, F4.1, ROLE5, N6, N9: who came, and what they get for it. Every test makes its own
// teacher, students and action, so nothing seeded changes.
const ZAVUCH = account('zavuch@binom.test')

const boardOf = ({ id }: Action, seg?: 'list' | 'queue' | 'scan') =>
  `/teacher/initiatives/${id}${seg ? `?seg=${seg}` : ''}`
const doorOf = ({ id }: Action, seg?: 'list' | 'scan') => `/scan?initiative=${id}${seg ? `&seg=${seg}` : ''}`

/** Waits for the streamed page itself: `hydrated` alone may still mean the skeleton. */
async function visit(page: Page, path: string, testId = 'attendance-board') {
  await page.goto(path)
  await hydrated(page)
  await expect(page.getByTestId(testId)).toBeVisible()
}
async function open(page: Page, who: Pick<TestUser, 'email' | 'password'>, path: string, testId?: string) {
  await signIn(page, who)
  await visit(page, path, testId)
}

const toast = (page: Page, text: string | RegExp) => page.getByTestId('toast').filter({ hasText: text })
const rowOf = (page: Page, signupId: string | undefined) =>
  page.locator(`[data-testid="attendance-row"][data-id="${signupId}"]`)
const chipOf = (row: Locator) => row.getByTestId('attendance-toggle')
/** «Отметить» and back. A press while the last answer is on its way does nothing, so it waits for that. */
async function press(row: Locator) {
  await expect(chipOf(row)).not.toHaveAttribute('aria-busy', 'true')
  await chipOf(row).click()
}

/** An item of «···»: a popover on a computer, a sheet on a phone. */
async function chooseInMenu(page: Page, row: Locator, item: string, menu = 'attendance-row-menu') {
  await row.getByTestId(menu).click()
  await page.getByRole('menuitem', { name: item }).click()
}

/** «Добавить без записи»: opens the sheet and finds this student in the list. */
async function chooseWalkIn(page: Page, student: Participant, name: string) {
  await page.getByTestId('attendance-walkin').click()
  await page.getByTestId('attendance-walkin-student').click()
  const list = page.getByRole('dialog').last()
  await list.getByRole('searchbox').fill(name)
  await pick(list.locator(`input[type="radio"][value="${student.id}"]`))
  await expect(page.getByTestId('attendance-walkin-student')).toContainText(name)
}

async function setHours(page: Page, row: Locator, hours: string, reason: string, menu?: string) {
  await chooseInMenu(page, row, 'Изменить часы', menu)
  const sheet = page.getByTestId('attendance-hours-sheet')
  await expect(sheet).toBeVisible()
  await page.getByTestId('attendance-hours-value').fill(hours)
  await page.getByTestId('attendance-hours-save').click()
  await expect(page.getByTestId('attendance-hours-reason')).toHaveAttribute('aria-invalid', 'true') // no reason yet
  await page.getByTestId('attendance-hours-reason').fill(reason)
  await page.getByTestId('attendance-hours-save').click()
  await expect(sheet).toBeHidden()
}

test.describe('the scanner, on a phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'from 1200 px the page says «Сканирование — с телефона.»')

  test('A1 · the curator scans: on the list, not on it, other codes, the same code again', async ({ page }) => {
    const [teacher, first, second, third, walkIn, unconfirmed] = await Promise.all([
      createTeacher('verified'),
      createParticipant(),
      createParticipant(),
      createParticipant(),
      createParticipant(),
      createParticipant({ verified: false }),
    ])
    const action = await createAction(teacher)
    const [firstId] = await signUp(action, [first, second, third])
    const [ofFirst, ofWalkIn, ofUnconfirmed] = await Promise.all([first, walkIn, unconfirmed].map(tokenOf))
    const unknown = 'qadam:p:AbCdEfGhIjKlMnOpQrSt_-'
    const calls = watchMarks(page)
    const counter = page.getByTestId('attendance-counter')
    const results = page.getByTestId('attendance-last-results').getByRole('listitem')

    await open(page, teacher, boardOf(action, 'scan'))
    await expect(page.getByTestId('scan-explainer')).toBeVisible() // why the camera is needed, before it is asked for
    await expect(counter).toHaveText('Отмечено 0 из 3')

    await scan(page, ofFirst!)
    await expect(toast(page, `${first.legalName} — на месте`)).toBeVisible()
    await expect(counter).toHaveText('Отмечено 1 из 3')
    await scan(page, ofFirst!) // still in front of the camera: ignored for 4 s
    await expect
      .poll(() => signupOf(action, first))
      .toMatchObject({
        status: 'attended',
        attendance_method: 'qr',
        attendance_marked_by: teacher.id,
      })

    await scan(page, ofWalkIn!)
    await expect(counter).toHaveText('Отмечено 1 из 3') // asked first
    await toast(page, 'Нет в списке. Добавить?').getByRole('button', { name: 'Добавить' }).click()
    await expect(toast(page, `${walkIn.legalName} — на месте`)).toBeVisible()
    await expect(counter).toHaveText('Отмечено 2 из 4')
    expect(await signupOf(action, walkIn)).toMatchObject({
      status: 'attended',
      attendance_method: 'walk_in',
      attendance_marked_by: teacher.id,
    })

    // Other QR codes are refused on the phone, without a call: `calls` below lists every one there was
    for (const other of [`${BASE_URL}/coupon/AbCdEfGhIjKlMnOpQrSt_-`, 'https://example.test/', 'WIFI:S:school;;']) {
      await scan(page, other)
      await expect(toast(page, 'Код не подходит')).toHaveCount(1)
      await expect(results.first()).toContainText('Код не подходит')
    }
    // Codes that only the database can refuse say no more than that
    for (const refused of [unknown, ofUnconfirmed!]) {
      const answer = page.waitForResponse(
        (r) => r.url().includes('/rpc/mark_attendance') && r.request().method() === 'POST',
      )
      await scan(page, refused)
      expect(await (await answer).json()).toMatchObject([
        { result: 'invalid_token', user_id: null, display_name: null },
      ])
      await expect(toast(page, 'Код не подходит')).toHaveCount(1)
    }
    expect(await signupOf(action, unconfirmed)).toBeNull()

    const again = toast(page, 'Отметка уже есть')
    await expect(async () => {
      await scan(page, ofFirst!)
      await expect(again).toBeVisible({ timeout: 250 })
    }).toPass({ intervals: [250], timeout: 10_000 })
    const mark = await signupOf(action, first)
    await expect(again).toHaveText(clockTimes(mark!.attended_at!))
    await expect(counter).toHaveText('Отмечено 2 из 4')

    expect(askedFor(calls)).toEqual([ofFirst, ofWalkIn, walkIn.id, unknown, ofUnconfirmed, ofFirst])
    const [firstCall, lastCall] = [calls[0]!, calls.at(-1)!].map((call) => call.timing().startTime)
    expect(lastCall! - firstCall!).toBeGreaterThanOrEqual(4000)

    await page.getByTestId('attendance-segment-list').click()
    await expect(page.getByTestId('attendance-row')).toHaveCount(4)
    await expect(chipOf(rowOf(page, firstId))).toHaveText('Отмечено')
    await expect(rowOf(page, firstId)).toContainText(first.legalName)
    await expect(rowOf(page, firstId).getByText(clockTimes(mark!.attended_at!))).toBeVisible()
  })

  test('A2 · a coordinator comes from Home, scans, and decides nothing else', async ({ page }) => {
    const [teacher, coordinator, student] = await Promise.all([
      createTeacher('verified'),
      createParticipant(),
      createParticipant(),
    ])
    const action = await createAction(teacher)
    const [signupId] = await signUp(action, [student, coordinator]) // the coordinator takes part too
    await grantCoordinator(await clientFor(teacher), action, coordinator)
    const [ofStudent, own] = await Promise.all([student, coordinator].map(tokenOf))

    await open(page, coordinator, '/home', 'home-pill')
    await page.getByTestId('home-pill').getByRole('link', { name: 'Открыть сканер' }).click()
    await expect(page).toHaveURL(new RegExp(`/scan\\?initiative=${action.id}$`))
    await expect(page.getByTestId('scan-explainer')).toBeVisible()

    await scan(page, ofStudent!)
    await expect(toast(page, `${student.displayName} — на месте`)).toBeVisible()
    await expect(page.getByTestId('attendance-counter')).toHaveText('Отмечено 1 из 2')
    await scan(page, own!)
    await expect(toast(page, 'Себя отметить нельзя — попроси другого организатора.')).toBeVisible()
    await expect(page.getByTestId('attendance-counter')).toHaveText('Отмечено 1 из 2')
    expect(await signupOf(action, student)).toMatchObject({
      status: 'attended',
      attendance_method: 'qr',
      attendance_marked_by: coordinator.id,
    })
    expect(await signupOf(action, coordinator)).toMatchObject({ status: 'registered' })

    await page.getByTestId('attendance-segment-list').click()
    await expect(rowOf(page, signupId)).toContainText(student.displayName)
    await expectNoDecisions(page)
    expect(await page.content()).not.toContain(student.lastName) // display names only (N6)
  })

  test('a coordinator can add a student as soon as the curator has added a place', async ({ page }) => {
    const [teacher, coordinator, listed, late] = await Promise.all([
      createTeacher('verified'),
      createParticipant(),
      createParticipant(),
      createParticipant(),
    ])
    const action = await createAction(teacher, { capacity: 1 })
    await signUp(action, [listed])
    const curator = await clientFor(teacher)
    await grantCoordinator(curator, action, coordinator)
    const code = await tokenOf(late)
    await open(page, coordinator, doorOf(action, 'scan'))
    await scan(page, code)
    await expect(toast(page, 'Мест нет — попроси куратора добавить место.')).toBeVisible()
    await expect(page.getByTestId('attendance-scan-add')).toHaveCount(0)

    const raised = await curator.from('initiatives').update({ capacity: 2 }).eq('id', action.id).select('capacity')
    expect(raised.data).toEqual([{ capacity: 2 }])
    const question = toast(page, 'Нет в списке. Добавить?')
    await expect(async () => {
      await scan(page, code) // the same code counts again after 4 s
      await expect(question).toBeVisible({ timeout: 500 })
    }).toPass({ timeout: 8000 })
    await question.getByRole('button', { name: 'Добавить' }).click()
    await expect(toast(page, `${late.displayName} — на месте`)).toBeVisible()
    await expect(page.getByTestId('attendance-counter')).toHaveText('Отмечено 1 из 2')
    expect(await signupOf(action, late)).toMatchObject({ status: 'attended', attendance_method: 'walk_in' })
  })

  test('without a network the scanner waits, then goes on by itself', async ({ page, context }) => {
    const [teacher, student] = await Promise.all([createTeacher('verified'), createParticipant()])
    const action = await createAction(teacher)
    await signUp(action, [student])
    const code = await tokenOf(student)
    const calls = watchMarks(page)
    await open(page, teacher, boardOf(action, 'scan'))

    await context.setOffline(true)
    await expect(page.getByTestId('scan-offline')).toContainText('Нет сети — сканер на паузе')
    await scan(page, code)
    await expect(page.getByTestId('attendance-counter')).toHaveText('Отмечено 0 из 1')
    await context.setOffline(false)
    await expect(page.getByTestId('scan-offline')).toBeHidden()
    expect(calls).toHaveLength(0) // nothing was kept for later either
    await scan(page, code)
    await expect(page.getByTestId('attendance-counter')).toHaveText('Отмечено 1 из 1')
    expect(calls).toHaveLength(1)
  })
})

/** Coordinators mark people; the list, the hours and the action itself are the curator's (P3-S15). */
async function expectNoDecisions(page: Page) {
  await expect(page.getByTestId('attendance-board')).toBeVisible()
  for (const id of ['attendance-confirm', 'attendance-row-menu', 'attendance-mark-all', 'initiative-menu'])
    await expect(page.getByTestId(id)).toHaveCount(0)
}

test('«Отметить участников» opens the scanner on a phone and the search on a computer', async ({ page, isMobile }) => {
  const [teacher, student] = await Promise.all([createTeacher('verified'), createParticipant()])
  const action = await createAction(teacher)
  await signUp(action, [student])
  await open(page, teacher, boardOf(action))
  await page.getByTestId('attendance-mark').click()
  if (isMobile) {
    await expect(page.getByTestId('attendance-scanner')).toBeVisible()
    await expect(page.getByTestId('attendance-scan-on-phone')).toBeHidden()
    return
  }
  await expect(page.getByTestId('attendance-search')).toBeFocused()
  await page.getByTestId('attendance-segment-scan').click()
  await expect(page.getByTestId('attendance-scan-on-phone')).toHaveText('Сканирование — с телефона.')
  await expect(page.getByTestId('attendance-counter')).toHaveText('Отмечено 0 из 1')
  await expect(page.getByTestId('attendance-scanner')).toHaveCount(0)
  expect(await page.evaluate(() => typeof window.__qadamScan)).toBe('undefined') // no scanner is running
})

test('by hand: find a student, mark, take the mark back both ways, then mark everybody', async ({ page }) => {
  const [teacher, ...students] = await Promise.all([
    createTeacher('verified'),
    createParticipant(),
    createParticipant(),
    createParticipant(),
  ])
  const action = await createAction(teacher)
  const ids = await signUp(action, students)
  const [student, row] = [students[1]!, rowOf(page, ids[1])]
  const counts = page.getByTestId('attendance-counts')
  await open(page, teacher, boardOf(action))
  await expect(page.getByTestId('attendance-row')).toHaveCount(3)
  await expect(counts).toHaveText('Записались 3 · Отмечено 0')

  await page.getByTestId('attendance-search').fill(student.lastName.slice(0, -2).toUpperCase())
  await expect(page.getByTestId('attendance-row')).toHaveCount(1)
  await expect(row).toContainText(student.legalName)
  await expect(row).toContainText('9 класс')
  await press(row)
  await expect(chipOf(row)).toHaveText('Отмечено')
  await expect(counts).toHaveText('Записались 3 · Отмечено 1')
  await expect
    .poll(() => signupOf(action, student))
    .toMatchObject({
      status: 'attended',
      attendance_method: 'manual',
      attendance_marked_by: teacher.id,
    })
  await expect(row.getByText(clockTimes((await signupOf(action, student))!.attended_at!))).toBeVisible()

  await page.getByTestId('attendance-search').fill('')
  await expect(page.getByTestId('attendance-row')).toHaveCount(3)
  await chooseInMenu(page, row, 'Убрать отметку')
  await expect(chipOf(row)).toHaveText('Отметить')
  await expect(counts).toHaveText('Записались 3 · Отмечено 0')
  await expect
    .poll(() => signupOf(action, student))
    .toMatchObject({
      status: 'no_show',
      attendance_method: null,
      attended_at: null,
    })
  for (const status of ['attended', 'no_show', 'attended']) {
    await press(row) // the mark itself is the other way back
    await expect.poll(() => signupOf(action, student)).toMatchObject({ status })
    await expect(chipOf(row)).toHaveAttribute('aria-pressed', `${status === 'attended'}`)
  }

  await page.getByTestId('attendance-mark-all').click()
  await expect(page.getByTestId('attendance-mark-all-sheet')).toContainText('Отмечено 1 из 3')
  await page.getByTestId('confirm-sheet-confirm').click()
  await expect(toast(page, 'Отмечено: 2')).toBeVisible()
  await expect(counts).toHaveText('Записались 3 · Отмечено 3')
  await expect(page.getByTestId('attendance-mark-all')).toHaveCount(0)
  await page.reload()
  await expect(counts).toHaveText('Записались 3 · Отмечено 3')

  // The list is confirmed after the end, and the database agrees
  await expect(page.getByTestId('attendance-confirm')).toHaveCount(0)
  const { error } = await (await clientFor(teacher)).rpc('confirm_attendance', { p_initiative_id: action.id })
  expect(error?.message).toBe('initiative_not_finished')
})

test('a long surname stays in one piece when its row is marked', async ({ page }) => {
  const teacher = await createTeacher('verified')
  const students = [await createParticipant(), await createParticipant()]
  const names = [
    ['Айгерим', 'Мұхаметжанова'],
    ['Александра', 'Константинопольская'],
  ]
  for (const [i, [first_name, last_name]] of names.entries()) {
    const { error } = await service
      .from('profile_private')
      .update({ first_name, last_name })
      .eq('user_id', students[i]!.id)
    expect(error).toBeNull()
  }
  const action = await createAction(teacher)
  const ids = await signUp(action, students)
  /** Names in the row that go on in the next line without a hyphen, and what is wider than the page */
  const broken = (row: Locator, name: string[]) =>
    row.evaluate((element, words) => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      const faults: string[] = []
      for (let node = walker.nextNode(); node; node = walker.nextNode())
        for (const word of words) {
          const at = node.textContent!.indexOf(word)
          if (at < 0) continue
          const range = document.createRange()
          range.setStart(node, at)
          range.setEnd(node, at + word.length)
          if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) faults.push(word)
        }
      if (document.documentElement.scrollWidth > window.innerWidth) faults.push('wider than the page')
      return faults
    }, name)

  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, teacher, boardOf(action))
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    for (const [i, name] of names.entries()) {
      const row = rowOf(page, ids[i])
      await expect(row).toContainText(name.join(' '))
      expect(await broken(row, name), `${width}, not marked`).toEqual([])
      await press(row)
      await expect(chipOf(row)).toHaveText('Отмечено')
      await expect(row.getByText(/^\d\d:\d\d$/)).toBeVisible()
      expect(await broken(row, name), `${width}, marked`).toEqual([])
      await press(row)
      await expect(chipOf(row)).toHaveText('Отметить')
    }
  }
})

test('a coordinator marks by hand, by the names students show', async ({ page }) => {
  const [teacher, coordinator, student, other] = await Promise.all([
    createTeacher('verified'),
    createParticipant(),
    createParticipant(),
    createParticipant(),
  ])
  const action = await createAction(teacher)
  const [signupId] = await signUp(action, [student, other])
  await grantCoordinator(await clientFor(teacher), action, coordinator)
  await open(page, coordinator, doorOf(action, 'list'))

  const search = page.getByTestId('attendance-search')
  await search.fill(student.lastName)
  await expect(page.getByTestId('attendance-row')).toHaveCount(0) // the surname is not hers or his to know
  await search.fill(student.displayName)
  await expect(page.getByTestId('attendance-row')).toHaveCount(1)
  await press(rowOf(page, signupId))
  await expect(chipOf(rowOf(page, signupId))).toHaveText('Отмечено')
  await expect
    .poll(() => signupOf(action, student))
    .toMatchObject({
      status: 'attended',
      attendance_method: 'manual',
      attendance_marked_by: coordinator.id,
    })
  await search.fill('')
  await expect(page.getByTestId('attendance-row')).toHaveCount(2)
  await expectNoDecisions(page)
  expect(await page.content()).not.toContain(other.lastName)

  const { client } = coordinator
  const hours = await client.rpc('set_signup_hours', { p_signup_id: signupId!, p_hours: 5, p_reason: 'помогал дольше' })
  expect(hours.error?.message).toBe('forbidden')
  const confirmed = await client.rpc('confirm_attendance', { p_initiative_id: action.id })
  expect(confirmed.error?.message).toBe('forbidden')
})

test('with two actions a coordinator chooses one first', async ({ page }) => {
  const [teacher, coordinator] = await Promise.all([createTeacher('verified'), createParticipant()])
  const curator = await clientFor(teacher)
  const [now, soon] = [await createAction(teacher), await createAction(teacher, { from: 30, to: 90 })]
  for (const action of [now, soon]) await grantCoordinator(curator, action, coordinator)
  await open(page, coordinator, '/home', 'home-pill')
  await page.getByTestId('home-pill').getByRole('link', { name: 'Открыть сканер' }).click()
  await expect(page).toHaveURL(/\/scan$/)
  const picker = page.getByTestId('scan-target-picker')
  await expect(picker.getByRole('link')).toHaveCount(2)
  await picker.getByRole('link', { name: soon.title }).click()
  await expect(page).toHaveURL(new RegExp(`/scan\\?initiative=${soon.id}$`))
  await expect(page.getByTestId('attendance-board').getByRole('heading', { level: 1 })).toHaveText(soon.title)
})

test('a student who came without signing up is added from the list', async ({ page }) => {
  const [teacher, listed, walkIn] = await Promise.all([
    createTeacher('verified'),
    createParticipant(),
    createParticipant(),
  ])
  const action = await createAction(teacher)
  await signUp(action, [listed])
  await open(page, teacher, boardOf(action))
  await page.getByTestId('attendance-walkin').click()
  await page.getByTestId('attendance-walkin-submit').click()
  await expect(page.getByTestId('attendance-walkin-sheet')).toContainText('Ученик не выбран.')
  await page.getByTestId('attendance-walkin-student').click()
  const list = page.getByRole('dialog').last()
  await list.getByRole('searchbox').fill(listed.lastName)
  await expect(list.getByRole('radio')).toHaveCount(0) // on the list already
  await list.getByRole('searchbox').fill(walkIn.lastName)
  await pick(list.getByRole('radio', { name: walkIn.legalName }))
  await page.getByTestId('attendance-walkin-submit').click()

  await expect(page.getByTestId('attendance-walkin-sheet')).toBeHidden()
  await expect(toast(page, `${walkIn.legalName} — на месте`)).toBeVisible()
  const signup = await signupOf(action, walkIn)
  expect(signup).toMatchObject({ status: 'attended', attendance_method: 'walk_in', attendance_marked_by: teacher.id })
  await expect(chipOf(rowOf(page, signup!.id))).toHaveText('Отмечено')
  await expect(page.getByTestId('attendance-counts')).toHaveText('Записались 2 · Отмечено 1')
})

test('a full action: the curator adds a place, a coordinator is told whom to ask', async ({
  page,
  browser,
  isMobile,
}) => {
  const [teacher, coordinator, listed, added, refused] = await Promise.all([
    createTeacher('verified'),
    createParticipant(),
    createParticipant(),
    createParticipant(),
    createParticipant(),
  ])
  const action = await createAction(teacher, { capacity: 1 })
  await signUp(action, [listed])
  await grantCoordinator(await clientFor(teacher), action, coordinator)
  const capacity = async () =>
    (await service.from('initiatives').select('capacity, registered_count').eq('id', action.id).single()).data

  await open(page, coordinator, doorOf(action, 'list'))
  const full = 'Мест нет — попроси куратора добавить место.'
  await chooseWalkIn(page, refused, refused.displayName)
  await page.getByTestId('attendance-walkin-submit').click()
  await expect(page.getByTestId('sheet-message')).toHaveText(full)
  await expect(page.getByTestId('attendance-add-capacity')).toHaveCount(0)
  if (isMobile) {
    await visit(page, doorOf(action, 'scan'))
    await scan(page, await tokenOf(refused))
    await expect(toast(page, full)).toBeVisible()
    await expect(page.getByTestId('attendance-last-results')).toContainText(refused.displayName)
    await expect(page.getByRole('button', { name: 'Добавить' })).toHaveCount(0) // nothing to offer
  }
  expect(await signupOf(action, refused)).toBeNull()
  expect(await capacity()).toEqual({ capacity: 1, registered_count: 1 })

  const curator = await signInAs(browser, teacher, boardOf(action))
  await chooseWalkIn(curator, added, added.legalName)
  await curator.getByTestId('attendance-walkin-submit').click()
  await expect(curator.getByTestId('attendance-add-capacity')).toContainText('Мест станет на одно больше')
  expect(await signupOf(action, added)).toBeNull() // asked first
  await curator.getByRole('button', { name: 'Добавить место и отметить' }).click()
  await expect(curator.getByTestId('attendance-add-capacity')).toBeHidden()
  await expect(curator.getByTestId('attendance-walkin-sheet')).toBeHidden()
  await expect(curator.getByTestId('attendance-counts')).toHaveText('Записались 2 · Отмечено 1')
  expect(await signupOf(action, added)).toMatchObject({ status: 'attended', attendance_method: 'walk_in' })
  expect(await capacity()).toEqual({ capacity: 2, registered_count: 2 })
  await curator.close()
})

test('a mark that the school has taken back goes from the page of the curator', async ({ page }) => {
  const [teacher, student, other] = await Promise.all([
    createTeacher('verified'),
    createParticipant(),
    createParticipant(),
  ])
  const action = await createAction(teacher)
  const [studentId] = await signUp(action, [student])
  const [otherId] = await signUp(action, [other], 'attended')
  const school = await clientFor(ZAVUCH)
  await open(page, teacher, boardOf(action))
  await press(rowOf(page, studentId))
  await expect(chipOf(rowOf(page, studentId))).toHaveText('Отмечено')
  await expect.poll(() => signupOf(action, student)).toMatchObject({ status: 'attended' })
  const undone = await school.rpc('mark_attendance', {
    p_initiative_id: action.id,
    p_user_id: student.id,
    p_present: false,
  })
  expect(undone.data).toMatchObject([{ result: 'marked', status: 'no_show' }])
  await setHours(page, rowOf(page, otherId), '1', 'ушёл раньше') // its answer brings the whole list
  await expect(chipOf(rowOf(page, studentId))).toHaveText('Отметить', { timeout: 15_000 })
  await expect(page.getByTestId('attendance-counts')).toHaveText('Записались 2 · Отмечено 1')
})

test('the queue: in order, to read only', async ({ page }) => {
  const [teacher, listed, ...waiting] = await Promise.all([
    createTeacher('verified'),
    createParticipant(),
    createParticipant(),
    createParticipant(),
  ])
  const action = await createAction(teacher, { capacity: 1 })
  await signUp(action, [listed])
  const ids = await signUp(action, waiting, 'waitlisted')
  await open(page, teacher, boardOf(action))
  await expect(page.getByTestId('attendance-row')).toHaveCount(1) // who waits is not on the list
  await expect(page.getByTestId('attendance-segment-queue')).toContainText('2')
  await page.getByTestId('attendance-segment-queue').click()

  const queue = page.getByTestId('attendance-queue')
  await expect(queue.getByRole('listitem')).toHaveCount(2)
  for (const [i, student] of waiting.entries()) {
    const item = queue.getByRole('listitem').nth(i)
    await expect(item).toHaveAttribute('data-id', ids[i]!)
    await expect(item).toContainText(student.legalName)
    await expect(item).toContainText(`${i + 1}`)
  }
  await expect(queue).toContainText('Если место освободится больше чем за 2 часа до начала')
  await expect(queue.getByRole('button')).toHaveCount(0)
})

test('A3 · the list is confirmed, and the students have their hours and certificates', async ({ page, browser }) => {
  const [teacher, present, second, absent] = await Promise.all([
    createTeacher('verified'),
    createParticipant(),
    createParticipant(),
    createParticipant(),
  ])
  const action = await createAction(teacher, { from: -5 * HOUR, to: -2 * HOUR })
  const [presentId] = await signUp(action, [present, second], 'attended')
  const [absentId] = await signUp(action, [absent])

  await open(page, teacher, boardOf(action))
  await expect(page.getByTestId('attendance-confirm')).toHaveText('Подтвердить список (2)')
  await page.getByTestId('attendance-confirm').click()
  const sheet = page.getByTestId('attendance-confirm-sheet')
  await expect(sheet).toContainText('2 участника получат по 3 ч и грамоту. 1 не отмечен — ему ничего не начислится.')
  await page.getByTestId('attendance-confirm-submit').dblclick() // a second tap books nothing twice
  await expect(sheet).toBeHidden()
  const notice = page.getByTestId('attendance-confirmed-notice')
  await expect(notice).toHaveText('Список подтверждён · выдано грамот: 2')
  await expect(page.getByTestId('attendance-confirm')).toHaveCount(0)
  await expect(rowOf(page, presentId)).toContainText('Подтверждено')
  await expect(rowOf(page, absentId)).toContainText('Не отмечено')
  await page.reload()
  await expect(notice).toHaveText('Грамоты выданы: 2')
  await expect(page.getByTestId('attendance-toggle')).toHaveCount(0) // read-only now
  await expect(page.getByTestId('attendance-row-menu')).toHaveCount(0)

  const booked = await service.from('hours_ledger').select('user_id, hours, kind').eq('initiative_id', action.id)
  expect(booked.data).toHaveLength(2)
  expect(booked.data).toEqual(
    expect.arrayContaining([present, second].map(({ id }) => ({ user_id: id, hours: 3, kind: 'initiative' }))),
  )
  const { data: certificates } = await service
    .from('certificates')
    .select('recipient_id, kind, code')
    .eq('initiative_id', action.id)
  expect(certificates!.map((c) => [c.recipient_id, c.kind]).sort()).toEqual(
    [present, second].map(({ id }) => [id, 'volunteer_hours']).sort(),
  )
  expect(await signupOf(action, absent)).toMatchObject({ status: 'no_show', confirmed_at: null })
  const { data: done } = await service.from('initiatives').select('status').eq('id', action.id).single()
  expect(done).toEqual({ status: 'completed' })

  const code = certificates!.find((c) => c.recipient_id === present.id)!.code
  expect(code).toMatch(/^QDM-[0-9A-Z]{4}-[0-9A-Z]{4}$/)
  const theirs = await signInAs(browser, present, `/volunteer/${action.id}`)
  await expect(theirs.getByTestId('volunteer-join-panel')).toContainText('Участие подтверждено · +3 ч')
  await theirs.getByTestId('volunteer-certificate-link').click()
  await expect(theirs).toHaveURL(/\/me\/certificates$/)
  const moment = theirs.getByTestId('first-certificate')
  await expect(moment).toContainText('Твоя первая грамота!')
  await moment.getByRole('button', { name: 'Открыть' }).click()
  await expect(moment).toBeHidden()
  const certificate = theirs.getByTestId('certificate-card')
  await expect(certificate).toHaveCount(1)
  await expect(certificate).toContainText(action.title)
  await expect(certificate).toContainText(code)
  await theirs.goto('/me')
  const hours = theirs.getByTestId('hours-row')
  await expect(hours).toHaveCount(1)
  await expect(hours).toContainText(action.title)
  await expect(hours).toContainText('+3 ч')
  await expect(hours).toContainText('Подтверждено')
  await theirs.close()

  const absentee = await signInAs(browser, absent, '/me/certificates')
  await expect(absentee.getByTestId('certificates')).toContainText('Здесь появятся грамоты.')
  await absentee.close()
})

test('hours of one student, with a reason, and no more than 8 a day', async ({ page, browser }) => {
  const [teacher, less, more] = await Promise.all([createTeacher('verified'), createParticipant(), createParticipant()])
  const action = await createAction(teacher, { from: -5 * HOUR, to: -2 * HOUR })
  const [lessId, moreId] = await signUp(action, [less, more], 'attended')
  await open(page, teacher, boardOf(action))
  await setHours(page, rowOf(page, lessId), '2.5', 'ушёл раньше')
  await expect(rowOf(page, lessId)).toContainText('+2,5 ч')
  await setHours(page, rowOf(page, moreId), '10', 'готовил зал')
  await expect(rowOf(page, moreId)).toContainText('+10 ч')
  expect(await signupOf(action, less)).toMatchObject({ hours: 2.5, confirmed_at: null })

  await page.getByTestId('attendance-confirm').click()
  await expect(page.getByTestId('attendance-confirm-sheet')).toContainText('Часы изменены: 2')
  await page.getByTestId('attendance-confirm-submit').click()
  await expect(page.getByTestId('attendance-confirmed-notice')).toContainText('выдано грамот: 2')
  await expect(page.getByTestId('attendance-confirmed-notice')).toContainText(
    'У 1 участника часы ограничены: не больше 8 ч в день.',
  )
  await expect(rowOf(page, moreId)).toContainText('+8 ч')
  expect(await signupOf(action, less)).toMatchObject({ hours: 2.5 })
  expect(await signupOf(action, more)).toMatchObject({ hours: 8 })

  await expect(page.getByTestId('attendance-row-menu')).toHaveCount(0)
  const late = await (
    await clientFor(teacher)
  ).rpc('set_signup_hours', { p_signup_id: lessId!, p_hours: 3, p_reason: 'передумал' })
  expect(late.error?.message).toBe('signup_already_confirmed')

  const theirs = await signInAs(browser, less, '/me')
  await expect(theirs.getByTestId('hours-row')).toContainText('+2,5 ч')
  await theirs.close()
})

test('after the confirmation only the school corrects hours, for a week', async ({ page, browser }) => {
  const [teacher, student] = await Promise.all([createTeacher('verified'), createParticipant()])
  const action = await createAction(teacher, { from: -5 * HOUR, to: -2 * HOUR })
  const [signupId] = await signUp(action, [student], 'attended')
  const confirmed = await (await clientFor(teacher)).rpc('confirm_attendance', { p_initiative_id: action.id })
  expect(confirmed.error).toBeNull()
  const report = 'Часы посчитаны неверно'
  const { error } = await student.client.rpc('dispute_hours', { p_signup_id: signupId!, p_message: report })
  expect(error).toBeNull()

  await open(page, teacher, boardOf(action))
  await expect(rowOf(page, signupId)).toContainText(`Сообщение об ошибке: ${report}`)
  await expect(page.getByTestId('attendance-row-menu')).toHaveCount(0)

  const school = await signInAs(browser, ZAVUCH, boardOf(action))
  const row = rowOf(school, signupId)
  await expect(row).toContainText(`Сообщение об ошибке: ${report}`)
  // P7-S6: hours and certificate change together, so hours alone only when no valid certificate names them
  await row.getByTestId('certificate-menu').click()
  await expect(school.getByRole('menuitem')).toHaveText(['Открыть проверку', 'Исправить грамоту', 'Отозвать грамоту'])
  await school.keyboard.press('Escape')
  const issued = await service.from('certificates').select('code').eq('signup_id', signupId!).single()
  const revoked = await (
    await clientFor(ZAVUCH)
  ).rpc('revoke_certificate', { p_code: issued.data!.code, p_reason: 'часы посчитаны неверно' })
  expect(revoked.error).toBeNull()
  await school.reload()
  await expect(row).toContainText('Грамота отозвана')
  await setHours(school, row, '1', 'ушёл через час', 'certificate-menu')
  await expect(row).toContainText('+1 ч')
  const { data: ledger } = await service
    .from('hours_ledger')
    .select('hours, kind, note')
    .eq('user_id', student.id)
    .order('created_at')
  expect(ledger).toEqual([
    { hours: 3, kind: 'initiative', note: null },
    { hours: -2, kind: 'adjustment', note: 'ушёл через час' },
  ])
  const { data: certificate } = await service.from('certificates').select('hours').eq('signup_id', signupId!).single()
  expect(certificate).toEqual({ hours: 3 }) // what was issued stays as it was

  const theirs = await signInAs(browser, student, '/me')
  await expect(theirs.getByTestId('hours-row')).toContainText('+1 ч')
  await theirs.close()

  const longAgo = new Date(Date.now() - 8 * 86_400_000).toISOString()
  const aged = await service.from('initiative_signups').update({ confirmed_at: longAgo }).eq('id', signupId!)
  expect(aged.error).toBeNull()
  await school.reload()
  await row.getByTestId('certificate-menu').click()
  // The certificate says 3 hours and the account holds 1, so it does not come back; a corrected one can be given (P7 G9)
  await expect(school.getByRole('menuitem')).toHaveText(['Открыть проверку', 'Исправить грамоту'])
  await school.close()
})

test('A4 · another teacher sees the numbers and no names', async ({ page }) => {
  const [teacher, colleague, student] = await Promise.all([
    createTeacher('verified'),
    createTeacher('verified'),
    createParticipant(),
  ])
  const action = await createAction(teacher)
  await signUp(action, [student])
  await open(page, colleague, boardOf(action, 'scan'))
  await expect(page.getByTestId('attendance-not-curator')).toHaveText(
    'Вы не куратор этой акции. Список участников видят куратор и завуч.',
  )
  await expect(page.getByTestId('attendance-counts')).toContainText('1')
  for (const id of ['attendance-row', 'attendance-scanner', 'attendance-segment-list', 'initiative-menu'])
    await expect(page.getByTestId(id)).toHaveCount(0)
  const html = await page.content()
  expect(html).not.toContain(student.lastName)
  expect(html).not.toContain(student.displayName)
  const { error } = await (
    await clientFor(colleague)
  ).rpc('mark_attendance', { p_initiative_id: action.id, p_user_id: student.id })
  expect(error?.message).toBe('forbidden')
})

test('a grant that has run out marks nobody, and /scan is closed before any camera', async ({ page }) => {
  const [teacher, coordinator, student] = await Promise.all([
    createTeacher('verified'),
    createParticipant(),
    createParticipant(),
  ])
  const action = await createAction(teacher)
  const [signupId] = await signUp(action, [student])
  const curator = await clientFor(teacher)
  await grantCoordinator(curator, action, coordinator, HOUR)
  // The open list looks for the marks of others at once and then every 10 s; the grant ends between two looks
  const firstLook = page.waitForResponse((r) => r.url().includes('/rest/v1/initiative_signups?'))
  await open(page, coordinator, doorOf(action, 'list'))
  await firstLook
  await grantCoordinator(curator, action, coordinator, -1)
  await press(rowOf(page, signupId))
  await expect(toast(page, 'Это действие вам недоступно.')).toBeVisible()
  await expect(chipOf(rowOf(page, signupId))).toHaveText('Отметить') // the tick is taken back
  expect(await signupOf(action, student)).toMatchObject({ status: 'registered' })

  await visit(page, doorOf(action), 'scan-no-grant')
  await expect(page.getByTestId('scan-no-grant')).toContainText('Сканер только для координаторов')
  for (const id of ['attendance-board', 'attendance-scanner', 'scan-explainer'])
    await expect(page.getByTestId(id)).toHaveCount(0)
  expect(await page.evaluate(() => typeof window.__qadamScan)).toBe('undefined')
  expect(await page.content()).not.toContain(action.title)
  await visit(page, '/scan', 'scan-no-grant')
  await visit(page, '/home', 'home-pill')
  await expect(page.getByTestId('home-pill')).not.toContainText('Открыть сканер')
})

test('nobody is marked earlier than an hour before the start', async ({ page, browser }) => {
  const [teacher, coordinator, student] = await Promise.all([
    createTeacher('verified'),
    createParticipant(),
    createParticipant(),
  ])
  const [early, near] = [
    await createAction(teacher, { from: HOUR + 5, to: 2 * HOUR }),
    await createAction(teacher, { from: HOUR - 5, to: 2 * HOUR }),
  ]
  const [earlyId] = await signUp(early, [student])
  const [openId] = await signUp(near, [student])
  const curator = await clientFor(teacher)
  await grantCoordinator(curator, early, coordinator)
  const tooEarly = 'Отмечать участников можно незадолго до начала акции.'
  const calls = watchMarks(page)

  await open(page, teacher, boardOf(early))
  await expect(page.getByTestId('attendance-locked')).toContainText(tooEarly)
  await expect(chipOf(rowOf(page, earlyId))).toHaveAttribute('aria-disabled', 'true')
  await chipOf(rowOf(page, earlyId)).click({ force: true })
  await expect(chipOf(rowOf(page, earlyId))).toHaveText('Отметить')
  for (const id of ['attendance-mark', 'attendance-walkin', 'attendance-mark-all'])
    await expect(page.getByTestId(id)).toHaveCount(0)
  await page.getByTestId('attendance-segment-scan').click()
  await expect(page.getByTestId('attendance-locked')).toContainText(tooEarly)
  await expect(page.getByTestId('attendance-scanner')).toHaveCount(0)
  expect(calls).toHaveLength(0)
  const { error } = await curator.rpc('mark_attendance', { p_initiative_id: early.id, p_user_id: student.id })
  expect(error?.message).toBe('too_early')

  const door = await signInAs(browser, coordinator, doorOf(early))
  await expect(door.getByTestId('attendance-locked')).toContainText(tooEarly)
  await expect(door.getByTestId('attendance-scanner')).toHaveCount(0)
  await door.close()

  await visit(page, boardOf(near)) // 55 minutes before the start
  await expect(page.getByTestId('attendance-mark')).toHaveText('Отметить участников')
  await press(rowOf(page, openId))
  await expect.poll(() => signupOf(near, student)).toMatchObject({ status: 'attended' })
})

test('marking opens by itself, on a computer whose clock is ahead as well', async ({ page }) => {
  test.setTimeout(90_000)
  const [teacher, student] = await Promise.all([createTeacher('verified'), createParticipant()])
  await signIn(page, teacher)
  await page.addInitScript(() => {
    const now = Date.now.bind(Date)
    Date.now = () => now() + 20_000
  })
  const action = await createAction(teacher, { from: HOUR + 0.4, to: 2 * HOUR })
  await signUp(action, [student])
  await visit(page, boardOf(action))
  await expect(page.getByTestId('attendance-locked')).toBeVisible()
  await expect(page.getByTestId('attendance-mark')).toBeVisible({ timeout: 45_000 })
  await expect(page.getByTestId('attendance-locked')).toHaveCount(0)
})

test('an action that is over says so in the list, on its page and to a colleague', async ({ page, browser }) => {
  const [teacher, colleague] = await Promise.all([createTeacher('verified'), createTeacher('verified')])
  const action = await createAction(teacher, { from: -5 * HOUR, to: -2 * HOUR })
  await open(page, teacher, '/teacher/initiatives', 'teacher-initiatives-mine')
  const inList = page.getByTestId('teacher-initiative').filter({ hasText: action.title })
  await expect(inList).toContainText('Акция прошла')
  await inList.getByRole('link').click()
  const board = page.getByTestId('attendance-board')
  await expect(board).toContainText('Акция прошла')
  await expect(board).not.toContainText('Открыта запись')
  const theirs = await signInAs(browser, colleague, boardOf(action))
  await expect(theirs.getByTestId('attendance-not-curator')).toBeVisible()
  await expect(theirs.getByTestId('attendance-board')).toContainText('Акция прошла')
  await expect(theirs.getByTestId('attendance-board')).not.toContainText('Открыта запись')
  await theirs.close()
})

test('after the end: codes for 6 hours, ticks for 14 days', async ({ page }) => {
  const [teacher, student] = await Promise.all([createTeacher('verified'), createParticipant()])
  const [byList, closed] = [
    await createAction(teacher, { from: -8 * HOUR, to: -7 * HOUR }),
    await createAction(teacher, { from: -14 * DAY - 2 * HOUR, to: -14 * DAY - HOUR }),
  ]
  const [byListId] = await signUp(byList, [student])
  const [closedId] = await signUp(closed, [student])
  const curator = await clientFor(teacher)
  const token = await tokenOf(student)

  await open(page, teacher, boardOf(byList, 'scan'))
  await expect(page.getByTestId('attendance-locked')).toContainText('Отметка по QR закрыта')
  await expect(page.getByTestId('attendance-scanner')).toHaveCount(0)
  const scanned = await curator.rpc('mark_attendance', { p_initiative_id: byList.id, p_participant_token: token })
  expect(scanned.error?.message).toBe('qr_window_closed')
  await page.getByTestId('attendance-segment-list').click()
  await press(rowOf(page, byListId))
  await expect.poll(() => signupOf(byList, student)).toMatchObject({ status: 'attended', attendance_method: 'manual' })

  await visit(page, boardOf(closed))
  await expect(page.getByTestId('attendance-locked')).toContainText('в течение 14 дней после акции')
  await expect(chipOf(rowOf(page, closedId))).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByTestId('attendance-walkin')).toHaveCount(0)
  const ticked = await curator.rpc('mark_attendance', { p_initiative_id: closed.id, p_user_id: student.id })
  expect(ticked.error?.message).toBe('attendance_window_closed')
})
