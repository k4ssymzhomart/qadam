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

test('at 390 the blocks run top to bottom in the P1-S4 order', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const blocks = [
    page.getByTestId('portal-hero'),
    page.getByTestId('portal-headline'),
    page.getByText('Волонтёрство, проекты и ресерчи школы.', { exact: false }).first(),
    page.getByRole('radiogroup').first(),
    page.getByTestId('portal-google'),
    page.getByText('или по почте', { exact: true }),
    page.getByTestId('portal-email'),
    page.getByTestId('portal-get-code'),
    page.getByTestId('portal-password-toggle'),
    page.getByTestId('portal-signup'),
    page.getByTestId('portal-guest'),
    page.getByRole('contentinfo'),
  ]
  const tops: number[] = []
  for (const block of blocks) tops.push((await block.boundingBox())!.y)
  expect(tops).toEqual([...tops].sort((a, b) => a - b))
  expect(new Set(tops).size).toBe(tops.length)
})

test('offline: the banner shows and the auth controls are aria-disabled', async ({ page, context }) => {
  const controls = ['portal-google', 'portal-get-code']
  await context.setOffline(true)
  await expect(page.getByTestId('offline-banner')).toBeVisible()
  await expect(page.getByTestId('offline-banner')).toHaveText('Нет сети')
  for (const id of controls) await expect(page.getByTestId(id)).toHaveAttribute('aria-disabled', 'true')
  await context.setOffline(false)
  await expect(page.getByTestId('offline-banner')).toBeHidden()
  for (const id of controls) await expect(page.getByTestId(id)).not.toHaveAttribute('aria-disabled')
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

test('guest link, password mode and the reset link', async ({ page }) => {
  await expect(page.getByTestId('portal-guest')).toHaveAttribute('href', '/explore')
  await page.getByTestId('portal-password-toggle').click()
  await expect(page.getByTestId('portal-password')).toHaveAttribute('autocomplete', 'current-password')
  await expect(page.getByTestId('portal-sign-in')).toBeVisible()
  await expect(page.getByTestId('portal-forgot')).toBeVisible()
  await expect(page.getByTestId('portal-get-code')).toHaveCount(0)
  await page.getByTestId('portal-with-code').click()
  await expect(page.getByTestId('portal-get-code')).toBeVisible()
  await page.getByTestId('portal-password-toggle').click()
  await page.getByTestId('portal-forgot').click()
  await expect(page).toHaveURL(/\/login\?view=reset$/)
  await expect(page.getByTestId('auth-reset')).toBeVisible()
})

test('exactly one visible ink action and no sideways scroll', async ({ page }) => {
  await expect(page.locator('[data-variant="ink"]').filter({ visible: true })).toHaveCount(1)
  await page.setViewportSize({ width: 360, height: 780 })
  expect(await overflows(page)).toEqual([])
})
