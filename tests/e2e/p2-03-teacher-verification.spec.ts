import { expect, test } from '@playwright/test'
import { signIn } from './fixtures/sign-in'
import { createConfirmedUser, createTeacher, seeded, service } from './fixtures/users'

// P2-S13 · ROLE3: a teacher waits for the school. The zavuch decides through the RPC until the school hub is built.
test('teacher onboarding ends on the waiting page, then the inbox', async ({ page }) => {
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

  const zavuch = await seeded('zavuch@binom.test')
  const { error } = await zavuch.rpc('set_teacher_status', { p_user_id: user.id, p_status: 'verified' })
  expect(error).toBeNull()
  await page.reload()
  await expect(page.getByTestId('teacher-inbox')).toBeVisible()
})

test('a rejected teacher reads the reason and asks again', async ({ page }) => {
  await signIn(page, await createTeacher('rejected', 'Нет в списке учителей'))
  await expect(page.getByTestId('teacher-rejected')).toContainText('Нет в списке учителей')
  await page.getByTestId('teacher-reapply').click()
  await expect(page.getByTestId('teacher-pending')).toBeVisible()
})
