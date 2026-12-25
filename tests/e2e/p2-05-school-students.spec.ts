import { expect, test, type Page } from '@playwright/test'
import { signIn, signInAs } from './fixtures/sign-in'
import { account, createStudent, dropWaiting, service, surname } from './fixtures/users'
import { hydrated, pick } from './helpers'

test.afterEach(dropWaiting)

// P2-S18, P2-S19 · N5, N9, ROLE5: the deputy head decides about students in /teacher/school.
const ZAVUCH = account('zavuch@binom.test')
const HUB = '/teacher/school?view=students'

const openStudent = async (page: Page, name: string) => {
  await page.getByTestId('school-search').fill(name)
  const row = page.getByTestId('school-directory-row')
  await expect(row).toHaveCount(1)
  await row.getByRole('button').click()
  await expect(page.getByTestId('student-sheet')).toBeVisible()
}

test('the queue: confirm one student, answer «Не наш ученик» about another', async ({ page, browser }) => {
  const ours = await createStudent({ verified: false, lastName: surname() })
  const stranger = await createStudent({ verified: false, lastName: surname() })
  await signIn(page, ZAVUCH)
  await page.goto(HUB)
  await hydrated(page)
  const row = (id: string) => page.locator(`[data-testid="school-student-row"][data-id="${id}"]`)

  await row(ours.id).getByTestId('school-student-confirm').click()
  await expect(page.getByTestId('toast')).toBeVisible()
  await expect(row(ours.id)).toHaveCount(0)

  await row(stranger.id).getByTestId('school-student-not-ours').click()
  await page.getByTestId('confirm-sheet-confirm').click()
  await expect(row(stranger.id)).toHaveCount(0)

  const confirmed = await signInAs(browser, ours, '/home')
  await expect(confirmed.getByTestId('confirm-school-card')).toHaveCount(0)
  await confirmed.close()
  const declined = await signInAs(browser, stranger, '/home')
  await expect(declined.getByTestId('confirm-school-card')).toBeVisible()
  await declined.close()
  const { count } = await service
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', stranger.id)
  expect(count).toBe(0) // the answer arrives without a notification
})

test('a student’s sheet: consent, then a lower grade closes the committee view', async ({ page, browser }) => {
  const name = surname()
  const student = await createStudent({ grade: 10, lastName: name })
  await signIn(page, ZAVUCH)
  await page.goto(HUB)
  await hydrated(page)
  await openStudent(page, name)
  expect(page.url()).not.toContain(encodeURIComponent(name)) // names never reach the address bar

  await page.getByTestId('school-consent-open').last().click()
  await expect(page.getByTestId('consent-sheet')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('consent-sheet')).toBeHidden()
  await expect(page.getByTestId('student-sheet')).toBeVisible() // Esc closed only the sheet on top

  await page.getByTestId('student-consent').getByTestId('school-consent-open').click()
  await page.getByTestId('consent-save').click()
  await expect(page.getByTestId('consent-received')).toHaveAttribute('aria-invalid', 'true')
  await page.getByTestId('consent-received').check()
  await page.getByTestId('consent-name').fill('Сейткали А.')
  await page.getByTestId('consent-save').click()
  await expect(page.getByTestId('student-consent')).toContainText('Сейткали А.')

  const theirs = await signInAs(browser, student, '/me/settings')
  await theirs.getByTestId('settings-committee-toggle').click()
  await expect(theirs.getByTestId('settings-committee-toggle')).toHaveAttribute('aria-checked', 'true')

  await page.getByTestId('student-grade').getByRole('button').click()
  await pick(page.getByTestId('grade-8'))
  await page.getByTestId('grade-save').click()
  await expect(page.getByTestId('student-grade')).toContainText('8')
  await theirs.reload()
  await expect(theirs.getByTestId('settings-privacy')).toBeVisible()
  await expect(theirs.getByTestId('settings-committee-toggle')).toHaveCount(0)
  await theirs.close()
  const { data } = await service.from('profiles').select('grade, committee_visible').eq('id', student.id).single()
  expect(data).toEqual({ grade: 8, committee_visible: false })
})

test('a coordinator status: given, visible to the student, ended with the membership', async ({ page, browser }) => {
  const name = surname()
  const student = await createStudent({ lastName: name })
  await signIn(page, ZAVUCH)
  await page.goto('/teacher/school?view=coordinators')
  await hydrated(page)
  await page.getByTestId('grant-open').click()
  await page.getByTestId('grant-save').click()
  await expect(page.getByTestId('grant-sheet')).toContainText('Выбери') // a student is required
  await page.getByTestId('grant-student').click()
  const list = page.getByRole('dialog').last()
  await list.getByRole('searchbox').fill(name)
  await list.getByRole('searchbox').press('Enter')
  await expect(page.getByTestId('grant-sheet')).toBeVisible() // Enter in the search saves nothing
  await pick(list.getByRole('radio', { name }))
  await page.getByTestId('grant-save').click()
  await expect(page.getByTestId('grant-sheet')).toBeHidden()
  await expect(page.getByTestId('grant-row').filter({ hasText: name })).toBeVisible()

  const theirs = await signInAs(browser, student, '/me')
  await expect(theirs.getByTestId('me-coordinator')).toBeVisible()

  await page.goto(HUB)
  await hydrated(page)
  await openStudent(page, name)
  await expect(page.getByTestId('student-grants').getByTestId('grant-row')).toHaveCount(1)
  await page.getByTestId('student-revoke').click()
  await page.getByTestId('confirm-sheet-confirm').click()
  await expect(page.getByTestId('student-confirm')).toBeVisible()
  await expect(page.getByTestId('student-grants').getByTestId('grant-row')).toHaveCount(0)
  await theirs.reload()
  await expect(theirs.getByTestId('me')).toBeVisible()
  await expect(theirs.getByTestId('me-coordinator')).toHaveCount(0)
  await theirs.close()
})
