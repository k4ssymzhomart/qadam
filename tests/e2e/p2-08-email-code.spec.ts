import { expect, test, type APIRequestContext } from '@playwright/test'
import { newEmail } from './fixtures/users'
import { hydrated } from './helpers'

// P2-S3 · F1.1: sign-up with the six digits from the email, read from the local mail catcher.
const MAIL = 'http://127.0.0.1:54324'

async function codeFor(request: APIRequestContext, email: string): Promise<string> {
  let code = ''
  await expect(async () => {
    const found = await (await request.get(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json()
    code = /\b\d{6}\b/.exec(found.messages?.[0]?.Subject ?? '')?.[0] ?? ''
    expect(code).not.toBe('')
  }).toPass({ timeout: 15_000 })
  return code
}

test('a new person signs up with a code; a wrong code is explained', async ({ page, request }) => {
  const up = await request.get(`${MAIL}/api/v1/info`).catch(() => null)
  test.skip(!up?.ok(), `the local mail catcher does not answer on ${MAIL}`)
  const email = newEmail()
  await page.goto('/')
  await hydrated(page)
  await page.getByTestId('portal-email').fill(email)
  await page.getByTestId('portal-get-code').click()
  await expect(page.getByTestId('portal-code-step')).toBeVisible()
  await expect(page.getByTestId('portal-code-step')).not.toContainText(email) // masked

  const code = await codeFor(request, email)
  await page.getByTestId('auth-code-field').fill(code === '000000' ? '111111' : '000000')
  await expect(page.getByTestId('portal-code-step')).toContainText('Код не подходит')
  await page.getByTestId('auth-code-field').fill(code)
  await expect(page).toHaveURL(/\/onboarding/)
  expect(page.url()).not.toContain(code)
})
