import { expect, test } from '@playwright/test'
import { signIn } from './fixtures/sign-in'
import { createConfirmedUser, createInvite } from './fixtures/users'
import { hydrated } from './helpers'

// P2-S14 · ROLE4: a committee joins with a one-use code. The admin makes it through the RPC until /admin is built.
test('the code from /signup carries into onboarding and works once', async ({ page, browser }) => {
  const code = await createInvite('Тестовый университет')
  await page.goto('/signup?role=committee')
  await hydrated(page)
  await page.getByTestId('signup-invite-code').fill(code.toLowerCase())
  await page.getByTestId('signup-next').click()
  await expect(page.getByTestId('auth-google')).toBeVisible()
  expect(page.url()).not.toContain(code)

  await signIn(page, await createConfirmedUser(), '?role=committee')
  await expect(page.getByTestId('onb-institution')).toContainText('Тестовый университет')
  await page.getByTestId('onb-next').click()
  await page.getByTestId('onb-last-name').fill('Абенова')
  await page.getByTestId('onb-first-name').fill('Динара')
  await page.getByTestId('onb-next').click()
  await expect(page.getByTestId('onb-step-3')).toBeVisible()
  await page.getByTestId('onb-next').click()
  await page.getByTestId('onb-next').click()
  await expect(page.getByTestId('onb-problem')).toBeVisible() // the rules come first
  await page.getByTestId('onb-rules').check()
  await page.getByTestId('onb-consent').check()
  await page.getByTestId('onb-next').click()
  await expect(page).toHaveURL(/\/committee$/)
  await expect(page.getByTestId('committee-home')).toBeVisible()

  const second = await browser.newPage()
  await signIn(second, await createConfirmedUser(), '?role=committee')
  await second.getByTestId('onb-invite-code').fill(code)
  await expect(second.getByTestId('onb-problem')).toBeVisible()
  await second.close()
})
