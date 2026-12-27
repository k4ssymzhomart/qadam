import { expect, test } from '@playwright/test'
import { hydrated, ROLES, SAMPLE, smallTargets } from './helpers'

// P1-S2 · G1, N1: role shells in /dev/ui/shells. Width-driven: Desktop Chrome with explicit sizes.
test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'runs once, in Desktop Chrome')

for (const role of ROLES) {
  test(`${role}: four tabs at 390, the rail with extras at 768 and 1440`, async ({ page }) => {
    const s = SAMPLE[role]
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/dev/ui/shells?role=${role}&path=${encodeURIComponent(s.path)}`)
    await hydrated(page)
    const tabbar = page.getByTestId('tabbar')
    await expect(tabbar).toBeVisible()
    for (const key of s.tabs) await expect(tabbar.getByTestId(`tab-${key}`)).toBeVisible()
    await expect(tabbar.getByRole('link')).toHaveCount(4)
    await expect(tabbar.getByTestId(`tab-${s.active}`)).toHaveAttribute('aria-current', 'page')
    await expect(tabbar.getByTestId('tab-label').first()).not.toBeEmpty()
    await expect(page.getByTestId('rail')).toBeHidden()
    expect(await smallTargets(page)).toEqual([])

    for (const width of [768, 1440]) {
      await page.setViewportSize({ width, height: width === 768 ? 1024 : 900 })
      await expect(page.getByTestId('tabbar')).toBeHidden()
      const rail = page.getByTestId('rail')
      await expect(rail).toBeVisible()
      for (const key of [...s.tabs, ...s.extras]) await expect(rail.getByTestId(`rail-${key}`)).toBeVisible()
      expect(await smallTargets(page)).toEqual([])
    }
  })
}

test('rail labels stay inside the rail', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`/dev/ui/shells?role=student&path=${encodeURIComponent('/home')}`)
  const rail = page.getByTestId('rail')
  const box = (await rail.boundingBox())!
  for (const label of await rail.locator('li span:not([aria-hidden])').all()) {
    const b = (await label.boundingBox())!
    expect(b.x).toBeGreaterThanOrEqual(box.x)
    expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width)
  }
})

test('on a phone held sideways every place of the rail is within reach', async ({ page }) => {
  const height = 390
  await page.setViewportSize({ width: 844, height })
  await page.goto(`/dev/ui/shells?role=teacher&path=${encodeURIComponent('/teacher')}`)
  const rail = page.getByTestId('rail')
  const places = rail.getByRole('listitem')
  await expect(rail.getByTestId('rail-profile')).toBeInViewport({ ratio: 1 })
  expect(await smallTargets(page)).toEqual([])
  await places.last().scrollIntoViewIfNeeded()
  await expect(places.last()).toBeInViewport({ ratio: 1 })
  await expect(rail.getByTestId('rail-profile')).toBeInViewport({ ratio: 1 })
  expect((await rail.boundingBox())!.height).toBe(height)
})

test('the rail language menu opens to the right of the rail, inside the viewport', async ({ page }) => {
  for (const size of [
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size)
    await page.goto('/dev/ui/shells?role=student&path=/home')
    await hydrated(page)
    const rail = page.getByTestId('rail')
    await rail.getByTestId('lang-switcher').click()
    const menu = page.getByRole('menu')
    await expect(menu).toBeVisible()
    const box = (await menu.boundingBox())!
    const railBox = (await rail.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(railBox.x + railBox.width)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(size.width)
    expect(box.y + box.height).toBeLessThanOrEqual(size.height)
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
  }
})

test('the focused variant shows no tab bar and no rail', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/dev/ui/shells?role=student&path=/home&variant=focused')
  await hydrated(page)
  await expect(page.getByTestId('tabbar')).toHaveCount(0)
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(page.getByTestId('rail')).toHaveCount(0)
})
