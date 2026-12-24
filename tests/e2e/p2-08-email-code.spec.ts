import { expect, test, type APIRequestContext } from '@playwright/test'
import { clientFor, createStudent, newEmail } from './fixtures/users'
import { BASE_URL, hydrated } from './helpers'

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

// P2-S5 · the link in the letter opens the form for a new password; it works once.
test('a forgotten password: the letter, a new password, sign in with it', async ({ page, request }) => {
  const up = await request.get(`${MAIL}/api/v1/info`).catch(() => null)
  test.skip(!up?.ok(), `the local mail catcher does not answer on ${MAIL}`)
  const { email, password } = await createStudent()
  await page.goto('/login?view=reset')
  await hydrated(page)
  await page.getByRole('textbox').fill(email)
  await page.locator('form').getByRole('button').first().click()

  let link = ''
  await expect(async () => {
    const found = await (await request.get(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json()
    const letter = await (await request.get(`${MAIL}/api/v1/message/${found.messages[0].ID}`)).json()
    link = /href="([^"]+)"/.exec(letter.HTML)![1]!.replaceAll('&amp;', '&')
    expect(link).toContain('type=recovery')
  }).toPass({ timeout: 15_000 })
  // Letters carry the address of `pnpm dev`; the suite runs on its own port
  const here = new URL(link)
  here.port = new URL(BASE_URL).port
  here.searchParams.set('next', here.searchParams.get('next')!.replace('http://localhost:3000', BASE_URL))
  link = here.href

  await page.goto(link)
  await expect(page).toHaveURL(/\/me\/settings\?section=password$/)
  await hydrated(page)
  const fresh = `New-${password}`
  await page.getByTestId('settings-new-password').fill(fresh)
  await page.getByTestId('settings-password-save').click()
  await expect(page.getByTestId('toast').first()).toContainText('Пароль обновлён')
  await clientFor({ email, password: fresh })
  await expect(clientFor({ email, password })).rejects.toThrow()

  await page.context().clearCookies()
  await page.goto(link)
  await expect(page).toHaveURL(/\/login\?error=confirm_link/)
})
