import { expect, test } from '@playwright/test'
import { signupOf, uniqueWord } from '../fixtures/actions'
import { bookedFor, certificatesOf, createHolder, dropCertificates } from '../fixtures/certificates'
import { beginsIn, open, told, type } from '../fixtures/critical'
import { join } from '../fixtures/moderation'
import { day } from '../fixtures/reviews'
import { enter } from '../fixtures/scan'
import { clientFor, service } from '../fixtures/users'

test.afterEach(dropCertificates)

// J-10 · US-QA-03, P7-S19 · F2.1, F2.3, F2.4, F4.1, F4.3: the curator from an empty form to the certificates. The students sign
// up somewhere else; the day comes and goes between two steps.
test('a teacher publishes an action, marks who came, and the certificates are issued', async ({ page }) => {
  const { student, classmate, teacher, school } = await createHolder()
  const absent = await join(school)
  const title = `Уборка сквера ${uniqueWord()}`
  await enter(page, teacher)
  await open(page, '/teacher')
  await expect(page.getByTestId('inbox-primary')).toHaveText('Создать акцию')
  await page.getByTestId('inbox-primary').click()

  const field = (name: string) => page.getByTestId(`initiative-form-${name}`)
  await type(field('title'), title)
  await type(field('description'), 'Собираем листья и мусор. Возьми перчатки и воду.')
  await page.locator('input[name="initiative-form-category"][value="ecology"]').check()
  await field('date').fill(day(3))
  await field('startTime').fill('11:00')
  await type(field('location'), 'Сквер у школы')
  await field('submit').click()
  await expect(told(page, 'Акция опубликована.')).toBeVisible()
  const mine = page.getByTestId('teacher-initiative').filter({ hasText: title })
  await expect(mine).toBeVisible()
  const { data: action } = await service.from('initiatives').select('id, status').eq('title', title).single()
  expect(action!.status).toBe('published')

  for (const one of [student, classmate, absent]) {
    const { data } = await (await clientFor(one)).rpc('join_initiative', { p_initiative_id: action!.id })
    expect(data).toMatchObject([{ status: 'registered' }])
  }

  await beginsIn(action!, 0)
  await open(page, '/teacher')
  await page.getByRole('link', { name: `Отметить: ${title}` }).click()
  for (const one of [student, classmate]) {
    const { id } = (await signupOf(action!, one))!
    const row = page.locator(`[data-testid="attendance-row"][data-id="${id}"]`)
    await row.getByTestId('attendance-toggle').click()
    await expect(row).toContainText('Отмечено')
  }
  await expect(page.getByTestId('attendance-counts')).toHaveText('Записались 3 · Отмечено 2')

  await beginsIn(action!, -24)
  await open(page, '/teacher')
  await expect(page.getByTestId('inbox-primary')).toHaveText('Подтвердить участников')
  await page.getByTestId('inbox-primary').click()
  await expect(page.getByTestId('attendance-confirm')).toHaveText('Подтвердить список (2)')
  await page.getByTestId('attendance-confirm').click()
  await expect(page.getByTestId('attendance-confirm-sheet')).toContainText('1 не отмечен')
  await page.getByTestId('attendance-confirm-submit').click()
  await expect(page.getByTestId('attendance-confirmed-notice')).toHaveText('Список подтверждён · выдано грамот: 2')
  await page.reload()
  await expect(page.getByTestId('attendance-confirmed-notice')).toHaveText('Грамоты выданы: 2')

  const { data: done } = await service.from('initiatives').select('status, hours_awarded').eq('id', action!.id).single()
  expect(done!.status).toBe('completed')
  const hours = done!.hours_awarded
  for (const one of [student, classmate]) {
    expect(await bookedFor(one)).toEqual([{ hours, kind: 'initiative', note: null }])
    expect(await certificatesOf(one)).toMatchObject([{ kind: 'volunteer_hours', status: 'issued', title, hours }])
  }
  expect((await signupOf(action!, absent))!.status).toBe('no_show')
  expect(await bookedFor(absent)).toEqual([])
  expect(await certificatesOf(absent)).toEqual([])

  // Whoever is shown one of them can check it without an account
  const [certificate] = await certificatesOf(student)
  await page.context().clearCookies()
  await open(page, `/verify/${certificate!.code}`)
  await expect(page.getByTestId('verify-result')).toHaveAttribute('data-status', 'valid')
  await expect(page.getByTestId('verify-result')).toContainText(title)
})
