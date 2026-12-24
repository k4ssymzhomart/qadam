import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { signIn, signInAs } from './fixtures/sign-in'
import { account, clientFor, createStudent, createTeacher, service, surname } from './fixtures/users'
import { hydrated, pick } from './helpers'

// P2-S20 · N5, N9: what a student decides about their own page, and what needs a parent.
test('committee view: asks for consent once, opens after the school recorded it', async ({ page, browser }) => {
  const name = surname()
  const student = await createStudent({ grade: 10, lastName: name })
  await signIn(page, student)
  await page.goto('/me/settings')
  await hydrated(page)
  const toggle = page.getByTestId('settings-committee-toggle')
  await toggle.click()
  await expect(page.getByTestId('settings-consent-needed')).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await page.getByTestId('settings-ask-consent').click()
  await expect(page.getByTestId('toast').first()).toContainText('Попросили школу')
  await page.getByTestId('settings-ask-consent').click()
  await expect(page.getByTestId('toast').first()).toContainText('Уже попросили') // at most once a week

  const zavuch = await signInAs(browser, account('zavuch@binom.test'), '/teacher/school?view=students')
  const row = zavuch.locator(`[data-testid="school-consent-row"][data-id="${student.id}"]`)
  await expect(row).toContainText(name)
  await row.getByTestId('school-consent-open').click()
  await pick(zavuch.getByTestId('consent-adult_self'))
  await expect(zavuch.getByTestId('consent-contact')).toHaveCount(0) // no parent’s details for an adult student
  await zavuch.getByTestId('consent-received').check()
  await zavuch.getByTestId('consent-save').click()
  await expect(row).toHaveCount(0)
  await zavuch.close()

  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
})

test('grade 7: the grade is read-only and there is no committee switch', async ({ page }) => {
  await signIn(page, account('erasyl@binom.test'))
  await page.goto('/me/settings')
  await hydrated(page)
  await expect(page.getByTestId('settings-grade')).toContainText('7')
  await expect(page.getByTestId('settings-grade').getByRole('button')).toHaveCount(0)
  await expect(page.getByTestId('settings-committee-toggle')).toHaveCount(0)
})

test('signature, name, picture and skills are saved', async ({ page }) => {
  const student = await createStudent()
  await signIn(page, student)
  await page.goto('/me/settings')
  await hydrated(page)
  await page.getByTestId('settings-pseudonym').getByRole('button').click()
  await page.getByTestId('onb-pseudonym').fill('Star-9') // Aru’s
  await page.getByTestId('settings-signature-save').click()
  await expect(page.getByTestId('onb-pseudonym')).toHaveAttribute('aria-invalid', 'true')
  const pseudonym = `Star-${student.id.slice(0, 8)}`
  await page.getByTestId('onb-pseudonym').fill(pseudonym)
  await page.getByTestId('settings-signature-save').click()
  await expect(page.getByTestId('settings-pseudonym')).toContainText(pseudonym)

  await page.getByTestId('settings-name').getByRole('button').click()
  await page.getByTestId('settings-given-name').fill('Дария')
  await page.getByTestId('settings-name-save').click()
  await expect(page.getByTestId('settings-name')).toContainText('Дария')

  await page.goto('/me')
  await hydrated(page)
  await expect(page.locator('h1')).toContainText('Дария')
  await page.getByTestId('me-avatar').click()
  await page.getByTestId('avatar-preset-rocket').click()
  await expect(page.getByTestId('avatar-sheet')).toBeHidden()
  await expect
    .poll(async () => (await service.from('profiles').select('avatar_preset').eq('id', student.id).single()).data)
    .toEqual({ avatar_preset: 'rocket' })
  await page.getByTestId('me-skills-add').click()
  await page.getByTestId('skills-input').fill('Python')
  await page.getByTestId('skills-add').click()
  await page.getByTestId('skills-save').click()
  await expect(page.getByTestId('me-skills')).toContainText('python')
})

test('a teacher’s card, the data file and signing out everywhere', async ({ page }) => {
  const teacher = await createTeacher('verified')
  const second = await clientFor(teacher)
  await signIn(page, teacher)
  await page.goto('/me/settings')
  await hydrated(page)
  await page.getByTestId('settings-teacher-card').getByRole('button').click()
  await page.getByTestId('settings-address').fill('Гүлнара апай')
  await page.getByTestId('settings-card-save').click()
  await expect(page.getByTestId('settings-teacher-card')).toContainText('Гүлнара апай')

  const download = page.waitForEvent('download')
  await page.getByTestId('settings-export').getByRole('button').click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^qadam-export-\d{4}-\d{2}-\d{2}\.json$/)
  expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toMatchObject({ profile: { id: teacher.id } })

  await page.evaluate(() => localStorage.setItem('qadam:draft', 'x'))
  await page.getByTestId('settings-sign-out-all').getByRole('button').click()
  await page.getByTestId('confirm-sheet-confirm').click()
  await expect(page).toHaveURL(/\/(login)?$/)
  expect(await page.evaluate(() => localStorage.getItem('qadam:draft'))).toBeNull()
  // The other device cannot renew its session: it is out when its access token ends, within the hour
  expect((await second.auth.refreshSession()).error).not.toBeNull()
})
