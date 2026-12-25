import { expect, test } from '@playwright/test'
import { signIn } from './fixtures/sign-in'
import { account, BINOM, createConfirmedUser, SCHOOL_CODE } from './fixtures/users'
import { BASE_URL, hydrated, overflows, smallTargets, squeezed } from './helpers'

// N1, N2 · the signed-in pages of P2 at four widths, in Russian and in the longer Kazakh: nothing sticks out of the
// screen, every target is at least 44 px. The table of the admin pages may scroll inside its card.
const PAGES: Record<string, string[]> = {
  'aru@binom.test': ['/me', '/me/settings'],
  'g.serikovna@binom.test': ['/teacher', '/me', '/me/settings'],
  'zavuch@binom.test': [
    '/teacher',
    ...['students', 'teachers', 'coordinators'].map((v) => `/teacher/school?view=${v}`),
  ],
  'admin@qadam.test': ['/admin', '/admin/schools', `/admin/schools?school=${BINOM}`, '/admin/invites'],
}

for (const [email, paths] of Object.entries(PAGES))
  test(`pages of ${email} fit`, async ({ page, context, browserName, isMobile }) => {
    test.skip(browserName !== 'chromium' || isMobile, 'Desktop Chrome sets the widths itself')
    test.setTimeout(60_000)
    await signIn(page, account(email))
    const problems: string[] = []
    for (const locale of ['ru', 'kk']) {
      await context.addCookies([{ name: 'NEXT_LOCALE', value: locale, url: BASE_URL }])
      for (const path of paths) {
        await page.goto(path)
        await hydrated(page)
        await expect(page.locator('html')).toHaveAttribute('lang', locale)
        for (const width of [320, 390, 768, 1440]) {
          await page.setViewportSize({ width, height: 844 })
          const found = [...(await overflows(page)), ...(await smallTargets(page))]
          problems.push(...found.map((x) => `${locale} ${width} ${path}: ${x}`))
        }
      }
    }
    expect(problems).toEqual([])
  })

// WCAG 1.4.4 · the questions of a student with the text at twice its size
test('onboarding fits with large text', async ({ page, context, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || isMobile, 'Desktop Chrome sets the widths itself')
  await context.addCookies([{ name: 'NEXT_LOCALE', value: 'kk', url: BASE_URL }])
  await signIn(page, await createConfirmedUser(), '?role=student')
  const problems: string[] = []
  const look = async (step: number) => {
    await expect(page.getByTestId(`onb-step-${step}`)).toBeVisible()
    for (const [width, size] of [
      [320, 100],
      [390, 130],
      [390, 200],
      [320, 200],
    ] as const) {
      await page.setViewportSize({ width, height: 844 })
      await page.evaluate((percent) => (document.documentElement.style.fontSize = `${percent}%`), size)
      const covered = await page.getByRole('radio').evaluateAll((radios) => {
        const boxes = radios.map((r) => r.closest('label')!.getBoundingClientRect())
        return boxes.filter((a, i) => {
          const b = boxes[i + 1]
          return b && Math.abs(a.top - b.top) < 2 && a.right > b.left
        }).length
      })
      // twice the text on 320 px leaves room for half a word: there it only has to stay inside
      const found = [...(await overflows(page)), ...(width / size > 1.6 ? await squeezed(page) : [])]
      problems.push(...found.map((x) => `step ${step}, ${width} px, ${size} %: ${x}`))
      if (covered) problems.push(`step ${step}, ${width} px, ${size} %: ${covered} options overlap`)
    }
    await page.evaluate(() => (document.documentElement.style.fontSize = ''))
    await page.waitForTimeout(600) // a second tap right after a step change is ignored on purpose
  }
  const next = () => page.getByTestId('onb-next').click()

  await look(1)
  await page.getByTestId('onb-first-name').fill('Нұрмұхаммед')
  await page.getByTestId('onb-last-name').fill('Тестова')
  await page.getByTestId('onb-consent').check()
  await next()
  await look(2)
  await page.getByTestId('onb-school-code').fill(SCHOOL_CODE)
  await next()
  await look(3)
  await page.getByTestId('onb-grade-10').check({ force: true })
  await next()
  await look(4)
  // A message keeps its width and stays inside the window
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'))
  await page.setViewportSize({ width: 360, height: 740 }) // second: Chrome asks a container again only when it resizes
  await page.route('**/onboarding*', (route) =>
    route.request().method() === 'POST' ? route.abort() : route.continue(),
  )
  await next()
  await expect(page.getByTestId('toast')).toBeInViewport({ ratio: 1 })
  const words = await page.getByTestId('toast').locator('p').boundingBox()
  expect(words!.width).toBeGreaterThan(200)
  await page.unrouteAll()
  await page.evaluate(() => (document.documentElement.style.fontSize = ''))
  await next()
  await look(5)
  await next()
  await look(6)
  await next()
  // The name is the longest word of the last title
  await page.evaluate(() => (document.documentElement.style.fontSize = '130%'))
  await page.setViewportSize({ width: 320, height: 844 })
  const title = (await page.locator('h1').boundingBox())!
  expect(title.x).toBeGreaterThanOrEqual(0)
  expect(title.x + title.width).toBeLessThanOrEqual(320)
  expect(problems).toEqual([])
})

test('the bar of public pages wraps with large text; the language stands at the start of its section', async ({
  page,
  context,
  browserName,
  isMobile,
}) => {
  test.skip(browserName !== 'chromium' || isMobile, 'Desktop Chrome sets the widths itself')
  await signIn(page, account('aru@binom.test'))
  for (const locale of ['ru', 'kk']) {
    await context.addCookies([{ name: 'NEXT_LOCALE', value: locale, url: BASE_URL }])
    await page.goto('/explore')
    await hydrated(page)
    for (const [width, size] of [
      [320, 100],
      [320, 200],
      [375, 200],
    ] as const) {
      await page.setViewportSize({ width, height: 844 })
      await page.evaluate((percent) => (document.documentElement.style.fontSize = `${percent}%`), size)
      const bar = page.getByTestId('public-top-bar')
      const language = bar.getByTestId('lang-switcher').first()
      const cabinet = bar.locator('a[data-variant]:visible')
      for (const control of [language, cabinet])
        await expect(control, `${locale} ${width} px, ${size} %`).toBeInViewport({ ratio: 1 })
      const [a, b] = [(await language.boundingBox())!, (await cabinet.boundingBox())!]
      expect(a.x + a.width < b.x || a.y + a.height < b.y, `${locale} ${width} px, ${size} %: apart`).toBe(true)
    }
    await page.evaluate(() => (document.documentElement.style.fontSize = ''))
    await page.setViewportSize({ width: 360, height: 844 })
    expect((await page.getByTestId('public-top-bar').boundingBox())!.height, 'one row').toBeLessThan(62)
  }
  // the header of the signed-in pages
  const header = page.getByTestId('app-header')
  await page.goto('/home')
  await hydrated(page)
  await expect(header).toHaveCount(1) // the loading picture, with its own, has left
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'))
  await page.setViewportSize({ width: 320, height: 844 })
  await expect(header.getByTestId('lang-switcher')).toBeInViewport({ ratio: 1 })
  await page.evaluate(() => (document.documentElement.style.fontSize = ''))
  await page.goto('/me/settings')
  await hydrated(page)
  const pills = page.locator('main').getByTestId('lang-switcher')
  const left = async (what: typeof pills) => (await what.boundingBox())!.x
  const first = pills.getByRole('button').first()
  expect(await left(first)).toBeCloseTo(await left(pills.locator('xpath=ancestor::section[1]').getByRole('heading')), 0)
})
