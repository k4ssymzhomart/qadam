import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { signIn, signInAs } from './fixtures/sign-in'
import { account, createStudent, dropWaiting, newEmail, service } from './fixtures/users'
import { hydrated } from './helpers'

// P2-S21, P2-S22 · ROLE3, N9: the admin adds a school, gives it a code and confirms an address by hand.
test('a new school, its code, and a student who joins with it', async ({ page, browser }) => {
  const slug = `t-${randomUUID().slice(0, 12)}`
  await signIn(page, account('admin@qadam.test'))
  await page.goto('/admin/schools')
  await hydrated(page)
  await page.getByTestId('admin-school-open').click()
  await page.getByTestId('school-nameRu').fill(`Школа ${slug}`)
  await page.getByTestId('school-slug').fill(slug)
  await page.getByTestId('school-emailDomains').fill('gmail.com')
  await page.getByTestId('admin-school-save').click()
  await expect(page.getByTestId('school-emailDomains')).toHaveAttribute('aria-invalid', 'true')
  await page.getByTestId('school-emailDomains').fill('')
  await page.getByTestId('school-isActive').uncheck() // other specs count on one active school during onboarding
  await page.getByTestId('admin-school-save').click()
  await page.getByTestId('admin-school-row').filter({ hasText: slug }).getByRole('link').click()
  await expect(page.getByTestId('admin-school')).toBeVisible()
  const school = new URL(page.url()).searchParams.get('school')!

  const student = await createStudent({ verified: false })
  try {
    const moved = await service.from('profiles').update({ school_id: school }).eq('id', student.id)
    expect(moved.error).toBeNull()

    const newCode = async () => {
      await page.getByTestId('school-new-code').click()
      await page.getByTestId('confirm-sheet-confirm').click()
      await expect(page.getByTestId('confirm-sheet-confirm')).toBeHidden()
      return (await page.getByTestId('school-code-value').textContent())!
    }
    const first = await newCode()
    const second = await newCode()
    expect(second).not.toBe(first)
    await page.reload()
    await expect(page.getByTestId('school-new-code')).toBeVisible()
    await expect(page.getByTestId('school-code-value')).toHaveCount(0) // shown once

    const theirs = await signInAs(browser, student, '/home')
    await theirs.getByTestId('home-cta').click()
    await theirs.getByTestId('confirm-school-code').fill(first)
    await theirs.getByTestId('confirm-school-submit').click()
    await expect(theirs.getByTestId('confirm-school-sheet')).toContainText('Код не подходит') // the old one ended
    await theirs.getByTestId('confirm-school-code').fill(second)
    await theirs.getByTestId('confirm-school-submit').click()
    await expect(theirs.getByTestId('toast')).toContainText('Школа подтверждена')
    await theirs.close()
  } finally {
    await dropWaiting() // the school goes only after its student
    await service.from('schools').delete().eq('id', school)
  }
})

test('confirming an address lets that person sign in', async ({ page, browser }) => {
  const email = newEmail()
  const password = `Pw-${randomUUID()}`
  const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: false })
  expect(error).toBeNull()
  await signIn(page, account('admin@qadam.test'))
  await page.goto('/admin')
  await hydrated(page)
  const row = page.getByTestId('admin-unconfirmed').locator(`[data-id="${data.user!.id}"]`)
  await expect(row).toContainText(email)
  await row.getByTestId('admin-confirm-email').click()
  await expect(row).toHaveCount(0)
  const theirs = await browser.newPage()
  await signIn(theirs, { email, password })
  await expect(theirs).toHaveURL(/\/onboarding/)
  await theirs.close()
})
