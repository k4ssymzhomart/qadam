import { expect, test } from '@playwright/test'
import { confirmList, createAction } from '../fixtures/actions'
import { bookedFor, certificatesOf, codesIn, createHolder, dropCertificates } from '../fixtures/certificates'
import { beginsIn, open, told } from '../fixtures/critical'
import { signIn } from '../fixtures/sign-in'
import { clientFor } from '../fixtures/users'
import { hydrated } from '../helpers'

test.afterEach(dropCertificates)

// J-05 · US-QA-03, P7-S19 · F2.2, F2.3, F4.1, F6.3: a student finds an action, joins, is there and has something to show for it.
// The curator sits somewhere else; the code is read from the screen of the student, as the scanner reads it.
test('one tap on «Записаться» leads to hours and a certificate', async ({ page }) => {
  const { student, teacher, school } = await createHolder()
  // In half an hour: one can still sign up, and from an hour before the start the curator can mark
  const action = await createAction({ school_id: school, teacher, startsIn: 0.5 })
  await signIn(page, student)
  await expect(page.getByTestId('home-title')).toHaveText('Начни с одной акции')
  await hydrated(page)
  await page.getByTestId('home-cta').click()

  const card = page.locator(`[data-testid="initiative-card"][data-id="${action.id}"]`)
  await card.getByTestId('volunteer-join-button').click()
  const party = page.getByTestId('celebration-screen')
  await expect(party).toContainText('Первая акция — ты в деле!')
  await party.getByRole('button', { name: 'Понятно' }).click()
  await expect(told(page, 'Ты в списке. Напомним за день.')).toBeVisible()
  await expect(card.getByTestId('volunteer-status-pill')).toHaveText('В списке')

  await open(page, '/home')
  await expect(page.getByTestId('home-title')).toHaveText(`Скоро: ${action.title}`)
  await page.getByTestId('home-cta').click()
  const qr = page.getByTestId('participant-qr')
  await expect(qr.locator('svg')).toBeVisible()
  const [code] = await codesIn(await qr.screenshot())
  const curator = await clientFor(teacher)
  const marked = await curator.rpc('mark_attendance', { p_initiative_id: action.id, p_participant_token: code })
  expect(marked.data).toMatchObject([{ result: 'marked', user_id: student.id, status: 'attended' }])
  await open(page, `/volunteer/${action.id}`)
  await expect(page.getByTestId('volunteer-join-panel')).toContainText('Ждёт подтверждения')

  await beginsIn(action, -5) // it is over
  await confirmList(action)
  await open(page, '/notifications')
  await page
    .getByTestId('notification-item')
    .filter({ hasText: `+3 ч за «${action.title}»` })
    .click()
  const first = page.getByTestId('first-certificate')
  await expect(first).toContainText('Твоя первая грамота!')
  await first.getByRole('button', { name: 'Открыть' }).click()
  await expect(first).toHaveCount(0)
  const [certificate] = await certificatesOf(student)
  expect(certificate).toMatchObject({ kind: 'volunteer_hours', status: 'issued', title: action.title, hours: 3 })
  await expect(page.getByTestId('certificate-card')).toContainText(certificate!.code)
  expect(await bookedFor(student)).toEqual([{ hours: 3, kind: 'initiative', note: null }])

  await open(page, '/home')
  await expect(page.getByTestId('home-hours-card')).toContainText('3')
})
