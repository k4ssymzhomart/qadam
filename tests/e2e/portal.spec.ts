import { expect, test } from '@playwright/test'
import { BASE_URL, hydrated, overflows } from './helpers'

// P1-S4 · FLOW1 (UI) · N3: the portal at every project's viewport.
test.beforeEach(async ({ page, context }) => {
  await context.addCookies([{ name: 'NEXT_LOCALE', value: 'ru', url: BASE_URL }])
  await page.goto('/')
  await hydrated(page)
})

test('shows the headline, lead, segment and the auth panel in order', async ({ page }) => {
  await expect(page.getByTestId('portal-headline')).toHaveText('Каждый шаг — в портфолио.')
  await expect(page.getByText('Волонтёрство, проекты и ресерчи школы.', { exact: false }).first()).toBeVisible()
  await expect(page.getByTestId('portal-role-student')).toBeChecked()
  for (const id of [
    'portal-google',
    'portal-email',
    'portal-get-code',
    'portal-password-toggle',
    'portal-signup',
    'portal-guest',
  ])
    await expect(page.getByTestId(id)).toBeVisible()
  await expect(page.getByTestId('portal-helper')).toHaveCount(0)
})

test('teacher and committee helper lines and the sign-up target follow the segment', async ({ page }) => {
  await expect(page.getByTestId('portal-signup')).toHaveAttribute('href', '/signup?role=student')
  await page.getByTestId('portal-role-teacher').click()
  await expect(page.getByTestId('portal-helper')).toHaveText('Учителей подтверждает школа.')
  await expect(page.getByTestId('portal-signup')).toHaveAttribute('href', '/signup?role=teacher')
  await page.getByTestId('portal-role-committee').click()
  await expect(page.getByTestId('portal-helper')).toContainText('Нужен код приглашения от Qadam.')
  await expect(page.getByTestId('portal-have-code')).toHaveAttribute('href', '/signup?role=committee')
  await expect(page.getByTestId('portal-signup')).toHaveAttribute('href', '/signup?role=committee')
  await page.reload()
  await hydrated(page)
  await expect(page.getByTestId('portal-role-committee')).toBeChecked() // last role on this device
})

test('guest link, password mode and the soon toast', async ({ page }) => {
  await expect(page.getByTestId('portal-guest')).toHaveAttribute('href', '/explore')
  await page.getByTestId('portal-password-toggle').click()
  await expect(page.getByTestId('portal-password')).toHaveAttribute('autocomplete', 'current-password')
  await expect(page.getByTestId('portal-sign-in')).toBeVisible()
  await expect(page.getByTestId('portal-forgot')).toBeVisible()
  await expect(page.getByTestId('portal-get-code')).toHaveCount(0)
  await page.getByTestId('portal-forgot').click()
  await expect(page.getByTestId('portal-get-code')).toBeVisible()
  await page.getByTestId('portal-google').click()
  await expect(page.getByTestId('toast')).toHaveText(/Вход откроется совсем скоро\./)
  await expect(page).toHaveURL(/\/$/)
})

test('exactly one visible ink action and no sideways scroll', async ({ page }) => {
  await expect(page.locator('[data-variant="ink"]').filter({ visible: true })).toHaveCount(1)
  await page.setViewportSize({ width: 360, height: 780 })
  expect(await overflows(page)).toEqual([])
})
