import { expect, test } from '@playwright/test'
import { signIn, signInAs } from './fixtures/sign-in'
import { account, createConfirmedUser, createTeacher, service } from './fixtures/users'
import { hydrated } from './helpers'

// P2-S13 · ROLE3: a teacher waits for the school; the deputy head confirms, the admin decides about «Завуч».
test('teacher onboarding ends on the waiting page, then the inbox', async ({ page, browser }) => {
  const user = await createConfirmedUser()
  await signIn(page, user, '?role=teacher')
  await page.getByTestId('onb-last-name').fill('Тестова')
  await page.getByTestId('onb-first-name').fill('Сауле')
  await page.getByTestId('onb-patronymic').fill('Ермековна')
  await page.getByTestId('onb-consent').check()
  await page.getByTestId('onb-next').click()
  await expect(page.getByTestId('onb-display-name')).toHaveValue('Сауле Ермековна')
  await page.getByTestId('onb-next').click()
  await page.getByTestId('onb-school-binom').check()
  await page.getByTestId('onb-next').click()
  await page.getByTestId('onb-subject-biology').click()
  await page.getByTestId('onb-next').click()
  await page.getByTestId('onb-staff-school_admin').check()
  await page.getByTestId('onb-next').click()

  await expect(page).toHaveURL(/\/teacher$/)
  await expect(page.getByTestId('teacher-pending')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('qadam:onb:v1'))).toBeNull()
  const { data } = await service.from('profiles').select('role, teacher_status').eq('id', user.id).single()
  expect(data).toEqual({ role: 'teacher', teacher_status: 'pending' }) // the deputy request grants nothing by itself

  const zavuch = await signInAs(browser, account('zavuch@binom.test'), '/teacher/school?view=teachers')
  const waiting = zavuch.getByTestId('school-teachers-pending').locator(`[data-id="${user.id}"]`)
  await expect(waiting).toContainText('Просит права завуча')
  await waiting.getByTestId('admin-teacher-approve').click()
  await expect(zavuch.getByTestId('school-teachers-verified').locator(`[data-id="${user.id}"]`)).toBeVisible()
  await zavuch.close()
  await page.reload()
  await expect(page.getByTestId('teacher-first-run')).toBeVisible()

  const admin = await signInAs(browser, account('admin@qadam.test'), '/admin')
  const request = admin.getByTestId('admin-deputies').locator(`[data-id="${user.id}"]`)
  await request.getByTestId('admin-deputy-decline').click()
  await expect(request).toHaveCount(0)
  await admin.close()
  const { data: after } = await service.from('profiles').select('role, teacher_status').eq('id', user.id).single()
  expect(after).toEqual({ role: 'teacher', teacher_status: 'verified' })
})

test('the deputy head refuses with a reason, and takes access back', async ({ page, browser }) => {
  const user = await createTeacher()
  const zavuch = await signInAs(browser, account('zavuch@binom.test'), '/teacher/school?view=teachers')
  const row = (group: string) => zavuch.getByTestId(`school-teachers-${group}`).locator(`[data-id="${user.id}"]`)
  await row('pending').getByTestId('school-teacher-rejected').click()
  await zavuch.getByTestId('reason-save').click()
  await expect(zavuch.getByTestId('reason-text')).toHaveAttribute('aria-invalid', 'true') // a reason is required
  await zavuch.getByTestId('reason-text').fill('Нет в списке учителей')
  await zavuch.getByTestId('reason-save').click()
  await expect(row('rejected')).toBeVisible()

  await signIn(page, user)
  await expect(page.getByTestId('teacher-rejected')).toContainText('Нет в списке учителей')
  await page.getByTestId('teacher-reapply').click()
  await expect(page.getByTestId('teacher-pending')).toBeVisible()

  await zavuch.reload()
  await hydrated(zavuch)
  await row('pending').getByTestId('admin-teacher-approve').click()
  await row('verified').getByTestId('school-teacher-revoked').click()
  await zavuch.getByTestId('reason-text').fill('Больше не работает в школе')
  await zavuch.getByTestId('reason-save').click()
  await expect(row('revoked').getByTestId('school-teacher-restore')).toBeVisible()
  await zavuch.close()
})
