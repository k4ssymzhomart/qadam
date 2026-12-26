import { expect, test } from '@playwright/test'
import { hydrated } from './helpers'

/** What the seed has put on the showcase; other specs publish there at the same time */
const SEEDED = ['50000000-0000-4000-a000-000000000001', '50000000-0000-4000-a000-000000000006']

// P2-S1, P2-S11 · FLOW1, ROLE1: a guest sees the showcase and nothing else.
test('the guest link opens the showcase with masked authors', async ({ page }) => {
  await page.goto('/')
  await hydrated(page)
  await page.getByTestId('portal-guest').click()
  await expect(page).toHaveURL(/\/explore$/)
  const showcase = page.getByTestId('explore')
  for (const id of SEEDED)
    await expect(page.getByTestId('explore-works').locator(`[data-testid="work-card"][data-id="${id}"]`)).toBeVisible()
  await expect(showcase).not.toContainText('@')
  await expect(showcase).not.toContainText('Сейткали')
  const html = await (await page.request.get('/explore')).text() // what a crawler receives
  expect(html.match(/<meta name="robots"[^>]*>/g)).toEqual([expect.stringContaining('noindex')])
})

for (const path of ['/home', '/teacher', '/committee', '/admin', '/onboarding'])
  test(`signed out: ${path} asks to sign in`, async ({ page }) => {
    await page.goto(path)
    await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path)}$`))
    await expect(page.getByTestId('auth-notice')).toBeVisible()
  })

test('an offered next that leaves the site is dropped', async ({ page }) => {
  await page.goto('/login?next=https%3A%2F%2Fexample.com')
  await hydrated(page)
  await expect(page.getByTestId('auth-signup-link')).toBeVisible()
  await expect(page.locator('a[href*="example.com"]')).toHaveCount(0)
})

// P2-S9 · N7: Google refuses to sign people in inside these browsers, so the page never offers it there.
test.describe('inside Instagram', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 Instagram 350.0.0.0',
  })
  for (const path of ['/', '/login', '/signup?role=student'])
    test(`${path} offers another browser or the email code, not Google`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByTestId('inapp-sheet')).toContainText('Instagram')
      await page.getByTestId('inapp-code-here').click()
      await expect(page.getByTestId('inapp-sheet')).toBeHidden()
      await expect(page.getByRole('button', { name: 'Google' })).toHaveCount(0)
      await expect(page.getByTestId(path === '/' ? 'portal-get-code' : 'auth-get-code')).toHaveAttribute(
        'data-variant',
        'ink',
      )
    })
})
