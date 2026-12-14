import { expect, test } from '@playwright/test'
import { hydrated } from './helpers'

// P1-S7 · InstallPrompt in /dev/ui (P2 places it on /me).
test('Chromium: a beforeinstallprompt event shows «Установить»', async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || !isMobile, 'Pixel 7 only')
  await page.goto('/dev/ui')
  await hydrated(page)
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & Record<string, unknown>
    event.prompt = () => Promise.resolve()
    event.userChoice = Promise.resolve({ outcome: 'dismissed' })
    window.dispatchEvent(event)
  })
  await expect(page.getByTestId('install-action')).toHaveText('Установить')
})

test('iPhone: «Как установить» opens the two-step sheet', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'iPhone 14 only')
  await page.goto('/dev/ui')
  await hydrated(page)
  const prompt = page.getByTestId('install-prompt')
  await expect(prompt).toBeVisible()
  await prompt.getByTestId('install-action').click()
  const sheet = page.getByTestId('install-ios-sheet')
  await expect(sheet).toBeVisible()
  await expect(sheet).toContainText('Нажми «Поделиться» в панели браузера.')
  await expect(sheet).toContainText('Выбери «На экран „Домой"».')
  await expect(sheet).toContainText('После установки войди ещё раз')
})
