import { expect, test } from '@playwright/test'
import { noSheet, open, type } from '../fixtures/critical'
import { createPeople, dropSchools } from '../fixtures/moderation'
import { accept, sendBack, stateOf } from '../fixtures/reviews'
import { enter } from '../fixtures/scan'
import { authors, SAMPLE_PDF, worksOf } from '../fixtures/works'
import { pick } from '../helpers'

test.afterEach(dropSchools)

const TITLE = 'Чем дышит теплица'
const TEXT =
  'Две недели измеряли влажность почвы в школьной теплице и сравнили показания трёх самодельных датчиков между собой.'
const QUESTION = 'Какой вывод следует из измерений?'

// J-06 · US-QA-03, P7-S19 · F3.1, F3.2, F3.4, N4, N5, N6: a research from the PDF on the phone to the showcase, with one round
// back. The teacher answers somewhere else.
test('a research is sent as a PDF, improved once, and shown to everybody without the name', async ({ page }) => {
  const { author, teacher } = await createPeople()
  authors.push(author.id) // the uploaded file goes with the work
  await enter(page, author)
  await open(page, '/projects')
  await page.getByTestId('projects-new').click()

  const next = page.getByTestId('builder-next')
  await pick(page.getByTestId('builder-type-research'))
  await next.click()
  await type(page.getByTestId('builder-title'), TITLE)
  await type(page.getByTestId('builder-description'), TEXT)
  await next.click()
  await page.getByTestId('builder-subject').click()
  await page.locator('dialog[open] input[value="biology"]').check()
  await noSheet(page)
  await next.click()
  await page.getByTestId('builder-file-input').setInputFiles(SAMPLE_PDF)
  await expect(page.locator('[data-testid="file-row"][data-state="done"]')).toContainText('sample.pdf')
  await next.click()
  await expect(page.getByTestId('builder-team-toggle')).not.toBeChecked() // alone
  await next.click()
  await pick(page.getByTestId('builder-signature-pseudonym'))
  await pick(page.getByTestId('builder-visibility-public'))
  await page.getByTestId('builder-reviewer').click()
  await page.locator(`dialog[open] input[value="${teacher.id}"]`).check()
  await noSheet(page)
  await next.click()
  await expect(page.getByTestId('work-summary')).toContainText(TITLE)
  await page.getByTestId('builder-no-surname').check()
  await page.getByTestId('builder-submit').click()
  await page.getByTestId('submit-sheet-confirm').click()

  const party = page.getByRole('dialog', { name: 'Первая работа на проверке!' })
  await party.getByRole('link', { name: 'К моим работам' }).click()
  const [work] = await worksOf(author)
  expect(work).toMatchObject({ title: TITLE, type: 'research', subject: 'biology', status: 'submitted' })
  expect(work!.work_files.map(({ file_name }) => file_name)).toEqual(['sample.pdf'])
  const mine = page.locator(`:is([data-testid="work-card"], [data-testid="my-works-row"])[data-id="${work!.id}"]`)
  await expect(mine.filter({ visible: true })).toContainText('На проверке')

  await sendBack(teacher, work!, QUESTION)
  await open(page, '/notifications')
  await page.getByTestId('notification-item').filter({ hasText: 'Нужна доработка' }).click()
  await expect(page.getByTestId('work-feedback')).toContainText(QUESTION)
  await page.getByTestId('work-revise').click()
  await type(page.getByTestId('builder-description'), `${TEXT} Вывод: поливать достаточно через день.`)
  await page.getByTestId('builder-no-surname').check()
  await page.getByTestId('builder-submit').click()
  await page.getByTestId('submit-sheet-confirm').click()
  await expect(page.getByTestId('work-round')).toHaveText('Раунд 2')

  await accept(teacher, work!, { mark: 5, comment: 'Вывод ясный.' })
  await open(page, `/projects/${work!.id}`)
  await expect(page.getByTestId('work-status')).toHaveText('Проверено')
  await expect(page.getByTestId('work-feedback')).toContainText('Оценка 5')
  expect(await stateOf(work!)).toEqual({ status: 'reviewed', last_grade: 5, defended_at: null, revision_count: 1 })

  // Anybody else, without an account
  await page.context().clearCookies()
  await open(page, `/explore/works/${work!.id}`)
  await expect(page.getByTestId('public-work')).toContainText('поливать достаточно через день')
  await expect(page.getByTestId('public-work-author')).toContainText(author.pseudonym)
  await expect(page.locator('body')).not.toContainText(author.lastName)
  await expect(page.locator('body')).not.toContainText('Оценка')
})
