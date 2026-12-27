import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { createParticipant } from './fixtures/attendance'
import { signIn, signInAs } from './fixtures/sign-in'
import { clientFor, createStudent, createTeacher, dropWaiting, seeded, service } from './fixtures/users'
import { authors, createWork, dropWorks, SAMPLE_PDF, SAMPLE_PNG, savedAs, storedWork, worksOf } from './fixtures/works'
import { hydrated, overflows, pick, smallTargets, squeezed } from './helpers'

// P4-S1…S8, S15, S20 · F1.1, F1.3, F3.1, F3.2, N4, N5: a work from the first step to the teacher and back (§9.1), and what
// happens on the way: files, a bad connection, two people in one draft, who may see it. Everybody here is new, and all
// their works go after each test, because the whole school shares the lists.
test.afterEach(dropWorks)
test.afterEach(dropWaiting)

/** 120 characters */
const DESCRIPTION =
  'Две недели измеряли шум в столовой и у спортзала. Громче всего на второй перемене. Предлагаем повесить звукопоглотители.'
const VIDEO = { url: 'https://youtu.be/dQw4w9WgXcQ', label: 'youtu.be', kind: 'video' }
const uniqueTitle = (words: string) => `${words} ${randomUUID().slice(0, 8)}`

const checkScreen = async (page: Page) => {
  expect(await overflows(page)).toEqual([])
  expect(await smallTargets(page)).toEqual([])
  expect(await squeezed(page)).toEqual([])
}
const open = async (page: Page, path: string) => {
  await page.goto(path)
  await hydrated(page)
}
/** Taps first: before its part of the page has hydrated, `fill` alone can be lost. */
const type = async (field: Locator, text: string) => {
  await field.click()
  await field.fill(text)
}
const toast = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })
const noSheet = (page: Page) => expect(page.locator('dialog[open]')).toHaveCount(0)
/** An option of a `SelectField`, whose list is a sheet */
const choose = async (page: Page, field: string, value: string) => {
  await page.getByTestId(field).click()
  await page.locator(`dialog[open] input[value="${value}"]`).check()
  await noSheet(page)
}
/** What is in the page twice, for phones and for wider screens, or in a menu that is closed */
const seen = (page: Page, testId: string) => page.getByTestId(testId).filter({ visible: true })
const card = (page: Page, id: string) => page.locator(`[data-testid="work-card"][data-id="${id}"]`)
/** A work of one's own on «Мои»: a card, from 1200 px a row of the table (P5 §6.2.15a) */
const mine = (page: Page, id: string) =>
  card(page, id)
    .or(page.locator(`[data-testid="my-works-row"][data-id="${id}"]`))
    .filter({ visible: true })
/** Everything the server sends for this address, the data for React included, and not only what is drawn */
const source = async (page: Page, path: string) => {
  const response = await page.request.get(path)
  const html = await response.text()
  return { status: response.status(), has: (words: readonly string[]) => words.filter((word) => html.includes(word)) }
}

// The builder and the editor ------------------------------------------------------------------------------------------

const title = (page: Page) => page.getByTestId('builder-title')
const description = (page: Page) => page.getByTestId('builder-description')
const mistakes = (page: Page) => page.getByTestId('error-summary')
/** What the page says about saving */
const saving = (page: Page, state: 'saved' | 'failed' | 'refused') =>
  expect(page.getByTestId('save-line')).toHaveAttribute('data-state', state)
/** Types and leaves the field, which saves it */
const write = async (field: Locator, text: string) => {
  await type(field, text)
  await field.blur()
}
const row = (page: Page, name: string) => page.getByTestId('file-row').filter({ hasText: name })
const uploads = (page: Page, state: string) => page.locator(`[data-testid="file-row"][data-state="${state}"]`)
/** What really lies in the bucket for this work */
const objectsOf = async (id: string) => {
  const { data, error } = await service.storage.from('work-files').list(id)
  if (error) throw error
  return data.map(({ name }) => `${id}/${name}`)
}

const atStep = (page: Page, step: string) => expect(page).toHaveURL(new RegExp(`[#&]step=${step}(&|$)`))
const next = async (page: Page, step: string) => {
  await page.getByTestId('builder-next').click()
  await atStep(page, step)
}
const builderOf = (id: string, step: string) => `/projects/new?draft=${id}#draft=${id}&step=${step}`
/** A student who writes in the builder: what comes out of it goes after the test, too. */
const newAuthor = async () => {
  const author = await createStudent()
  authors.push(author.id)
  return author
}
/** From step 1 to a title and a description on step 2, not saved yet */
const beginWork = async (page: Page, name: string) => {
  await open(page, '/projects/new')
  await pick(page.getByTestId('builder-type-research'))
  await next(page, 'text')
  await type(title(page), name)
  await type(description(page), DESCRIPTION)
}

// §9.1 · P4-S1…S5
test('a research goes step by step to a teacher and is taken back', async ({ page }) => {
  test.slow() // all steps of the builder, and every screen is looked at
  const [author, teacher] = await Promise.all([newAuthor(), createTeacher('verified')])
  await createWork({ author, status: 'submitted' }) // the first work ever sent has a celebration, see below
  const name = uniqueTitle('Почему гремит столовая')
  await signIn(page, author)
  await open(page, '/projects')
  await checkScreen(page)
  await page.getByTestId('projects-new').click()

  await pick(page.getByTestId('builder-type-research'))
  await checkScreen(page)
  await next(page, 'text')
  await type(title(page), name)
  await type(description(page), DESCRIPTION)
  await checkScreen(page)
  await next(page, 'subject')
  await choose(page, 'builder-subject', 'physics')
  await type(page.getByTestId('builder-tag-input'), 'Звук')
  await page.getByTestId('builder-tag-add').click()
  await checkScreen(page)
  await next(page, 'files')
  await page.getByTestId('builder-file-input').setInputFiles([SAMPLE_PDF, SAMPLE_PNG])
  await expect(uploads(page, 'done')).toHaveCount(2)
  await type(page.getByTestId('builder-link-input'), VIDEO.url)
  await page.getByTestId('builder-link-add').click()
  await expect(page.getByTestId('link-row')).toContainText('youtu.be')
  await checkScreen(page)
  await next(page, 'team')
  await expect(page.getByTestId('builder-team-toggle')).not.toBeChecked()
  await checkScreen(page)
  await next(page, 'privacy')
  await pick(page.getByTestId('builder-signature-pseudonym'))
  await pick(page.getByTestId('builder-visibility-school'))
  await choose(page, 'builder-reviewer', teacher.id)
  await checkScreen(page)
  await next(page, 'check')
  await expect(page.getByTestId('work-summary')).toContainText(name)

  await page.getByTestId('builder-submit').click()
  await expect(mistakes(page)).toContainText('Отметь, что в файлах нет твоей фамилии.')
  await noSheet(page)
  await checkScreen(page)
  await page.getByTestId('builder-no-surname').check()
  await expect(mistakes(page)).toHaveCount(0)
  await page.getByTestId('builder-submit').click()
  await expect(page.getByTestId('submit-sheet')).toContainText('Проверит: Айгерим')
  await checkScreen(page)
  await page.getByTestId('submit-sheet-confirm').click()
  await expect(page.getByTestId('work-sent').getByRole('heading', { name: 'Работа на проверке.' })).toBeVisible()
  await noSheet(page)
  await checkScreen(page)

  const [sent] = await worksOf(author)
  expect(sent).toMatchObject({
    type: 'research',
    title: name,
    body: DESCRIPTION,
    subject: 'physics',
    tags: ['звук'],
    links: [VIDEO],
    status: 'submitted',
    visibility: 'school',
    author_display: 'pseudonym',
    reviewer_id: teacher.id,
    revision_count: 0,
  })
  const { id, work_files: files } = sent!
  // In the order in which they were picked; the photo has left the phone as a JPEG
  expect(files.map(({ file_name, mime_type }) => [file_name, mime_type])).toEqual([
    ['sample.pdf', 'application/pdf'],
    ['sample.jpg', 'image/jpeg'],
  ])
  const { data: told } = await service.from('notifications').select('user_id, kind').eq('payload->>work_id', id)
  expect(told).toEqual([{ user_id: teacher.id, kind: 'work.submitted' }])

  await page.getByTestId('work-sent-mine').click()
  await expect(mine(page, id)).toContainText('На проверке')
  await checkScreen(page)
  await mine(page, id).getByRole('link', { name }).click()
  await expect(page.getByTestId('work-status')).toHaveText('На проверке')
  await expect(page.getByTestId('work-file-row')).toHaveCount(2)
  await checkScreen(page)
  await page.getByTestId('work-withdraw').click()
  await expect(page.getByTestId('work-withdraw-sheet')).toContainText('Отозвать работу с проверки?')
  await page.getByTestId('confirm-sheet-confirm').click()
  await expect(page.getByTestId('work-status')).toHaveText('Черновик')
  await expect(toast(page, 'Работа снова в черновиках')).toBeVisible()
  expect(await storedWork(id)).toMatchObject({ status: 'draft', revision_count: 0 })
})

// §9.1 · P4-S6
test('a returned work is corrected and sent again: round 2', async ({ page }) => {
  const { id, author, teacher } = await createWork({
    status: 'needs_revision',
    files: ['Отчёт.pdf'],
    comment: 'Нет раздела о целях проекта.',
  })
  await signIn(page, author)
  await open(page, `/projects/${id}`)
  await expect(page.getByTestId('work-status')).toHaveText('Нужна доработка')
  await expect(page.getByTestId('work-feedback')).toContainText(/Айгерим.*Нет раздела о целях проекта\./)
  await expect(page.getByTestId('work-round')).toHaveCount(0)
  await checkScreen(page)

  await page.getByTestId('work-revise').click()
  await expect(page.getByTestId('work-editor')).toBeVisible()
  await expect(page.getByTestId('work-feedback')).toContainText('Нет раздела о целях проекта.')
  await checkScreen(page)
  const corrected = `${DESCRIPTION} Цель: сделать столовую тише.`
  await type(description(page), corrected)
  await page.getByTestId('builder-no-surname').check()
  await expect(page.getByTestId('builder-submit')).toHaveText('Отправить повторно')
  await page.getByTestId('builder-submit').click()
  await expect(page.getByTestId('submit-sheet-confirm')).toHaveText('Отправить повторно')
  await page.getByTestId('submit-sheet-confirm').click()

  await expect(page).toHaveURL(new RegExp(`/projects/${id}$`))
  await expect(page.getByTestId('work-status')).toHaveText('На проверке')
  await expect(page.getByTestId('work-round')).toHaveText('Раунд 2')
  await expect(page.getByTestId('work-timeline').getByRole('listitem')).toContainText([
    'Отправлено на проверку',
    'Нужна доработка',
    'Черновик создан',
  ])
  expect(await storedWork(id)).toMatchObject({
    status: 'submitted',
    revision_count: 1,
    body: corrected,
    reviewer_id: teacher.id,
  })
})

// What is said while a sheet is open stands in that sheet and goes with it: it has to close first
test('the page of a work that was sent again says that it was sent', async ({ page }) => {
  const { id, author } = await createWork({ status: 'needs_revision', links: [VIDEO] })
  await signIn(page, author)
  await open(page, `/projects/${id}/edit`)
  await page.getByTestId('builder-submit').click()
  await page.getByTestId('submit-sheet-confirm').click()
  await expect(page).toHaveURL(new RegExp(`/projects/${id}$`))
  await expect(toast(page, 'Работа на проверке.')).toBeVisible()
})

// P4-S3, S5
test('a draft is finished and sent from its own page', async ({ page }) => {
  const author = await createStudent()
  await createWork({ author, status: 'submitted' })
  const { id } = await createWork({ author })
  await signIn(page, author)
  await open(page, `/projects/${id}`)
  await checkScreen(page)
  await page.getByTestId('work-submit').click()
  await expect(page.getByTestId('work-unfinished')).toContainText('Добавь хотя бы один файл или ссылку.')
  await checkScreen(page)
  await page.getByTestId('work-unfinished-edit').click()
  await page.getByTestId('builder-file-input').setInputFiles(SAMPLE_PDF)
  await expect(uploads(page, 'done')).toHaveCount(1)
  await page.getByTestId('builder-save').click()
  await expect(page).toHaveURL(new RegExp(`/projects/${id}$`))
  // The page stands there as it was left until it has been read again
  await expect(page.getByTestId('work-file-row')).toContainText('sample.pdf')

  await page.getByTestId('work-submit').click()
  const sheet = page.getByTestId('submit-sheet')
  await page.getByTestId('submit-sheet-confirm').click()
  await expect(sheet).toContainText('Отметь, что в файлах нет твоей фамилии.')
  await checkScreen(page)
  await sheet.getByTestId('builder-no-surname').check()
  await page.getByTestId('submit-sheet-confirm').click()
  await expect(toast(page, 'Работа на проверке.')).toBeVisible()
  await expect(page.getByTestId('work-status')).toHaveText('На проверке')
  await noSheet(page)
  expect(await storedWork(id)).toMatchObject({ status: 'submitted' })
})

// P4-S3, S5 · US-WORK-05: until a work is sent only the device knows whom the student has picked
test('the teacher who was picked stays picked until the draft is sent', async ({ page }) => {
  const [author, teacher] = await Promise.all([newAuthor(), createTeacher('verified')])
  await createWork({ author, status: 'submitted' })
  const { id } = await createWork({ author, links: [VIDEO] })
  await service.from('works').update({ reviewer_id: null }).eq('id', id) // it has never been sent
  await signIn(page, author)
  await open(page, builderOf(id, 'privacy'))
  await choose(page, 'builder-reviewer', teacher.id)
  await next(page, 'check')
  await page.reload()
  await hydrated(page)
  await expect(page.getByTestId('work-summary')).toContainText('Айгерим')
  await page.getByTestId('builder-save-draft').click()
  await expect(page).toHaveURL(/\/projects\?/)

  await open(page, `/projects/${id}`)
  await page.getByTestId('work-submit').click()
  const sheet = page.getByTestId('submit-sheet')
  const field = sheet.getByTestId('builder-reviewer')
  await expect(sheet).toContainText('Проверит: Айгерим')
  await expect(field).toContainText('Айгерим')
  await checkScreen(page)
  // Its list opens over this sheet, and only the list closes again
  await field.click()
  await page.getByRole('radio', { name: 'Любой учитель школы' }).check()
  await expect(page.locator('dialog[open]')).toHaveCount(1)
  await expect(field).toBeFocused()
  await expect(sheet).toContainText('Проверит: любой учитель школы')
  await field.click()
  await page.locator(`dialog[open] input[value="${teacher.id}"]`).check()
  await expect(sheet).toContainText('Проверит: Айгерим')
  await expect(page.locator('dialog[open]')).toHaveCount(1)
  await page.getByTestId('submit-sheet-confirm').click()
  await expect(page.getByTestId('work-status')).toHaveText('На проверке')
  expect(await storedWork(id)).toMatchObject({ status: 'submitted', reviewer_id: teacher.id })
  const { data: told } = await service.from('notifications').select('user_id, kind').eq('payload->>work_id', id)
  expect(told).toEqual([{ user_id: teacher.id, kind: 'work.submitted' }])
})

// P4-S1, S5
test('what is missing is named and leads to its field; the first work ever is celebrated', async ({ page }) => {
  test.slow()
  const { id, author } = await createWork({ description: 'Коротко.', subject: null })
  await signIn(page, author)
  await open(page, builderOf(id, 'check'))
  await page.getByTestId('builder-submit').click()
  await expect(mistakes(page)).toBeFocused()
  await expect(mistakes(page).getByRole('link')).toHaveText([
    'Опиши работу подробнее: нужно хотя бы 100 символов.',
    'Выбери предмет.',
    'Добавь хотя бы один файл или ссылку.',
  ])
  await noSheet(page)
  await checkScreen(page)

  await mistakes(page).getByRole('link', { name: 'Опиши работу подробнее' }).click()
  await atStep(page, 'text')
  await expect(description(page)).toBeFocused()
  await description(page).fill(DESCRIPTION)
  await next(page, 'check')
  await page.getByTestId('builder-submit').click()
  await expect(mistakes(page).getByRole('link')).toHaveCount(2)
  await mistakes(page).getByRole('link', { name: 'Выбери предмет.' }).click()
  await atStep(page, 'subject')
  await choose(page, 'builder-subject', 'chemistry')
  await next(page, 'check')
  await page.getByTestId('builder-submit').click()
  await mistakes(page).getByRole('link', { name: 'Добавь хотя бы один файл или ссылку.' }).click()
  await atStep(page, 'files')
  await expect(page.getByRole('button', { name: 'Выбрать файлы' })).toBeFocused()
  await type(page.getByTestId('builder-link-input'), 'https://github.com/qadam/noise')
  await next(page, 'check') // a link that is only typed counts as well

  await page.getByTestId('builder-submit').click()
  await page.getByTestId('submit-sheet-confirm').click()
  const party = page.getByRole('dialog', { name: 'Первая работа на проверке!' })
  await expect(party).toBeVisible()
  await checkScreen(page)
  await party.getByRole('link', { name: 'К моим работам' }).click()
  await expect(mine(page, id)).toContainText('На проверке')
  expect(await storedWork(id)).toMatchObject({
    status: 'submitted',
    body: DESCRIPTION,
    subject: 'chemistry',
    links: [{ url: 'https://github.com/qadam/noise', label: 'github.com', kind: 'repo' }],
  })
})

// P4-S1
test('the ✕ asks before text is lost', async ({ page }) => {
  const author = await newAuthor()
  const name = uniqueTitle('Робот для сортировки')
  await signIn(page, author)
  await beginWork(page, name)
  const close = page.getByRole('button', { name: 'Закрыть' })
  const question = page.getByTestId('builder-leave')
  await close.click()
  await expect(question).toContainText('Сохранить черновик?')
  await checkScreen(page)
  await question.getByTestId('confirm-sheet-cancel').click()
  await expect(page).toHaveURL(/\/projects$/)
  expect(await worksOf(author)).toEqual([])

  await beginWork(page, name)
  await close.click()
  await question.getByTestId('confirm-sheet-confirm').click()
  await expect(toast(page, 'Черновик сохранён')).toBeVisible()
  const drafts = await worksOf(author)
  expect(drafts).toMatchObject([{ type: 'research', title: name, body: DESCRIPTION, status: 'draft' }])
  await expect(mine(page, drafts[0]!.id)).toContainText('Черновик')
})

// P4-S1
test('a draft is saved by itself soon after the last letter', async ({ page }) => {
  const { id, author } = await createWork()
  await signIn(page, author)
  await open(page, `/projects/${id}/edit`)
  await type(description(page), DESCRIPTION)
  await expect(page.getByTestId('save-line')).toHaveAttribute('data-state', 'saved', { timeout: 10_000 }) // after 5 s
  await expect(description(page)).toBeFocused()
  expect((await storedWork(id))!.body).toBe(DESCRIPTION)
})

// P4-S1
test('without a confirmed school there is no builder', async ({ page }) => {
  await signIn(page, await createStudent({ verified: false }))
  await open(page, '/projects/new')
  await expect(page.getByTestId('work-needs-school')).toBeVisible()
  await expect(page.getByTestId('work-builder')).toHaveCount(0)
  await checkScreen(page)
})

// Files and links -----------------------------------------------------------------------------------------------------

// P4-S2 · N4
test('what cannot be taken is refused with the reason: a video, a file over 20 MB, a link', async ({ page }) => {
  const { id, author } = await createWork({ links: [VIDEO] })
  const pdf = readFileSync(SAMPLE_PDF)
  const tooBig = Buffer.concat([pdf, Buffer.alloc(20 * 1024 * 1024 + 1 - pdf.length)])
  await signIn(page, author)
  await open(page, `/projects/${id}/edit`)
  await page.getByTestId('builder-file-input').setInputFiles([
    { name: 'Ролик.mov', mimeType: 'video/quicktime', buffer: pdf },
    { name: 'Всё сразу.pdf', mimeType: 'application/pdf', buffer: tooBig },
    { name: 'Отчёт.pdf', mimeType: 'application/pdf', buffer: pdf },
  ])
  await expect(page.getByTestId('file-refused')).toHaveText([
    'Ролик.movЭтот файл не подойдёт: формат MOV не поддерживается. Добавь видео ссылкой.',
    'Всё сразу.pdfЭтот файл не подойдёт: больше 20 МБ. Сожми его или добавь ссылкой.',
  ])
  await expect(uploads(page, 'done')).toHaveCount(1)
  await expect(page.getByTestId('file-row')).toHaveCount(1)

  const link = page.getByTestId('builder-link-input')
  const add = page.getByTestId('builder-link-add')
  for (const [address, reason] of [
    ['http://example.com/video', 'Ссылка должна начинаться с https://'],
    ['javascript:alert(1)', 'Ссылка должна начинаться с https://'],
    [VIDEO.url, 'Такая ссылка уже есть.'],
  ] as const) {
    await type(link, address)
    await add.click()
    await expect(link).toHaveAccessibleDescription(reason)
    await expect(link).toBeFocused()
  }
  await checkScreen(page)
  await page.getByTestId('builder-save').click()
  await expect(page).toHaveURL(new RegExp(`/projects/${id}/edit$`)) // it would be lost without a word
  await link.fill('')
  await page.getByTestId('builder-save').click()
  await expect(page).toHaveURL(new RegExp(`/projects/${id}$`))
  const { links, work_files: files } = (await storedWork(id))!
  expect(links).toEqual([VIDEO])
  expect(files.map(({ file_name }) => file_name)).toEqual(['Отчёт.pdf'])
})

// P4-S2 · N9
test('a photo leaves the phone without what the camera has written into it', async ({ page }) => {
  const { id, author } = await createWork()
  await signIn(page, author)
  await open(page, `/projects/${id}/edit`)
  // Small and already a JPEG: the encoder would like to keep the original of such a one
  const plain = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 48
    return canvas.toDataURL('image/jpeg').split(',')[1]!
  })
  const photo = withExif(Buffer.from(plain, 'base64'), 'Qadam Phone 1')
  await page
    .getByTestId('builder-file-input')
    .setInputFiles({ name: 'Опыт.jpg', mimeType: 'image/jpeg', buffer: photo })
  await expect(uploads(page, 'done')).toHaveCount(1)
  const [file] = (await storedWork(id))!.work_files
  const { data } = await service.storage.from('work-files').download(file!.storage_path)
  const stored = Buffer.from(await data!.arrayBuffer())
  expect(stored.subarray(0, 3).toString('hex')).toBe('ffd8ff')
  for (const trace of ['Exif', 'Qadam Phone 1']) {
    expect(photo.includes(trace), trace).toBe(true)
    expect(stored.includes(trace), trace).toBe(false)
  }
})
/** The JPEG with the block in which cameras write their name, the time and the place */
function withExif(jpeg: Buffer, camera: string): Buffer {
  const text = Buffer.from(`${camera}\0`, 'latin1')
  const tiff = Buffer.alloc(26)
  tiff.write('II*\0', 'latin1')
  tiff.writeUInt32LE(8, 4) // where the only directory begins
  tiff.writeUInt16LE(1, 8) // with one entry:
  tiff.writeUInt16LE(0x0110, 10) // the model of the camera,
  tiff.writeUInt16LE(2, 12) // which is text
  tiff.writeUInt32LE(text.length, 14)
  tiff.writeUInt32LE(26, 18) // right behind the directory
  const block = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff, text])
  const head = Buffer.from([0xff, 0xe1, 0, 0])
  head.writeUInt16BE(block.length + 2, 2)
  return Buffer.concat([jpeg.subarray(0, 2), head, block, jpeg.subarray(2)])
}

// P4-S2, S15
test('a photo becomes the cover, and the text is still saved without a question', async ({ page }) => {
  const { id, author } = await createWork()
  await signIn(page, author)
  await open(page, `/projects/${id}/edit`)
  await page.getByTestId('builder-file-input').setInputFiles(SAMPLE_PNG)
  const photo = row(page, 'sample.jpg')
  await expect(photo).toHaveAttribute('data-state', 'done')
  await photo.getByTestId('file-menu').click()
  await checkScreen(page)
  await seen(page, 'file-cover').click()
  await expect(toast(page, 'Обложка обновлена')).toBeVisible()
  await expect(photo.getByTestId('file-tag')).toHaveText('Обложка')
  const { cover_path, updated_at } = (await storedWork(id))!
  expect(cover_path).toMatch(new RegExp(`^${id}/[0-9a-f-]+\\.jpg$`))

  // The cover has moved the version of the draft on, but nobody else has written in it
  await write(description(page), DESCRIPTION)
  await saving(page, 'saved')
  await expect.poll(() => storedWork(id)).toMatchObject({ body: DESCRIPTION, cover_path })
  expect((await storedWork(id))!.updated_at > updated_at).toBe(true)
  await expect(page.getByTestId('other-description')).toHaveCount(0)
  await saving(page, 'saved')
})

// P4-S2
test('a file is renamed, moved and deleted at once, and its menu has the focus after every sheet', async ({ page }) => {
  const { id, author } = await createWork({ files: ['Отчёт.pdf', 'Схема.png'] })
  const stored = async () => (await storedWork(id))!.work_files.map(({ file_name }) => file_name)
  await signIn(page, author)
  await open(page, `/projects/${id}/edit`)
  const menu = (name: string) => row(page, name).getByTestId('file-menu')
  for (const [action, name] of [
    ['file-rename', 'Переименовать файл'],
    ['file-delete', 'Удалить файл?'],
  ] as const) {
    await menu('Отчёт.pdf').click()
    await seen(page, action).click()
    const sheet = page.getByRole('dialog', { name })
    await expect(sheet).toBeVisible()
    await checkScreen(page)
    await sheet.getByRole('button', { name: 'Отмена' }).click()
    await noSheet(page)
    await expect(menu('Отчёт.pdf')).toBeFocused()
  }

  await menu('Отчёт.pdf').click()
  await seen(page, 'file-rename').click()
  await type(page.getByTestId('file-rename-input'), 'Итог')
  await page.getByTestId('file-rename-save').click()
  await noSheet(page)
  await expect(menu('Итог.pdf')).toBeFocused()
  expect(await stored()).toEqual(['Итог.pdf', 'Схема.png'])

  await menu('Итог.pdf').click()
  await seen(page, 'file-down').click()
  await expect(page.getByTestId('file-row')).toContainText(['Схема.png', 'Итог.pdf'])
  await expect.poll(stored).toEqual(['Схема.png', 'Итог.pdf'])

  await menu('Итог.pdf').click()
  await seen(page, 'file-delete').click()
  await seen(page, 'confirm-sheet-confirm').click()
  await expect(page.getByTestId('file-row')).toHaveCount(1)
  await noSheet(page)
  await expect(menu('Схема.png')).toBeFocused()
  expect(await stored()).toEqual(['Схема.png'])
})

// P4-S1
test('a draft is deleted from its page, after a question', async ({ page }) => {
  const { id, author } = await createWork({ files: ['Отчёт.pdf'] })
  await signIn(page, author)
  await open(page, `/projects/${id}`)
  const menu = seen(page, 'work-menu')
  await menu.click()
  await seen(page, 'work-menu-delete').click()
  await expect(page.getByTestId('work-delete-sheet')).toContainText('Удалить черновик?')
  await checkScreen(page)
  await page.getByTestId('confirm-sheet-cancel').click()
  await noSheet(page)
  await expect(menu).toBeFocused()

  await menu.click()
  await seen(page, 'work-menu-delete').click()
  await page.getByTestId('confirm-sheet-confirm').click()
  await expect(toast(page, 'Черновик удалён.')).toBeVisible()
  await expect(page.getByTestId('projects-page')).toBeVisible()
  await expect(card(page, id)).toHaveCount(0)
  expect(await storedWork(id)).toBeNull()
  expect(await objectsOf(id)).toEqual([])
})

// A bad connection ----------------------------------------------------------------------------------------------------

test.describe('with a bad connection', () => {
  test.use({ serviceWorkers: 'block' }) // in WebKit `page.route` sees nothing of a page that a worker controls

  const UPLOADS = '**/storage/v1/object/work-files/**'
  /** Only the sending of files; what is asked before it across origins goes on. */
  const isUpload = (route: Parameters<Parameters<Page['route']>[1]>[0]) => route.request().method() === 'POST'
  const isAction = (route: Parameters<Parameters<Page['route']>[1]>[0]) =>
    isUpload(route) && route.request().headers()['next-action'] !== undefined

  // P4-S2
  test('an upload that fails says so, holds the work back and is repeated', async ({ page }) => {
    const { id, author } = await createWork()
    await signIn(page, author)
    await open(page, `/projects/${id}/edit`)
    await page.route(UPLOADS, (route) => (isUpload(route) ? route.abort('connectionreset') : route.fallback()))
    await page.getByTestId('builder-file-input').setInputFiles(SAMPLE_PDF)
    const file = row(page, 'sample.pdf')
    await expect(file).toHaveAttribute('data-state', 'error')
    await expect(file).toContainText('Не загрузилось')
    await page.getByTestId('builder-submit').click()
    await expect(mistakes(page)).toContainText('Не все файлы загрузились. Повтори загрузку или убери их из списка.')
    await noSheet(page)
    await checkScreen(page)
    expect((await storedWork(id))!.work_files).toEqual([])

    await page.unroute(UPLOADS)
    await file.getByRole('button', { name: 'Повторить: sample.pdf' }).click()
    await expect(file).toHaveAttribute('data-state', 'done')
    expect((await storedWork(id))!.work_files).toMatchObject([{ file_name: 'sample.pdf', size_bytes: 590 }])
    await page.getByTestId('builder-no-surname').check()
    await page.getByTestId('builder-submit').click()
    await expect(page.getByTestId('submit-sheet-confirm')).toBeVisible()
  })

  // P4-S2: whoever turns the pages meanwhile does not lose the file
  test('an upload goes on behind other steps, an open sheet and a turned phone; another one is cancelled', async ({
    page,
  }) => {
    const { id, author } = await createWork()
    let arrive = () => {}
    const arrived = new Promise<void>((resolve) => (arrive = resolve))
    await signIn(page, author)
    await open(page, builderOf(id, 'files'))
    await page.route(UPLOADS, async (route) => {
      if (isUpload(route)) await arrived
      await route.fallback()
    })
    await page.getByTestId('builder-file-input').setInputFiles([SAMPLE_PDF, SAMPLE_PNG])
    await expect(uploads(page, 'uploading')).toHaveCount(2)
    await page.getByRole('button', { name: 'Отменить загрузку: sample.jpg' }).click()
    await expect(page.getByTestId('file-row')).toHaveCount(1)
    await next(page, 'team')
    await page.getByTestId('builder-back').click()
    await atStep(page, 'files')
    await next(page, 'team')
    await next(page, 'privacy')
    const { width, height } = page.viewportSize()!
    await page.getByTestId('builder-reviewer').click()
    await page.setViewportSize({ width: height, height: width })
    await page.locator('dialog[open]').getByRole('button', { name: 'Закрыть' }).first().click()
    await noSheet(page)
    await next(page, 'check')
    await page.getByTestId('builder-submit').click()
    await expect(toast(page, 'Подожди: файлы ещё загружаются.')).toBeVisible()
    await noSheet(page)
    expect((await storedWork(id))!.work_files).toEqual([])

    arrive()
    await page.getByRole('button', { name: 'Изменить: Файлы и ссылки' }).click()
    await atStep(page, 'files')
    await expect(uploads(page, 'done')).toHaveCount(1)
    const [file, ...others] = (await storedWork(id))!.work_files
    expect(file).toMatchObject({ file_name: 'sample.pdf' })
    expect(others).toEqual([])
    expect(await objectsOf(id)).toEqual([file!.storage_path])
  })

  // The page of the work stands there as it was left until it has been read again (`useRefreshBehind`). Whoever presses the
  // button before that is told what was missing earlier, but only until the page knows better.
  test('nobody is asked for a file that is on the page already', async ({ page }) => {
    const { id, author } = await createWork()
    let arrive = () => {}
    const arrived = new Promise<void>((resolve) => (arrive = resolve))
    await signIn(page, author)
    await open(page, `/projects/${id}`)
    await page.getByTestId('work-edit').click()
    await page.getByTestId('builder-file-input').setInputFiles(SAMPLE_PDF)
    await expect(uploads(page, 'done')).toHaveCount(1)
    await page.route(new RegExp(`/projects/${id}\\?`), async (route) => {
      await arrived
      await route.fallback()
    })
    await page.getByTestId('builder-save').click()
    await page.getByTestId('work-submit').click()
    arrive()
    await expect(page.getByTestId('work-file-row')).toContainText('sample.pdf')
    await expect(page.getByTestId('work-unfinished')).toHaveCount(0)
  })

  // P4-S1
  test('the answer to the first save is lost: the text stays and there is one draft', async ({ page }) => {
    const author = await newAuthor()
    const name = uniqueTitle('Карта тихих мест')
    await signIn(page, author)
    await beginWork(page, name)
    let lost = false
    await page.route('**/*', async (route) => {
      if (lost || !isAction(route)) return route.fallback()
      lost = true
      await route.fetch() // the server does its work
      await route.abort('connectionreset')
    })
    await page.getByTestId('builder-next').click()
    await saving(page, 'failed')
    expect(lost).toBe(true)
    await expect(page.getByTestId('save-line')).toHaveText('Черновик не сохранился. Проверь интернет.')
    await atStep(page, 'text')
    await expect(description(page)).toHaveValue(DESCRIPTION)
    await checkScreen(page)

    await next(page, 'subject')
    await saving(page, 'saved')
    expect(await worksOf(author)).toMatchObject([{ title: name, body: DESCRIPTION, status: 'draft' }])
  })

  // P4-S1, S15
  test('an old text that the phone has kept is not written over the draft that has gone on', async ({ page }) => {
    const author = await newAuthor()
    const name = uniqueTitle('Карта тихих мест')
    await signIn(page, author)
    await beginWork(page, name)
    let arrives = true
    await page.route('**/*', async (route) => {
      if (!isAction(route)) return route.fallback()
      if (arrives) await route.fetch() // the server makes the draft, and nobody hears of it
      arrives = false
      await route.abort('connectionreset')
    })
    await page.getByTestId('builder-next').click()
    await saving(page, 'failed')
    const [made] = await worksOf(author)

    // From «Мои» the student goes on with it
    await open(page, `/projects/${made!.id}/edit`)
    await page.unrouteAll()
    const longer = `${DESCRIPTION} Измеряли телефоном.`
    await write(description(page), longer)
    await saving(page, 'saved')

    await open(page, '/projects/new')
    await next(page, 'text')
    await expect(description(page)).toHaveValue(DESCRIPTION)
    await next(page, 'subject')
    await saving(page, 'saved')
    expect((await storedWork(made!.id))!.body).toBe(longer)
    expect((await worksOf(author)).map(({ body }) => body).sort()).toEqual([DESCRIPTION, longer].sort())
  })

  // P4-S1
  test('text that is not saved yet is there after a reload', async ({ page }) => {
    const author = await newAuthor()
    const name = uniqueTitle('Второй звонок')
    await signIn(page, author)
    await beginWork(page, name)
    await page.goBack()
    await expect(page.getByTestId('builder-type-research')).toBeChecked()
    await page.goForward()
    await atStep(page, 'text')
    await page.reload()
    await hydrated(page)
    await expect(title(page)).toHaveValue(name)
    await expect(description(page)).toHaveValue(DESCRIPTION)
    expect(await worksOf(author)).toEqual([]) // a draft begins with «Далее»
    await next(page, 'subject')
    expect(await worksOf(author)).toMatchObject([{ type: 'research', title: name, body: DESCRIPTION }])

    // The same in the draft, while nothing arrives at the server
    await page.getByTestId('builder-back').click()
    await atStep(page, 'text')
    await page.route('**/*', (route) => (isAction(route) ? route.abort('connectionreset') : route.fallback()))
    const longer = `${DESCRIPTION} Измеряли телефоном.`
    await write(description(page), longer)
    await saving(page, 'failed')
    await page.reload()
    await hydrated(page)
    await expect(description(page)).toHaveValue(longer)
    expect(await worksOf(author)).toMatchObject([{ title: name, body: DESCRIPTION }])
    await page.unrouteAll()
    await next(page, 'subject')
    await saving(page, 'saved')
    expect(await worksOf(author)).toMatchObject([{ title: name, body: longer }])
  })

  // P4-S1
  test('without a connection the page says so and saves as soon as it is back', async ({ page, context }) => {
    const { id, author } = await createWork()
    await signIn(page, author)
    await open(page, `/projects/${id}/edit`)
    await context.setOffline(true)
    await write(description(page), DESCRIPTION)
    await saving(page, 'failed')
    await expect(page.getByTestId('save-line')).toHaveText('Черновик не сохранился. Проверь интернет.')
    expect((await storedWork(id))!.body).not.toBe(DESCRIPTION)
    await context.setOffline(false)
    await saving(page, 'saved')
    expect((await storedWork(id))!.body).toBe(DESCRIPTION)
  })
})

// P4-S1 · N9: signing out clears what the device keeps, but not what stands on an open page
test('signed out in another tab, the page keeps the text and saves it after signing in again', async ({
  page,
  context,
}) => {
  const { id, author } = await createWork()
  await signIn(page, author)
  await open(page, `/projects/${id}/edit`)
  const other = await context.newPage()
  await open(other, '/me/settings')
  await other.getByTestId('settings-sign-out').click()
  await expect(other).toHaveURL(/:\d+\/$/)

  await write(description(page), DESCRIPTION)
  await saving(page, 'refused')
  await expect(page.getByTestId('save-line')).toHaveText(
    'Ты больше не в аккаунте, и черновик не сохраняется. Скопируй текст и войди снова.',
  )
  await expect(page).toHaveURL(new RegExp(`/projects/${id}/edit$`))
  await expect(description(page)).toHaveValue(DESCRIPTION)
  await checkScreen(page)
  expect((await storedWork(id))!.body).not.toBe(DESCRIPTION)

  await signIn(other, author)
  await page.getByTestId('builder-save').click()
  await expect(page).toHaveURL(new RegExp(`/projects/${id}$`))
  await expect(toast(page, 'Черновик сохранён')).toBeVisible()
  expect((await storedWork(id))!.body).toBe(DESCRIPTION)
})

/** The session of `whose` page comes into this browser as from the link in a letter: past every screen of the sign-in. */
const comes = async (page: Page, whose: Page) => {
  await page.context().clearCookies()
  await page.context().addCookies(await whose.context().cookies())
}
/** What this browser keeps for later, whoever it belongs to */
const onDevice = (page: Page) => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))

// N9 · US-AUTH-12, US-PRIV-07: a session may also end by itself, and then nobody has cleared the phone for the next student
test('nothing that was typed on a shared phone is left there for the next person', async ({ page, browser }) => {
  const [author, sibling] = await Promise.all([newAuthor(), newAuthor()])
  const name = uniqueTitle('Моя тихая школа')
  const mine = await signInAs(browser, author, '/')
  const theirs = await signInAs(browser, sibling, '/')
  await comes(page, mine)
  await beginWork(page, name)
  await expect.poll(() => onDevice(page)).toContain(name)

  await comes(page, theirs)
  await open(page, '/home') // any page clears it
  const left = await onDevice(page)
  expect([left.includes(name), left.includes(author.id)]).toEqual([false, false])
  await open(page, '/projects/new')
  await expect(page.getByTestId('builder-type-research')).not.toBeChecked()

  await comes(page, mine)
  await open(page, '/projects/new')
  await expect(page.getByTestId('builder-type-research')).not.toBeChecked()
})

test('whoever comes back to their own phone with a new session finds what they typed', async ({ page, browser }) => {
  const author = await newAuthor()
  const name = uniqueTitle('Моя тихая школа')
  await comes(page, await signInAs(browser, author, '/'))
  await beginWork(page, name)
  await expect.poll(() => onDevice(page)).toContain(name)

  await comes(page, await signInAs(browser, author, '/'))
  await open(page, '/projects/new')
  await expect(page.getByTestId('builder-type-research')).toBeChecked()
  await next(page, 'text')
  await expect(title(page)).toHaveValue(name)
  await expect(description(page)).toHaveValue(DESCRIPTION)
})

test('a form that is still open when somebody else signs in saves nothing for them', async ({
  page,
  browser,
  context,
}) => {
  const [author, sibling] = await Promise.all([newAuthor(), newAuthor()])
  const name = uniqueTitle('Моя тихая школа')
  await comes(page, await signInAs(browser, author, '/'))
  await beginWork(page, name)

  await comes(page, await signInAs(browser, sibling, '/'))
  const second = await context.newPage() // the same browser: one session, one storage
  await open(second, '/home')

  await page.bringToFront()
  await page.getByTestId('builder-next').click()
  await saving(page, 'refused')
  await expect(page.getByTestId('save-line')).toContainText('Ты больше не в аккаунте')
  await expect(title(page)).toHaveValue(name) // still there to be copied
  expect(await worksOf(sibling)).toEqual([])
  expect(await worksOf(author)).toEqual([])
})

// Two people in one draft, each in a browser of their own · P4-S15 ----------------------------------------------------

/** The draft of a team in the editor of its author and of a teammate */
async function editTogether(browser: Browser, links = [VIDEO]) {
  const [author, teammate] = await Promise.all([createStudent(), createStudent()])
  const { id } = await createWork({ author, teammates: [teammate], links })
  const edit = `/projects/${id}/edit`
  const [first, second] = await Promise.all([signInAs(browser, author, edit), signInAs(browser, teammate, edit)])
  return { id, first, second }
}

test('two write in one draft: different fields are put together without a question', async ({ browser }) => {
  const { id, first, second } = await editTogether(browser)
  const name = uniqueTitle('Тихая столовая')
  await type(title(first), name)
  await type(description(second), DESCRIPTION)
  await title(first).blur()
  await saving(first, 'saved')
  await description(second).blur()
  await saving(second, 'saved')
  await expect(title(second)).toHaveValue(name)
  await expect(description(second)).toHaveValue(DESCRIPTION)
  for (const page of [first, second]) {
    await expect(page.getByTestId('other-title')).toHaveCount(0)
    await expect(page.getByTestId('other-description')).toHaveCount(0)
  }
  expect(await storedWork(id)).toMatchObject({ title: name, body: DESCRIPTION })
})

test('two change the same description: the second one decides which text stays', async ({ browser }) => {
  const { id, first, second } = await editTogether(browser)
  const [ofFirst, ofSecond, last] = ['Измеряла утром.', 'Измеряли вечером.', 'Измеряли весь день.'].map(
    (end) => `${DESCRIPTION} ${end}`,
  ) as [string, string, string]
  await type(description(second), ofSecond)
  await write(description(first), ofFirst)
  await saving(first, 'saved')
  await description(second).blur()
  const question = second.getByTestId('other-description')
  await expect(question.getByTestId('other-text')).toHaveText(ofFirst)
  await expect(description(second)).toHaveValue(ofSecond)
  await checkScreen(second)
  await second.getByTestId('builder-submit').click()
  await expect(mistakes(second)).toContainText('Выбери, какое описание оставить.')
  await noSheet(second)
  expect(await storedWork(id)).toMatchObject({ body: ofFirst, status: 'draft' })

  await question.getByTestId('other-text-mine').click()
  await expect(question).toHaveCount(0)
  await expect(description(second)).toBeFocused()
  await expect(description(second)).toHaveValue(ofSecond)
  await saving(second, 'saved')
  expect(await storedWork(id)).toMatchObject({ body: ofSecond })
  await second.getByTestId('builder-submit').click()
  await expect(second.getByTestId('submit-sheet-confirm')).toBeVisible()

  // Now the first one is late, and gives way
  await write(description(first), last)
  await expect(first.getByTestId('other-text')).toHaveText(ofSecond)
  await first.getByTestId('other-text-theirs').click()
  await expect(first.getByTestId('other-description')).toHaveCount(0)
  await expect(description(first)).toBeFocused()
  await expect(description(first)).toHaveValue(ofSecond)
  await saving(first, 'saved')
  expect(await storedWork(id)).toMatchObject({ body: ofSecond })
})

test('nobody sends what a teammate has just changed without having seen it', async ({ browser }) => {
  const { id, first, second } = await editTogether(browser)
  const name = uniqueTitle('Тихая столовая')
  await write(title(second), name)
  await saving(second, 'saved')

  await first.getByTestId('builder-submit').click()
  await first.getByTestId('submit-sheet-confirm').click()
  await expect(toast(first, 'Черновик только что изменили. Проверь его и отправь ещё раз.')).toBeVisible()
  await noSheet(first)
  await expect(title(first)).toHaveValue(name)
  expect(await storedWork(id)).toMatchObject({ title: name, status: 'draft' })

  await first.getByTestId('builder-submit').click()
  await first.getByTestId('submit-sheet-confirm').click()
  await expect(first.getByTestId('work-sent')).toBeVisible()
  const { body, ...sent } = (await storedWork(id))!
  expect(sent).toMatchObject({ title: name, status: 'submitted' })

  // What the teammate writes now comes too late for this round, and the page says so
  await write(description(second), DESCRIPTION)
  await expect(second.getByTestId('work-locked')).toContainText(
    'Работа на проверке. Чтобы изменить её, отзови с проверки.',
  )
  await checkScreen(second)
  expect(await storedWork(id)).toMatchObject({ body, status: 'submitted' })
})

test('the only file is one that a teammate has just added: the author can send the work', async ({ browser }) => {
  const { id, first, second } = await editTogether(browser, [])
  await second.getByTestId('builder-file-input').setInputFiles(SAMPLE_PDF)
  await expect(uploads(second, 'done')).toHaveCount(1)

  // This page does not list it, but the server knows it, and asks what stands in it
  await expect(first.getByTestId('file-row')).toHaveCount(0)
  await first.getByTestId('builder-submit').click()
  await first.getByTestId('submit-sheet-confirm').click()
  await expect(mistakes(first)).toHaveText(/Отметь, что в файлах нет твоей фамилии\.$/)
  await noSheet(first)
  await first.getByTestId('builder-no-surname').check()
  await first.getByTestId('builder-submit').click()
  await first.getByTestId('submit-sheet-confirm').click()
  await expect(first.getByTestId('work-sent')).toBeVisible()
  expect(await storedWork(id)).toMatchObject({ status: 'submitted', work_files: [{ file_name: 'sample.pdf' }] })
})

test('a teammate changes who sees the work, but not how its author signs it', async ({ page }) => {
  const teammate = await createStudent()
  const { id } = await createWork({ teammates: [teammate], status: 'submitted' })
  await signIn(page, teammate)
  await open(page, `/projects/${id}`)
  await page.getByTestId('work-privacy').getByRole('button').click()
  const sheet = page.getByTestId('privacy-sheet')
  await pick(sheet.getByTestId('builder-visibility-private'))
  await expect(sheet.getByRole('radio')).toHaveCount(3)
  await checkScreen(page)
  await page.getByTestId('privacy-save').click()
  await expect(page.getByTestId('work-privacy')).toContainText('Только я')
  await noSheet(page)
  expect(await storedWork(id)).toMatchObject({ visibility: 'private', author_display: 'pseudonym' })

  const client = await clientFor(teammate)
  const { error } = await client.rpc('set_work_visibility', { p_work_id: id, p_author_display: 'name' })
  expect(error?.message).toBe('only_author_changes_signature')
})

// Who sees a work -----------------------------------------------------------------------------------------------------

// P4-S3, S4, S8 · N5, N6
test('the author of a reviewed work decides who sees it, and its page names nobody', async ({ page, browser }) => {
  test.slow() // three people
  const [author, schoolmate] = await Promise.all([createParticipant({ grade: 10 }), createStudent()])
  const file = `Итог ${author.lastName}.pdf`
  const { id, title: name } = await createWork({
    author,
    status: 'reviewed',
    files: [file],
    reviewed_at: new Date().toISOString(), // the list begins with the newest
  })
  const reader = await signInAs(browser, schoolmate, '/projects')
  const guest = await browser.newPage()
  await card(reader, id).getByRole('link', { name }).click()
  await expect(reader.getByTestId('work-author')).toContainText('qadam-')
  await expect(reader.getByTestId('work-file-row')).toContainText('Файл 1 · PDF')
  await checkScreen(reader)
  await reader.getByTestId('work-file-row').getByRole('button').click()
  expect(await savedAs(reader)).toBe('qadam-file-1.pdf')
  const [firstName] = author.legalName.split(' ')
  const secrets = [firstName!, author.lastName, author.id, author.email, 'Оценка 5']
  for (const path of ['/projects', `/projects/${id}`]) {
    const { status, has } = await source(reader, path)
    expect(status, path).toBe(200)
    expect(has([name, ...secrets]), path).toEqual([name])
  }
  expect((await source(guest, `/explore/works/${id}`)).status).toBe(404)

  await signIn(page, author)
  await open(page, `/projects/${id}`)
  await expect(page.getByTestId('work-page')).toContainText('Оценка 5')
  await expect(page.getByTestId('work-share')).toBeVisible()
  await checkScreen(page)
  await page.getByTestId('work-file-row').getByRole('button').click()
  expect(await savedAs(page)).toBe(file)
  await page.getByTestId('file-preview').getByRole('button', { name: 'Закрыть' }).click()
  await noSheet(page)
  const show = async (visibility: 'private' | 'public', label: string) => {
    await page.getByTestId('work-privacy').getByRole('button').click()
    await pick(page.getByTestId('privacy-sheet').getByTestId(`builder-visibility-${visibility}`))
    await page.getByTestId('privacy-save').click()
    await expect(toast(page, 'Сохранено').first()).toBeVisible()
    await expect(page.getByTestId('work-privacy')).toContainText(label)
    await noSheet(page)
    expect(await storedWork(id)).toMatchObject({ visibility, status: 'reviewed' })
  }
  await page.getByTestId('work-privacy').getByRole('button').click()
  await expect(page.getByTestId('builder-visibility-school')).toBeChecked()
  await checkScreen(page)
  await page.getByTestId('privacy-sheet').getByRole('button', { name: 'Отмена' }).click()
  await noSheet(page)
  await show('private', 'Только я')
  expect((await source(reader, `/projects/${id}`)).status).toBe(404)
  await open(reader, '/projects')
  await expect(card(reader, id)).toHaveCount(0)

  await show('public', 'Открытая витрина')
  expect((await source(reader, `/projects/${id}`)).status).toBe(200)
  const { status, has } = await source(guest, `/explore/works/${id}`)
  expect(status).toBe(200)
  expect(has([name, 'Файл 1 · PDF', ...secrets])).toEqual([name, 'Файл 1 · PDF'])

  // Nothing else can be changed any more
  await open(page, `/projects/${id}/edit`)
  await expect(page.getByTestId('work-locked')).toContainText(
    'Чтобы изменить проверенную работу, попроси учителя вернуть её на доработку.',
  )
  await expect(title(page)).toHaveCount(0)
  await checkScreen(page)
})

// P4-S3, S4 · N5: outsiders never read the name of grades 5–8 (docs/01 §7.5), so it must not stand in the files either
test('under the name of a younger student nothing goes to everybody before the files are checked', async ({
  page,
  browser,
}) => {
  const [author, teammate] = await Promise.all([createStudent({ grade: 7 }), createStudent()])
  const own = { author, author_display: 'name', files: ['Отчёт.pdf'] } as const
  const draft = await createWork({ ...own, files: [...own.files], visibility: 'public' })
  await signIn(page, author)
  await open(page, `/projects/${draft.id}`)
  await page.getByTestId('work-submit').click()
  await page.getByTestId('submit-sheet-confirm').click()
  const sheet = page.getByTestId('submit-sheet')
  await expect(sheet).toContainText('Отметь, что в файлах нет твоей фамилии.')
  expect(await storedWork(draft.id)).toMatchObject({ status: 'draft' })
  await sheet.getByTestId('builder-no-surname').check()
  await page.getByTestId('submit-sheet-confirm').click()
  await expect(page.getByTestId('work-status')).toHaveText('На проверке')

  // Accepted for the school, and then a teammate opens it to everybody
  const { id } = await createWork({ ...own, files: [...own.files], teammates: [teammate], status: 'reviewed' })
  const mate = await signInAs(browser, teammate, `/projects/${id}`)
  await mate.getByTestId('work-privacy').getByRole('button').click()
  const privacy = mate.getByTestId('privacy-sheet')
  await pick(privacy.getByTestId('builder-visibility-public'))
  await mate.getByTestId('privacy-save').click()
  await expect(privacy).toContainText('Отметь, что в файлах нет фамилии автора.')
  expect(await storedWork(id)).toMatchObject({ visibility: 'school' })
  await checkScreen(mate)
  await privacy.getByTestId('builder-no-surname').check()
  await mate.getByTestId('privacy-save').click()
  await expect(mate.getByTestId('work-privacy')).toContainText('Открытая витрина')
  expect(await storedWork(id)).toMatchObject({ visibility: 'public', author_display: 'name' })
})

// P4-S4, S7
test('a work that the school has hidden is gone for schoolmates, and its author reads why', async ({
  page,
  browser,
}) => {
  const {
    id,
    title: name,
    author,
  } = await createWork({
    status: 'reviewed',
    reviewed_at: new Date().toISOString(),
  })
  const reader = await signInAs(browser, await createStudent(), '/projects')
  await expect(card(reader, id)).toBeVisible()
  // Hiding is for the school_admin alone (P5 §5.2)
  const { error } = await (
    await seeded('zavuch@binom.test')
  ).rpc('moderate_work', { p_work_id: id, p_hidden: true, p_reason: 'на фото видны чужие лица' })
  expect(error).toBeNull()

  await open(reader, '/projects')
  await expect(card(reader, id)).toHaveCount(0)
  await open(reader, `/projects/${id}`)
  await expect(reader.getByRole('heading', { name: 'Работа недоступна' })).toBeVisible()
  await checkScreen(reader)
  const { status, has } = await source(reader, `/projects/${id}`)
  expect(status).toBe(404)
  expect(has([name])).toEqual([])

  await signIn(page, author)
  await open(page, `/projects/${id}`)
  await expect(page.getByTestId('work-hidden')).toContainText('Работу скрыли')
  await expect(page.getByTestId('work-hidden')).toContainText('Причина: на фото видны чужие лица.')
  await expect(page.getByTestId('work-share')).toHaveCount(0)
  await checkScreen(page)
})

// P4-S20 · F1.3
test('a schoolmate reports a work, its author has no such button', async ({ page, browser }) => {
  const { id, author } = await createWork({ status: 'reviewed' })
  const reader = await createStudent()
  await signIn(page, reader)
  await open(page, `/projects/${id}`)
  const menu = seen(page, 'work-menu')
  await menu.click()
  await seen(page, 'report-open').click()
  const sheet = page.getByTestId('report-sheet')
  await expect(sheet.getByTestId('report-danger')).toContainText('скажи взрослому в школе')
  await sheet.getByTestId('report-submit').click()
  await expect(sheet).toContainText('Выбери причину.')
  await checkScreen(page)
  await pick(sheet.getByTestId('report-reason-plagiarism'))
  await type(sheet.getByTestId('report-details'), 'Это работа из интернета.')
  await sheet.getByTestId('report-submit').click()
  await expect(toast(page, 'Жалоба отправлена. Спасибо.')).toBeVisible()
  await noSheet(page)
  await expect(menu).toBeFocused()
  const { data: reports } = await service
    .from('reports')
    .select('reporter_id, target_type, reason, details, status')
    .eq('target_id', id)
  expect(reports).toEqual([
    {
      reporter_id: reader.id,
      target_type: 'work',
      reason: 'plagiarism',
      details: 'Это работа из интернета.',
      status: 'open',
    },
  ])

  const own = await signInAs(browser, author, `/projects/${id}`)
  await seen(own, 'work-menu').click()
  await expect(seen(own, 'work-menu-share')).toBeVisible()
  await expect(own.getByTestId('report-open')).toHaveCount(0)
})

// Files, readers and the phone they are read on --------------------------------------------------------------------------

test.describe('what belongs together', () => {
  // P4-S2, S15 · N5: the cover is a copy of a photo, and it may show what the photo was deleted for
  test('a cover goes with its photo, and from an earlier visit it is asked about', async ({ page }) => {
    test.slow() // two visits
    const { id, author } = await createWork({ files: ['Схема.png', 'Модель.png'] })
    await signIn(page, author)
    await open(page, `/projects/${id}/edit`)
    const makeCover = async (name: string) => {
      await row(page, name).getByTestId('file-menu').click()
      await seen(page, 'file-cover').click()
      await expect(row(page, name).getByTestId('file-tag')).toHaveText('Обложка')
      await expect.poll(async () => (await storedWork(id))!.cover_path).not.toBeNull()
    }
    const question = page.getByRole('dialog', { name: 'Удалить файл?' })
    const remove = async (name: string, words: string) => {
      await row(page, name).getByTestId('file-menu').click()
      await seen(page, 'file-delete').click()
      await expect(question).toContainText(words)
      await checkScreen(page)
      await question.getByTestId('confirm-sheet-confirm').click()
      await noSheet(page)
      await expect(row(page, name)).toHaveCount(0)
    }

    await makeCover('Схема.png')
    await remove('Схема.png', 'Схема.png исчезнет из работы вместе с обложкой.')
    expect(await storedWork(id)).toMatchObject({ cover_path: null, work_files: [{ file_name: 'Модель.png' }] })
    expect(await objectsOf(id)).toHaveLength(1)

    await makeCover('Модель.png')
    await page.getByTestId('builder-file-input').setInputFiles(SAMPLE_PNG)
    await expect(row(page, 'sample.jpg')).toHaveAttribute('data-state', 'done')
    await open(page, `/projects/${id}/edit`) // nobody has written down which photo the cover was made from
    await remove('sample.jpg', 'Без отметки обложка останется, даже если она из этого фото.')
    expect((await storedWork(id))!.cover_path).not.toBeNull()
    await remove('Модель.png', 'Модель.png исчезнет из работы вместе с обложкой.')
    expect(await storedWork(id)).toMatchObject({ cover_path: null, work_files: [] })
    expect(await objectsOf(id)).toEqual([])
  })

  // P4-S1: that is when the one behind the ✕ comes most often
  test('the questions have their pictures without a connection', async ({ page, context }) => {
    const { id, author } = await createWork({ files: ['Отчёт.pdf'] })
    const loaded = (art: string) => page.waitForResponse(`**/art/${art}.webp`).then((answer) => answer.finished())
    const hasPicture = async (question: Locator) => {
      const picture = question.locator('img')
      await expect(picture).toBeVisible()
      await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    }
    await signIn(page, author)
    await Promise.all([loaded('document'), beginWork(page, uniqueTitle('Без сети'))])
    await context.setOffline(true)
    await page.getByRole('button', { name: 'Закрыть' }).click()
    await hasPicture(page.getByTestId('builder-leave'))

    await context.setOffline(false)
    await Promise.all([loaded('trash'), open(page, `/projects/${id}/edit`)])
    await context.setOffline(true)
    await row(page, 'Отчёт.pdf').getByTestId('file-menu').click()
    await seen(page, 'file-delete').click()
    await hasPicture(page.getByRole('dialog', { name: 'Удалить файл?' }))
  })

  // P4-S8 · US-WORK-08, N5
  test('«Ищут: …» on a card leads on to the team, never next to a pseudonym', async ({ page }) => {
    const {
      id,
      title: name,
      team_id,
    } = await createWork({
      status: 'reviewed',
      author_display: 'name',
      teammates: [await createStudent()],
      reviewed_at: new Date().toISOString(), // the list begins with the newest
    })
    const role = { team_id: team_id!, title: 'analyst', slots: 1, sort_order: 0 }
    const { error } = await service.from('team_roles').insert(role)
    expect(error).toBeNull()
    const { data: team } = await service
      .from('teams')
      .update({ is_recruiting: true })
      .eq('id', team_id!)
      .select('name')
      .single()
    await signIn(page, await createStudent())
    await open(page, '/projects')
    await expect(card(page, id)).toContainText('Ищут: аналитик')
    await card(page, id).getByRole('link', { name }).click()
    await expect(page.getByTestId('work-wanted')).toHaveText('Ищут: аналитик')
    await checkScreen(page)
    expect((await source(page, `/projects/${id}`)).has([team!.name])).toEqual([])
    await page.getByTestId('work-wanted').getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`/teams/${team_id}$`))
    await expect(page.getByTestId('team-page')).toBeVisible() // or the next address comes in the middle of this one

    await service.from('works').update({ author_display: 'pseudonym' }).eq('id', id)
    await open(page, `/projects/${id}`)
    await expect(page.getByTestId('work-author')).toContainText('qadam-')
    await expect(page.getByTestId('work-wanted')).toHaveCount(0)
    expect((await source(page, `/projects/${id}`)).has([team!.name, team_id!])).toEqual([])
  })

  // N9 · US-PRIV-07: whoever comes back after the session has ended by itself may be somebody else
  test('the start page and the sign-up clear the phone, but for nobody who is signed in', async ({ page, context }) => {
    const author = await newAuthor()
    await signIn(page, author)
    await beginWork(page, uniqueTitle('Моё личное'))
    const session = await context.cookies()
    const kept = (area: 'localStorage' | 'sessionStorage') =>
      page.evaluate((name) => Object.keys(window[name]).filter((key) => key.startsWith('qadam:')), area)
    await expect.poll(async () => (await kept('localStorage')).join()).toContain('qadam:work:')
    const copies = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('qadam:')))

    for (const path of ['/', '/signup', '/signup?role=student', '/login']) {
      await context.addCookies(session)
      await page.evaluate((all) => {
        for (const [key, value] of all) localStorage.setItem(key, value)
        localStorage.setItem('qadam:go:binom', '{}') // the campaign this phone has come with
      }, copies)
      const before = (await kept('localStorage')).toSorted()
      await open(page, path)
      await expect(page).toHaveURL(/\/home$/)
      expect((await kept('localStorage')).toSorted(), path).toEqual(before)

      await context.clearCookies()
      await open(page, path)
      await expect(page).toHaveURL(path)
      await expect.poll(() => kept('localStorage'), path).toEqual(['qadam:go:binom'])
      expect(await kept('sessionStorage'), path).not.toContain('qadam:auth_method')
    }
  })
})
