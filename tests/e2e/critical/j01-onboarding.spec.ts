import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { open, signedUp, type } from '../fixtures/critical'
import { profileOf } from '../fixtures/launch'
import { letterTo, needsMail } from '../fixtures/mail'
import { BINOM, clientFor, newEmail, SCHOOL_CODE, service } from '../fixtures/users'

const LIMIT = 45

let email = ''
test.afterEach(async () => {
  const id = await signedUp(email)
  if (id) expect((await service.auth.admin.deleteUser(id)).error).toBeNull()
})

// J-01 · US-QA-03, P7-S19 · F1.1, ROLE2, U1, N5, N9: from the portal to the feed, with a password. The clock runs from the
// first question to the feed; how long a letter takes is not ours to promise.
test('somebody new answers six questions and is on the feed within 45 seconds', async ({ page, request }, {
  annotations,
}) => {
  await needsMail(request)
  email = newEmail()
  const password = `Pw-${randomUUID()}`

  await open(page, '/')
  await expect(page.getByTestId('portal-role-student')).toBeChecked()
  await page.getByTestId('portal-signup').click()
  await page.getByTestId('auth-with-password').click()
  await type(page.getByTestId('auth-email'), email)
  await type(page.getByTestId('auth-password'), password)
  await page.getByTestId('auth-create-account').click()
  await expect(page.getByRole('heading', { name: 'Проверьте почту' })).toBeVisible()
  await page.goto((await letterTo(request, email)).link)

  const next = page.getByTestId('onb-next')
  await expect(page.getByTestId('onb-step-1')).toBeVisible()
  const began = Date.now()
  await type(page.getByTestId('onb-first-name'), 'Айгерим')
  await type(page.getByTestId('onb-last-name'), 'Тестова')
  await page.getByTestId('onb-consent').check()
  await next.click()
  await expect(page.getByTestId('onb-school-binom')).toBeChecked() // the only school
  await type(page.getByTestId('onb-school-code'), SCHOOL_CODE)
  await next.click()
  await page.getByTestId('onb-grade-10').check({ force: true }) // a pill, its input is transparent
  await next.click()
  await page.getByTestId('onb-interest-ecology').click()
  await next.click()
  await expect(page.getByTestId('onb-pseudonym')).toHaveValue(/^qadam-/)
  await next.click()
  await expect(page.getByTestId('onb-visibility-school')).toBeChecked()
  await next.click()
  await expect(page.getByTestId('onb-done')).toContainText('Айгерим')
  await page.getByTestId('onb-open-feed').click()
  await expect(page.getByTestId('student-home')).toBeVisible()
  const seconds = (Date.now() - began) / 1000
  annotations.push({ type: 'onboarding', description: `${seconds.toFixed(1)} s` })
  expect(seconds).toBeLessThanOrEqual(LIMIT)

  // The code has confirmed the school, so everything is open at once
  await expect(page).toHaveURL(/\/home$/)
  await expect(page.getByTestId('home-title')).toHaveText('Начни с одной акции')
  expect(await profileOf({ id: (await signedUp(email))! })).toEqual({
    role: 'student',
    school_id: BINOM,
    grade: 10,
    school_verified_via: 'join_code',
    onboarded_at: expect.any(String),
    committee_visible: false, // nobody outside sees the profile until its owner says so
    first_name: 'Айгерим',
    last_name: 'Тестова',
    author_display_default: 'pseudonym',
  })
  // and the password opens the account from now on
  await expect(() => clientFor({ email, password })).toPass({ timeout: 20_000 })
})
