import { expect, test } from '@playwright/test'
import { signIn, signInAs } from './fixtures/sign-in'
import { account, createConfirmedUser, createInvite, surname } from './fixtures/users'
import { hydrated } from './helpers'

// P2-S14 · ROLE4: a committee joins with a one-use code the admin made in /admin/invites.
test('the code from /signup carries into onboarding and works once', async ({ page, browser }) => {
  const institution = `Университет ${surname()}`
  const admin = await signInAs(browser, account('admin@qadam.test'), '/admin/invites')
  await admin.getByTestId('admin-invite-create').click()
  await admin.getByTestId('admin-invite-save').click()
  await expect(admin.getByTestId('invite-institution')).toHaveAttribute('aria-invalid', 'true')
  await admin.getByTestId('invite-institution').fill(institution)
  await admin.getByTestId('admin-invite-save').click()
  const code = (await admin.getByTestId('admin-invite-code').textContent())!
  expect(code).toMatch(/^KOM-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  await admin.getByTestId('admin-invite-done').click()
  await expect(admin.getByTestId('admin-invite-code')).toHaveCount(0) // shown once
  const row = admin.getByTestId('admin-invite-row').filter({ hasText: institution })
  await expect(row).toContainText('Действует')
  await expect(row).not.toContainText(code)

  await page.goto('/signup?role=committee')
  await hydrated(page)
  await page.getByTestId('signup-invite-code').fill(code.toLowerCase())
  await page.getByTestId('signup-next').click()
  await expect(page.getByTestId('auth-google')).toBeVisible()
  expect(page.url()).not.toContain(code)

  await signIn(page, await createConfirmedUser(), '?role=committee')
  await expect(page.getByTestId('onb-institution')).toContainText(institution)
  await page.getByTestId('onb-next').click()
  await page.getByTestId('onb-last-name').fill('Абенова')
  await page.getByTestId('onb-first-name').fill('Динара')
  await page.getByTestId('onb-next').click()
  await expect(page.getByTestId('onb-step-3')).toBeVisible()
  await page.getByTestId('onb-next').click()
  await page.getByTestId('onb-next').click()
  await expect(page.getByTestId('onb-rules')).toHaveAttribute('aria-invalid', 'true') // the rules come first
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

  await admin.reload()
  await hydrated(admin)
  await expect(row).toContainText('Использован')
  await admin
    .getByTestId('admin-member-row')
    .filter({ hasText: institution })
    .getByTestId('admin-member-revoke')
    .click()
  await admin.getByTestId('confirm-sheet-confirm').click()
  await expect(admin.getByTestId('admin-member-row').filter({ hasText: institution })).toContainText('Отозван')
  await admin.close()
  await page.reload()
  await expect(page.getByTestId('committee-home')).toHaveCount(0) // closed on the next request
})

test('a revoked code no longer works', async ({ page, browser }) => {
  const institution = `Университет ${surname()}`
  const code = await createInvite(institution)
  const admin = await signInAs(browser, account('admin@qadam.test'), '/admin/invites')
  const row = admin.getByTestId('admin-invite-row').filter({ hasText: institution })
  await row.getByTestId('admin-invite-revoke').click()
  await admin.getByTestId('confirm-sheet-confirm').click()
  await expect(row).toContainText('Отозван')
  await admin.close()
  await signIn(page, await createConfirmedUser(), '?role=committee')
  await page.getByTestId('onb-invite-code').fill(code)
  await expect(page.getByTestId('onb-problem')).toBeVisible()
})
