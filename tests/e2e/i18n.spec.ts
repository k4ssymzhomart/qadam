import { expect, test, type Page } from '@playwright/test'
import { hydrated } from './helpers'

// P1-S6 · N2. Layout is width-driven, so Desktop Chrome covers both switcher variants with explicit sizes.
test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'runs once, in Desktop Chrome')

const HEADLINE = {
  ru: 'Каждый шаг — в портфолио.',
  kk: 'Әр қадамың — портфолиоңда.',
  en: 'Every step counts.',
} as const
const visibleSwitcher = (page: Page) => page.getByTestId('lang-switcher').filter({ visible: true }).first()

async function expectLocale(page: Page, locale: keyof typeof HEADLINE) {
  await expect(page.locator('html')).toHaveAttribute('lang', locale)
  await expect(page.getByTestId('portal-headline')).toHaveText(HEADLINE[locale])
  expect(new URL(page.url()).pathname).toBe('/')
  const cookie = (await page.context().cookies()).find((c) => c.name === 'NEXT_LOCALE')
  expect(cookie?.value).toBe(locale)
  expect(cookie?.sameSite).toBe('Lax')
}

test('the inline switcher (390) changes the language without a URL change', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await hydrated(page)
  await visibleSwitcher(page).getByTestId('lang-option-kk').click()
  await expectLocale(page, 'kk')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'kk')
  await hydrated(page)
  await visibleSwitcher(page).getByTestId('lang-option-en').click()
  await expectLocale(page, 'en')
})

test('the compact switcher (768) opens the language list', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await page.goto('/')
  await hydrated(page)
  await visibleSwitcher(page).click()
  const kk = page.getByRole('menu').getByTestId('lang-option-kk')
  await expect(kk.locator('[lang="kk"]')).toHaveText('Қазақша')
  await kk.click()
  await expectLocale(page, 'kk')
})

test('Accept-Language decides without a cookie (kk-KZ → kk)', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'kk-KZ' })
  const page = await context.newPage()
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'kk')
  await expect(page.getByTestId('portal-headline')).toHaveText(HEADLINE.kk)
  await context.close()
})
