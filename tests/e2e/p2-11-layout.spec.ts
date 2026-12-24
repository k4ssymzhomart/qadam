import { expect, test } from '@playwright/test'
import { signIn } from './fixtures/sign-in'
import { account, BINOM } from './fixtures/users'
import { BASE_URL, hydrated, overflows, smallTargets } from './helpers'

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
