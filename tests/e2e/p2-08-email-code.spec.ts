import { expect, test } from '@playwright/test'
import { letterTo, needsMail } from './fixtures/mail'
import { clientFor, createStudent, newEmail } from './fixtures/users'
import { hydrated } from './helpers'

// P2-S3 · F1.1: sign-up with the six digits from the email, read from the local mail catcher.
test('a new person signs up with a code; a wrong code is explained', async ({ page, request }) => {
  await needsMail(request)
  const email = newEmail()
  await page.goto('/')
  await hydrated(page)
  await page.getByTestId('portal-email').fill(email)
  await page.getByTestId('portal-get-code').click()
  await expect(page.getByTestId('portal-code-step')).toBeVisible()
  await expect(page.getByTestId('portal-code-step')).not.toContainText(email) // masked

  const { code } = await letterTo(request, email)
  await page.getByTestId('auth-code-field').fill(code === '000000' ? '111111' : '000000')
  await expect(page.getByTestId('portal-code-step')).toContainText('Код не подходит')
  await page.getByTestId('auth-code-field').fill(code)
  await expect(page).toHaveURL(/\/onboarding/)
  expect(page.url()).not.toContain(code)
})

// P2-S5 · the link in the letter opens the form for a new password; it works once.
test('a forgotten password: the letter, a new password, sign in with it', async ({ page, request }) => {
  await needsMail(request)
  const { email, password } = await createStudent()
  await page.goto('/login?view=reset')
  await hydrated(page)
  await page.getByRole('textbox').fill(email)
  await page.locator('form').getByRole('button').first().click()

  const { link } = await letterTo(request, email)
  expect(link).toContain('type=recovery')
  await page.goto(link)
  await expect(page).toHaveURL(/\/me\/settings\?section=password$/)
  await hydrated(page)
  const fresh = `New-${password}`
  await page.getByTestId('settings-new-password').fill(fresh)
  await page.getByTestId('settings-password-save').click()
  await expect(page.getByTestId('toast').first()).toContainText('Пароль обновлён')
  // the account is as old as this test: a password waits for 15 s after a letter has signed somebody in
  await expect(() => clientFor({ email, password: fresh })).toPass({ timeout: 20_000 })
  await expect(clientFor({ email, password })).rejects.toThrow()

  await page.context().clearCookies()
  await page.goto(link)
  await expect(page).toHaveURL(/\/login\?error=confirm_link/)
})
