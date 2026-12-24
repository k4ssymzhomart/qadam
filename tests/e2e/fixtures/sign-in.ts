import { expect, type Page } from '@playwright/test'
import { hydrated } from '../helpers'
import type { TestUser } from './users'

/** Through the real form: «Войти с паролем» on `/login`. */
export async function signIn(page: Page, user: Pick<TestUser, 'email' | 'password'>, query = '') {
  await page.goto(`/login${query}`)
  await hydrated(page)
  await page.getByTestId('auth-with-password').click()
  await page.getByTestId('auth-email').fill(user.email)
  await page.getByTestId('auth-password').fill(user.password)
  await page.getByTestId('auth-sign-in').click()
  await expect(page).not.toHaveURL(/\/login/)
  // /onboarding forwards people who finished it: wait for the page they land on, or a goto() right after races it
  await expect(page.locator('h1').first()).toBeVisible()
}
