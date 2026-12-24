import { expect, test } from '@playwright/test'
import { signIn } from './fixtures/sign-in'
import { createConfirmedUser, createStudent, SCHOOL_CODE, service } from './fixtures/users'
import { hydrated } from './helpers'

// P2-S12, P2-S16 · ROLE2, N5, N9: six short questions, then the school code.
test('a student answers the questions, lands on /home and confirms the school', async ({ page }) => {
  const user = await createConfirmedUser()
  await signIn(page, user, '?role=student')
  await expect(page).toHaveURL(/\/onboarding\?role=student$/)

  await expect(page.getByTestId('onb-step-1')).toBeVisible()
  await page.getByTestId('onb-next').click()
  await expect(page.getByTestId('onb-first-name')).toHaveAttribute('aria-invalid', 'true')
  await page.getByTestId('onb-first-name').fill('Айгерим')
  await page.getByTestId('onb-last-name').fill('Тестова')
  await page.getByTestId('onb-consent').check()
  await page.getByTestId('onb-next').click()

  await expect(page.getByTestId('onb-step-2')).toBeVisible()
  await expect(page.getByTestId('onb-school-binom')).toBeChecked() // the only school
  await page.reload()
  await hydrated(page)
  await expect(page.getByTestId('onb-step-2')).toBeVisible() // the draft survives a reload
  await page.getByTestId('onb-skip').click()

  await expect(page.getByTestId('onb-step-3')).toBeVisible()
  await page.getByTestId('onb-grade-10').check({ force: true })
  await page.getByTestId('onb-next').click()

  await expect(page.getByTestId('onb-step-4')).toBeVisible()
  await page.getByTestId('onb-interest-ecology').click()
  await page.getByTestId('onb-next').click()
  await expect(page.getByTestId('onb-step-5')).toBeVisible()
  await expect(page.getByTestId('onb-pseudonym')).toHaveValue(/^qadam-/)
  await page.getByTestId('onb-next').click()
  await expect(page.getByTestId('onb-step-6')).toBeVisible()
  await expect(page.getByTestId('onb-visibility-school')).toBeChecked()
  await page.getByTestId('onb-next').click()
  await expect(page.getByTestId('onb-done')).toContainText('Айгерим')
  await page.getByTestId('onb-open-feed').click()

  await expect(page).toHaveURL(/\/home$/)
  await expect(page.getByTestId('finish-profile-card')).toHaveCount(0)
  const { data: saved } = await service.from('profiles').select('role, grade, interests').eq('id', user.id).single()
  expect(saved).toEqual({ role: 'student', grade: 10, interests: ['ecology'] })

  await hydrated(page)
  await page.getByTestId('home-cta').click()
  await page.getByTestId('confirm-school-code').fill('WRONG1')
  await page.getByTestId('confirm-school-submit').click()
  await expect(page.getByTestId('confirm-school-sheet')).toContainText('Код не подходит')
  await page.getByTestId('confirm-school-code').fill(SCHOOL_CODE.toLowerCase())
  await page.getByTestId('confirm-school-submit').click()
  await expect(page.getByTestId('toast')).toContainText('Школа подтверждена')
  await expect(page.getByTestId('home-title')).toHaveText('Начни с одной акции')
})

test('leaving after step 3 keeps the optional steps on a card', async ({ page }) => {
  const user = await createConfirmedUser()
  await signIn(page, user, '?role=student')
  await page.getByTestId('onb-first-name').fill('Мирас')
  await page.getByTestId('onb-last-name').fill('Тестов')
  await page.getByTestId('onb-consent').check()
  await page.getByTestId('onb-next').click()
  await page.getByTestId('onb-school-code').fill(SCHOOL_CODE)
  await page.getByTestId('onb-next').click()
  await page.getByTestId('onb-grade-7').check({ force: true })
  await page.getByTestId('onb-next').click()
  await expect(page.getByTestId('onb-step-4')).toBeVisible()

  await page.goto('/home')
  await hydrated(page)
  await expect(page.getByTestId('home-title')).toHaveText('Начни с одной акции') // the code confirmed the school
  await page.getByTestId('finish-profile').click()
  await expect(page.getByTestId('onb-step-4')).toBeVisible()
  await page.getByTestId('onb-skip').click()
  await expect(page.getByTestId('onb-junior-note')).toBeVisible()
  await page.getByTestId('onb-next').click()
  await expect(page.getByTestId('onb-done')).toBeVisible() // grade 7 has no visibility step
})

test('committee visibility without a guardian’s consent stays off and tells the student', async ({ page }) => {
  const user = await createStudent({ grade: 10 })
  await signIn(page, user)
  await expect(page).toHaveURL(/\/home$/)
  await page.evaluate(() =>
    localStorage.setItem('qadam:onb:v1', JSON.stringify({ v: 1, phase: 'after', remaining: [6] })),
  )
  await page.goto('/onboarding')
  await page.getByTestId('onb-visibility-committees').check()
  await page.getByTestId('onb-next').click()
  await expect(page.getByTestId('onb-visibility-note')).toBeVisible()
  await expect(page.getByTestId('onb-visibility-school')).toBeChecked()
  const { data } = await service.from('profiles').select('committee_visible').eq('id', user.id).single()
  expect(data?.committee_visible).toBe(false)
})
