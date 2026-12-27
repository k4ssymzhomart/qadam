import { expect, test } from '@playwright/test'
import { isWide, open, told } from '../fixtures/critical'
import { createPeople, dropSchools, newsOf } from '../fixtures/moderation'
import { addSent, day, decisionsOn, defencesOf, legalName, longDay } from '../fixtures/reviews'
import { enter } from '../fixtures/scan'
import { pick } from '../helpers'

test.afterEach(dropSchools)

// J-09 · US-QA-03, P7-S19 · FLOW3, F3.4, F4.1: the teacher's evening, from the inbox to the second work.
test('the oldest work gets a mark, a comment and its defence, and the next one is one tap away', async ({ page }) => {
  const { author, reader, teacher } = await createPeople()
  const [first, second] = await Promise.all([
    addSent(author, { waits: 2, files: ['Отчёт.pdf'] }),
    addSent(reader, { waits: 1 }),
  ])
  await enter(page, teacher)
  await open(page, '/teacher')
  await expect(page.getByTestId('inbox-primary')).toHaveText('Начать проверку')
  await page.getByTestId('inbox-primary').click()

  const work = page.getByTestId('review-page')
  await expect(work).toHaveAttribute('data-id', first.id)
  await expect(page.getByTestId('review-author')).toContainText(legalName(author))
  const accept = page.getByTestId('review-decision-reviewed')
  if (isWide(page)) await pick(accept)
  else await page.getByTestId('review-accept').click()
  await expect(accept).toBeChecked()
  const panel = page.getByTestId('review-panel')
  await pick(panel.getByTestId('review-mark-4'))
  await panel.getByTestId('review-chip-sources').click()
  const comment = panel.getByTestId('review-comment')
  await expect(comment).toHaveValue('Добавь источники')
  await comment.fill('Добавь источники. Измерения точные.')
  await panel.getByTestId('review-defence-toggle').click()
  await expect(panel.getByTestId('review-defence-date')).toHaveValue(day())
  await page.getByTestId('review-submit').filter({ visible: true }).click()
  await expect(told(page, 'Оценка сохранена')).toBeVisible()
  await expect(panel).toHaveCount(0) // until the sheet has gone, a way out still asks about what is written there
  await expect(page.getByTestId('review-status')).toHaveText('Проверено')
  await expect(page.getByTestId('review-defended')).toHaveText(`Защищено · ${longDay()}`)

  expect(await decisionsOn(first)).toMatchObject([
    { reviewer_id: teacher.id, decision: 'reviewed', grade: 4, comment: 'Добавь источники. Измерения точные.' },
  ])
  // The defence brings the certificate by itself, and the author hears of both
  expect(await defencesOf(first)).toEqual([{ of: author.id, kind: 'project_defense', status: 'issued', day: day() }])
  expect((await newsOf(author)).sort()).toEqual(['certificate.issued', 'work.reviewed'])

  await page.getByTestId('review-next').click()
  await expect(work).toHaveAttribute('data-id', second.id)
  await expect(page.getByTestId('review-status')).toHaveText('На проверке')
})
