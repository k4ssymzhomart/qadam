import { expect, test, type Page } from '@playwright/test'
import { letterTo, needsMail } from './fixtures/mail'
import { signIn, signInAs } from './fixtures/sign-in'
import {
  account,
  clientFor,
  createConfirmedUser,
  createInvite,
  createStudent,
  createTeacher,
  dropWaiting,
  newEmail,
  SCHOOL_CODE,
  seeded,
  surname,
  waiting,
} from './fixtures/users'
import { BASE_URL, hydrated, pick } from './helpers'

test.afterEach(dropWaiting)

// What the manual walkthrough (P2 §9.4) found and nothing else covered: each test replays the steps of one finding.
const ZAVUCH = account('zavuch@binom.test')

const nameStep = async (page: Page) => {
  await page.getByTestId('onb-first-name').fill('Айгерим')
  await page.getByTestId('onb-last-name').fill('Тестова')
  await page.getByTestId('onb-consent').check()
  await page.getByTestId('onb-next').click()
}

test('a sign-in link cannot lead to another site', async ({ page }) => {
  const user = await createStudent()
  for (const next of ['/..//example.test/a', '/.//example.test', '/%2e%2e//example.test', '/\\example.test']) {
    await page.context().clearCookies()
    await signIn(page, user, `?next=${encodeURIComponent(next)}`)
    expect(new URL(page.url()).origin).toBe(BASE_URL)
  }
})

test('signing up twice answers the same for a known and an unknown address', async ({ page }) => {
  const known = await createConfirmedUser()
  for (const email of [known.email, newEmail()])
    for (let attempt = 0; attempt < 2; attempt++) {
      await page.goto('/signup?role=student')
      await hydrated(page)
      await page.getByTestId('auth-with-password').click()
      await page.getByTestId('auth-email').fill(email)
      await page.getByTestId('auth-password').fill('Pw-e2e-walkthrough')
      await page.getByTestId('auth-create-account').click()
      await expect(page.locator('h1')).toHaveText('Проверьте почту')
    }
})

test('a link confirms the address, not the password that a stranger chose for it', async ({
  page,
  browser,
  request,
}) => {
  await needsMail(request)
  const [mine, theirs] = [newEmail(), newEmail()]
  const password = 'Pw-e2e-before-proof'
  const signUp = async (on: Page, email: string) => {
    await on.goto('/signup?role=student')
    await hydrated(on)
    await on.getByTestId('auth-with-password').click()
    await on.getByTestId('auth-email').fill(email)
    await on.getByTestId('auth-password').fill(password)
    await on.getByTestId('auth-create-account').click()
    await expect(on.locator('h1')).toHaveText('Проверьте почту')
  }
  const stranger = await browser.newPage({ baseURL: BASE_URL })
  await signUp(stranger, theirs)
  const { link } = await letterTo(request, theirs)
  // The stranger keeps trying, also in the moment between the confirmation and the new password
  let waiting = true
  let stolen = 0
  const attempts = Array.from({ length: 4 }, async () => {
    while (waiting)
      await clientFor({ email: theirs, password }).then(
        () => stolen++,
        () => {},
      )
  })
  await page.goto(link)
  await expect(page.getByTestId('onb-step-1')).toBeVisible()
  waiting = false
  await Promise.all(attempts)
  expect(stolen).toBe(0)
  await expect(page.getByTestId('onb-set-password')).toContainText('Сменить пароль')
  await expect(clientFor({ email: theirs, password })).rejects.toThrow()
  await stranger.close()

  // Whoever signs up and opens the letter in one browser keeps the password
  await page.context().clearCookies()
  await signUp(page, mine)
  await page.goto((await letterTo(request, mine)).link)
  await expect(page.getByTestId('onb-step-1')).toBeVisible()
  await expect(page.getByTestId('onb-set-password')).toHaveCount(0)
  await expect(() => clientFor({ email: mine, password })).toPass({ timeout: 20_000 }) // held for 15 s
})

test('a form sent before the page is ready keeps the address out of the URL', async ({ page }) => {
  await page.route('**/_next/static/**/*.js', (route) => route.abort()) // the scripts are still on their way
  for (const path of ['/', '/login?next=%2Fme']) {
    await page.goto(path)
    await page.locator('input[type="email"]').first().fill('e2e-early@example.test')
    await Promise.all([
      page.waitForRequest((r) => r.isNavigationRequest() && r.method() === 'POST'),
      page.locator('input[type="email"]').first().press('Enter'),
    ])
    await page.waitForLoadState()
    await expect(page.locator('input[type="email"]').first()).toBeVisible()
    expect(page.url()).toBe(BASE_URL + path)
  }
})

test('a code asked for twice within a minute still opens the field for it', async ({ page }) => {
  const email = newEmail()
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.goto('/login')
    await hydrated(page)
    await page.getByTestId('auth-email').fill(email)
    await page.getByTestId('auth-get-code').click()
    await expect(page.getByTestId('auth-code-field')).toBeVisible()
  }
})

test('/signup opens the role it shows as chosen', async ({ page }) => {
  await page.goto('/')
  await hydrated(page)
  await page.getByRole('radio', { name: 'Учитель' }).check({ force: true })
  await page.goto('/signup')
  await hydrated(page)
  const chosen = page.getByTestId('signup-role').getByRole('radio', { checked: true })
  await expect(chosen).toHaveAttribute('data-testid', 'signup-role-teacher')
  await page.getByTestId('signup-next').click()
  await expect(page).toHaveURL(/role=teacher/)
})

test('a refused step points at the field that is missing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 }) // a phone with the browser’s own bars
  await signIn(page, await createConfirmedUser(), '?role=student')
  await expect(page.getByTestId('onb-step-1')).toBeVisible()
  await page.getByTestId('onb-next').click()
  const first = page.locator('[aria-invalid="true"]').first()
  await expect(first).toBeFocused()
  await expect(first).toBeInViewport()
  await expect(first).toHaveAccessibleDescription(/\S/)
})

test('Back after onboarding does not reopen the form', async ({ page }) => {
  const user = await createConfirmedUser()
  await signIn(page, user, '?role=teacher')
  await nameStep(page)
  while (!/\/teacher$/.test(page.url())) {
    const step = await page.locator('h1').first().textContent()
    await page.getByTestId('onb-next').click()
    await expect(page.locator('h1').first()).not.toHaveText(step!)
    await page.waitForTimeout(600) // a second tap right after a step change is ignored on purpose
  }
  await expect(page.getByTestId('teacher-pending')).toBeVisible()
  await page.goBack()
  await expect(page.getByTestId('onb-first-name')).toHaveCount(0)
})

test('a profile saved in another tab goes on to the optional questions', async ({ page }) => {
  const user = await createConfirmedUser()
  await signIn(page, user, '?role=student')
  await nameStep(page)
  await page.getByTestId('onb-skip').click()
  await page.getByTestId('onb-grade-10').check({ force: true })
  const other = await clientFor(user)
  const { error } = await other.rpc('complete_onboarding', {
    p_role: 'student',
    p_first_name: 'Айгерим',
    p_last_name: 'Тестова',
    p_school_id: '00000000-0000-4000-a000-000000000001',
    p_grade: 10,
    p_accept_terms: true,
    p_privacy_version: '2026-12',
  })
  expect(error).toBeNull()
  waiting.push(user.id)
  await page.getByTestId('onb-next').click()
  await expect(page.getByTestId('onb-step-4')).toBeVisible()
})

test('a declined student confirms the school from the card', async ({ page }) => {
  const student = await createStudent({ verified: false })
  const zavuch = await seeded(ZAVUCH.email)
  const { error } = await zavuch.rpc('verify_student_membership', { p_user_id: student.id, p_verified: false })
  expect(error).toBeNull()
  await signIn(page, student)
  await page.goto('/home')
  await hydrated(page)
  await page.getByTestId('confirm-school-card').getByRole('button').click()
  const sheet = page.getByTestId('confirm-school-sheet').filter({ visible: true })
  // В and О of a Russian or Kazakh keyboard look the same in the field
  await sheet.getByTestId('confirm-school-code').fill(SCHOOL_CODE.replace('B', '\u0412').replace('O', '\u041e'))
  await sheet.getByTestId('confirm-school-submit').click()
  await expect(page.getByTestId('toast')).toContainText('Школа подтверждена')
  await expect(page.getByTestId('confirm-school-card')).toHaveCount(0)
})

test('a new pseudonym leaves the signature as it was', async ({ page }) => {
  const student = await createStudent()
  const own = await clientFor(student)
  const set = await own
    .from('profile_private')
    .update({ author_display_default: 'anonymous' })
    .eq('user_id', student.id)
  expect(set.error).toBeNull()
  await signIn(page, student)
  await page.goto('/me/settings')
  await hydrated(page)
  await page.getByTestId('settings-pseudonym').getByRole('button').click()
  const pseudonym = `Walk-${student.id.slice(0, 8)}`
  await page.getByTestId('onb-pseudonym').fill(pseudonym)
  await page.getByTestId('settings-signature-save').click()
  await expect(page.getByTestId('settings-pseudonym')).toContainText(pseudonym)
  const { data } = await own.from('profile_private').select('pseudonym, author_display_default').single()
  expect(data).toEqual({ pseudonym, author_display_default: 'anonymous' })
})

test('a committee member’s new name is the one others see', async ({ page }) => {
  const user = await createConfirmedUser()
  const joined = await (
    await clientFor(user)
  ).rpc('complete_onboarding', {
    p_role: 'committee',
    p_first_name: 'Динара',
    p_last_name: 'Абенова',
    p_invite_code: await createInvite(`Университет ${surname()}`),
    p_accept_terms: true,
    p_privacy_version: '2026-12',
  })
  expect(joined.error).toBeNull()
  await signIn(page, user)
  await page.goto('/me/settings')
  await hydrated(page)
  await page.getByTestId('settings-name').getByRole('button').click()
  await page.getByTestId('settings-given-name').fill('Мадина')
  await page.getByTestId('settings-name-save').click()
  await expect(page.getByTestId('settings-name')).toContainText('Мадина')
  await page.goto('/me')
  await expect(page.locator('h1')).toContainText('Мадина Абенова')
})

test('a refusal is readable inside the open sheet, and the list works from the keyboard', async ({ page }) => {
  const name = surname()
  const student = await createStudent({ lastName: name })
  await signIn(page, ZAVUCH)
  await page.goto('/teacher/school?view=coordinators')
  await hydrated(page)
  await page.getByTestId('grant-open').click()
  await page.getByTestId('grant-student').click()
  const list = page.getByRole('dialog').last()
  await list.getByRole('searchbox').fill(`Айгерим ${name}`) // the list says «Фамилия Имя»
  await expect(list.getByRole('radio')).toHaveCount(1)
  await list.getByRole('searchbox').fill('Нетакогоимени')
  await expect(list).toContainText('Ничего не нашли')
  await list.getByRole('searchbox').fill('')
  await list.getByRole('radio').first().focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(list.getByRole('radio').nth(2)).toBeChecked() // still open
  await list.getByRole('searchbox').fill(name)
  await pick(list.getByRole('radio'))

  // The student loses the membership while the form is open
  const zavuch = await seeded(ZAVUCH.email)
  const off = await zavuch.rpc('verify_student_membership', { p_user_id: student.id, p_verified: false })
  expect(off.error).toBeNull()
  await page.getByTestId('grant-save').click()
  const message = page.getByTestId('grant-sheet').getByTestId('sheet-message')
  await expect(message).toBeInViewport()
  await expect(message.getByRole('alert').or(message.locator('xpath=self::*[@role="alert"]'))).toHaveCount(1)
})

test('a decision leaves the keyboard in its section', async ({ page }) => {
  const [first, second] = [await createStudent({ verified: false }), await createStudent({ verified: false })]
  await signIn(page, ZAVUCH)
  await page.goto('/teacher/school?view=students')
  await hydrated(page)
  const row = (id: string) => page.locator(`[data-testid="school-student-row"][data-id="${id}"]`)
  await row(first.id).getByTestId('school-student-confirm').focus()
  await page.keyboard.press('Enter')
  await expect(row(first.id)).toHaveCount(0)
  await expect(page.locator('h2:focus')).toHaveCount(1)
  await expect(row(second.id)).toBeVisible()
})

test('a rejected teacher opening another page lands on the explanation', async ({ page }) => {
  await signIn(page, await createTeacher('rejected', 'Нет в списке школы'))
  await page.goto('/teacher/school')
  await expect(page.getByTestId('teacher-rejected')).toBeVisible()
})

test('the admin sees whose code is revoked; public mail domains are refused', async ({ page, browser }) => {
  const institution = `Университет ${surname()}`
  const code = await createInvite(institution)
  const admin = await signInAs(browser, account('admin@qadam.test'), '/admin/invites')
  await admin.setViewportSize({ width: 390, height: 844 })
  await admin
    .getByTestId('admin-invite-row')
    .filter({ hasText: institution })
    .getByTestId('admin-invite-revoke')
    .click()
  const sheet = admin.getByRole('dialog').filter({ has: admin.getByTestId('confirm-sheet-confirm') })
  await expect(sheet).toContainText(institution)
  await expect(sheet).toContainText(code.slice(-4))
  await admin.close()

  await signIn(page, account('admin@qadam.test'))
  await page.goto('/admin/schools')
  await hydrated(page)
  await page.getByTestId('admin-school-open').click()
  await page.getByTestId('school-nameRu').fill('Школа')
  await page.getByTestId('school-emailDomains').fill('bk.ru')
  await page.getByTestId('admin-school-save').click()
  await expect(page.getByTestId('school-emailDomains')).toHaveAttribute('aria-invalid', 'true')
})

test('the role that was tapped before the page was ready is the one that signs up', async ({ page }) => {
  let ready = () => {}
  const scripts = new Promise<void>((resolve) => (ready = resolve))
  await page.route('**/_next/static/**/*.js', async (route) => (await scripts, route.continue()))
  await page.goto('/signup', { waitUntil: 'commit' })
  await pick(page.getByTestId('signup-role-teacher'))
  ready()
  await hydrated(page)
  await page.getByTestId('signup-next').click()
  await expect(page).toHaveURL(/role=teacher$/)
})
