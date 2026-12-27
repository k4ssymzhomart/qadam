import { expect, test } from '@playwright/test'
import { readXlsx } from '../../unit/export/read-xlsx'
import { certify, createHolder, dropCertificates } from '../fixtures/certificates'
import {
  addReviewed,
  createOfficer,
  kept,
  legalName,
  schoolNameOf,
  setOpen,
  shortName,
  starsOf,
  viewsOf,
} from '../fixtures/committee'
import { noSheet, open, told, type } from '../fixtures/critical'
import { day } from '../fixtures/reviews'
import { enter } from '../fixtures/scan'

test.afterEach(dropCertificates)

const NOTE = 'Пригласить на день открытых дверей'

// J-11 · US-QA-03, P7-S19 · F5.1, F5.2, F5.3, F4.2, N9, D1: the admissions officer from the search to the spreadsheet, and what the
// student reads of it afterwards.
test('an officer finds a student, checks a certificate, keeps the student with a note and takes the list home', async ({
  page,
}) => {
  const { student, teacher, school } = await createHolder()
  await setOpen(student, true)
  const certificate = await certify(student, teacher)
  await addReviewed(student, teacher)
  const officer = await createOfficer()

  await enter(page, officer)
  await open(page, '/committee')
  await type(page.getByTestId('committee-search-input'), student.firstName)
  await expect(page.getByTestId('committee-count')).toContainText(/^1 /)
  await page
    .getByRole('link', { name: shortName(student) })
    .filter({ visible: true })
    .click()
  await expect(page.getByTestId('portfolio-legal-name')).toHaveText(legalName(student))

  await page.getByRole('button', { name: `Проверить грамоту «${certificate.title}»` }).click()
  const check = page.getByTestId('verify-sheet')
  await expect(check.getByTestId('verify-result')).toHaveAttribute('data-status', 'valid')
  await expect(check).toContainText('Сертификат действителен')
  await expect(check).toContainText(certificate.code)
  await check.getByRole('button', { name: 'Закрыть' }).click()
  await noSheet(page)
  await page.getByTestId('portfolio-shortlist').click()
  await expect(told(page, 'Ученик в шортлисте')).toBeVisible()

  await page
    .getByTestId(/^(tab|rail)-shortlist$/)
    .filter({ visible: true })
    .click()
  await page.getByTestId('shortlist-note').click()
  await type(page.getByTestId('shortlist-note-input'), NOTE)
  await page.getByTestId('shortlist-note-save').click()
  await expect(
    page
      .getByTestId('shortlist')
      .getByRole('listitem')
      .filter({ hasText: shortName(student) }),
  ).toContainText(NOTE)
  expect(await starsOf(officer)).toEqual([{ student_id: student.id, note: NOTE }])

  await page.getByTestId('shortlist-export').click()
  await expect(page.getByTestId('export-format-xlsx')).toBeChecked()
  const file = await kept(page, () => page.getByTestId('export-download').click())
  expect(file.name).toBe(`Шортлист-${day()}.xlsx`)
  const [book] = readXlsx(file.bytes)
  expect(book!.rows.slice(1)).toEqual([
    [legalName(student), 9, await schoolNameOf(school), 3, 1, certificate.code, NOTE],
  ])

  // One look at the portfolio and one file: the student reads who it was
  expect(await viewsOf(student, officer)).toBe(2)
  await enter(page, student)
  await open(page, '/me?sheet=profile-views')
  await expect(page.getByTestId('profile-views-row').first()).toContainText(officer.institution)
})
