import { expect, test } from '@playwright/test'
import { signIn } from './fixtures/sign-in'
import { createConfirmedUser, createStudent, createTeacher } from './fixtures/users'
import { hydrated } from './helpers'

// P2-S10 · N9, ROLE1–ROLE4: the page of another role shows «no access» inside the person's own shell.
test('a student cannot open the pages of other roles', async ({ page }) => {
  await signIn(page, await createStudent())
  for (const path of ['/teacher', '/teacher/school', '/committee', '/admin', '/admin/schools', '/admin/invites']) {
    await page.goto(path)
    await expect(page.getByTestId('no-access')).toBeVisible()
  }
  await page.goto('/')
  await expect(page).toHaveURL(/\/home$/)
  await page.goto('/login?next=%2Fhome')
  await expect(page).toHaveURL(/\/home$/)
})

test('a waiting teacher cannot open the pages of other roles', async ({ page }) => {
  await signIn(page, await createTeacher())
  for (const path of ['/home', '/committee', '/admin', '/teacher/school']) {
    await page.goto(path)
    await expect(page.getByTestId('no-access')).toBeVisible()
  }
  await page.goto('/me/settings') // their own account stays open to them
  await expect(page.getByTestId('settings')).toBeVisible()
})

test('a confirmed teacher cannot open the school hub or the admin pages', async ({ page }) => {
  await signIn(page, await createTeacher('verified'))
  for (const path of ['/teacher/school', '/admin/schools', '/admin/invites']) {
    await page.goto(path)
    await expect(page.getByTestId('no-access')).toBeVisible()
  }
})

test('an account without a profile is sent to onboarding from every role’s page', async ({ page }) => {
  await signIn(page, await createConfirmedUser())
  for (const path of ['/home', '/teacher', '/committee']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/onboarding/)
  }
})

test('a wrong password says so and keeps the email', async ({ page }) => {
  const user = await createStudent()
  await page.goto('/login')
  await hydrated(page)
  await page.getByTestId('auth-with-password').click()
  await page.getByTestId('auth-email').fill(user.email)
  await page.getByTestId('auth-password').fill('not-the-password')
  await page.getByTestId('auth-sign-in').click()
  await expect(page.getByTestId('auth-error')).toContainText('Неверная почта или пароль')
  await expect(page.getByTestId('auth-email')).toHaveValue(user.email)
})

test('an account waiting for deletion can only cancel or sign out', async ({ page }) => {
  const user = await createStudent()
  await signIn(page, user)
  await page.goto('/me/settings')
  await hydrated(page)
  await page.getByTestId('settings-delete').click()
  await page.getByTestId('confirm-sheet-confirm').click()
  await expect(page).toHaveURL(/\/(login)?$/) // signed out at once
  await signIn(page, user)
  await expect(page.getByTestId('deletion-pending')).toBeVisible()
  await hydrated(page)
  await page.getByTestId('deletion-cancel').click()
  await expect(page.getByTestId('student-home')).toBeVisible()
})
