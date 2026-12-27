import { expect, test, type Locator, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { uniqueWord } from '../fixtures/actions'
import { createOfficer, dropCommittee } from '../fixtures/committee'
import { createSchool, join } from '../fixtures/moderation'
import {
  certificatesFor,
  checkScreen,
  createPartner,
  dropPartners,
  freeOrder,
  heavyPng,
  partnerFiles,
  partnerRow,
  partnerSlug,
  photoPng,
  printOn,
  publicFile,
  SEAL_SIZE,
  sealPng,
  type Partner,
} from '../fixtures/results'
import { dropGuests, joinBinom, takePart } from '../fixtures/search'
import { signIn, signInAs } from '../fixtures/sign-in'
import { account, BINOM, clientFor } from '../fixtures/users'
import { hydrated, pick } from '../helpers'

// P7-S3 · F4.2, P2.3, N4, N6: the admin adds partners without a change of code (§9.3). Every test has partners of its own;
// the two that are seeded are only read.
const ADMIN = account('admin@qadam.test')

test.afterEach(async () => {
  await dropPartners() // first: every school has them in its lists, also when something below fails
  await dropGuests() // people of the seeded school, with their certificates
  await dropCommittee() // the schools of the tests as well
})

const open = async (page: Page, path: string) => {
  await page.goto(path)
  await hydrated(page)
}
const openPartners = async (page: Page) => {
  await open(page, '/admin/partners')
  await expect(page.getByTestId('admin-partners')).toBeVisible()
}
const toast = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })
/** A card on a phone, a row of the table on a wide screen; the other one is there too, and hidden. */
const rowOf = (page: Page, { id }: Pick<Partner, 'id'>) =>
  page.locator(`[data-testid="partner-row"][data-id="${id}"]`).filter({ visible: true })
const field = (form: Locator, name: string) => form.getByTestId(`partner-${name}`)
/** With a tap first: while a list above the form is still closing, a field takes no text and nobody would notice. */
const type = async (form: Locator, name: string, text: string) => {
  await field(form, name).click()
  await field(form, name).fill(text)
}
const add = async (page: Page) => {
  await page.getByTestId('partners-add').click()
  const form = page.getByTestId('partner-form')
  await expect(form.getByRole('heading', { name: 'Добавить партнёра' })).toBeVisible()
  return form
}
const save = (page: Page) => page.getByTestId('partner-save').click()

const file = (name: string, buffer: Buffer, mimeType = 'image/png') => ({ name, mimeType, buffer })
const SEAL = file('seal.png', sealPng())
/** What the admin has picked, as it will stand on the certificate */
const preview = (form: Locator, name: string) => form.getByRole('img', { name: `Печать ${name}` })
/** In the list, where a picture only loads when it comes into sight */
const expectSeal = async (row: Locator, name: string) => {
  await row.scrollIntoViewIfNeeded()
  await expect(row.getByRole('img', { name: `Печать ${name}` })).toBeVisible()
}
const pathOf = (slug: string, asset: 'seal' | 'logo', type: 'png' | 'jpg') =>
  new RegExp(`^${slug}/${asset}-[0-9a-f-]{36}\\.${type}$`)

// P7-S3 · §9.3: «admin adds a partner, uploads a PNG seal fixture, toggles «На грамотах»»
test('a new partner stands with its seal on the certificates that follow, and on none of those that are issued', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000) // two people, and a certificate before and after
  const teacher = await joinBinom({ role: 'teacher' })
  const student = await joinBinom()
  await takePart(student, teacher)

  await signIn(page, ADMIN)
  await page.getByTestId('admin-to-partners').click()
  await expect(page).toHaveURL(/\/admin\/partners$/)
  await checkScreen(page, page.getByTestId('admin-partners'))

  const [slug, name, order] = [partnerSlug(), `Партнёр ${uniqueWord()}`, await freeOrder()]
  const form = await add(page)
  await type(form, 'slug', slug)
  await type(form, 'nameRu', name)
  await type(form, 'nameKk', `${name} (kk)`)
  await field(form, 'kind').click()
  const kinds = page.getByRole('dialog', { name: 'Тип' })
  await expect(kinds.getByRole('radio').last()).toBeInViewport({ ratio: 1 })
  await pick(kinds.getByRole('radio', { name: 'Спортклуб' }))
  await type(form, 'website', 'https://example.org/club')
  await type(form, 'order', String(order))
  await field(form, 'seal-upload').setInputFiles(SEAL)
  await expect(preview(form, name)).toBeVisible()
  await checkScreen(page, form)
  await save(page)
  await expect(toast(page, 'Партнёр добавлен')).toBeVisible()
  await expect(form).toHaveCount(0)

  const { id, seal_path, ...stored } = (await partnerRow(slug))!
  expect(stored).toEqual({
    name_ru: name,
    name_kk: `${name} (kk)`,
    name_en: null,
    kind: 'sports_club',
    website_url: 'https://example.org/club',
    sort_order: order,
    is_active: true,
    logo_path: null,
    school_partners: [],
  })
  expect(seal_path).toMatch(pathOf(slug, 'seal', 'png')) // it has transparent parts, so it stays a PNG
  expect(await partnerFiles(slug)).toEqual([seal_path])
  const seal = await publicFile(seal_path!)
  expect([seal.status, seal.type]).toEqual([200, 'image/png'])
  expect([seal.bytes.readUInt32BE(16), seal.bytes.readUInt32BE(20)]).toEqual([SEAL_SIZE, SEAL_SIZE])
  const row = rowOf(page, { id })
  await expect(row).toContainText(name)
  await expect(row).toContainText('Спортклуб')
  await expectSeal(row, name)

  await expect(page.getByTestId('admin-partners')).toContainText(
    'Новые грамоты получат эту печать. Выданные грамоты не меняются.',
  )
  const onCertificates = row.locator(`[data-testid="partner-on-certs"][data-school="${BINOM}"]`)
  await expect(onCertificates).toHaveAttribute('aria-checked', 'false')
  await onCertificates.click()
  await expect(toast(page, 'Сохранено')).toBeVisible()
  await expect(onCertificates).toHaveAttribute('aria-checked', 'true')
  expect((await partnerRow(slug))!.school_partners).toEqual([
    { school_id: BINOM, on_certificates: true, sort_order: order },
  ])
  await takePart(student, teacher)
  // Off again at once: it is the certificate of everybody at this school. The switch takes one tap at a time.
  await expect(onCertificates).not.toHaveAttribute('aria-busy', 'true')
  await onCertificates.click()
  await expect(onCertificates).toHaveAttribute('aria-checked', 'false')
  await expect.poll(async () => (await partnerRow(slug))!.school_partners).toEqual([])

  const certificates = await certificatesFor(student)
  expect(certificates.map(({ snapshot }) => JSON.stringify(snapshot).includes(seal_path!))).toEqual([false, true])
  const theirs = await signInAs(browser, student, '/me/certificates')
  await theirs.getByTestId('first-certificate').getByRole('button', { name: 'Открыть' }).click()
  for (const [i, { id: certificate }] of certificates.entries()) {
    await theirs.locator(`[data-testid="certificate-card"][data-id="${certificate}"]`).click()
    const sheet = theirs.getByTestId('certificate-sheet')
    const issuers = sheet.getByTestId('certificate-issuers')
    await expect(issuers.getByRole('listitem').first()).toBeVisible()
    await expect(issuers.getByRole('img', { name: `Печать ${name}` })).toHaveCount(i)
    await sheet.getByRole('button', { name: 'Закрыть' }).click()
    await expect(sheet).toHaveCount(0)
  }
  await theirs.close()
})

// P7-S3 · docs/01 §7.1, §7.7: what the admin adds is there for everybody who announces something
test('a partner can be named in a new event and a new hackathon, and no longer once it is switched off', async ({
  page,
  browser,
}) => {
  const partner = await createPartner()
  const theirs = await signInAs(browser, await join(await createSchool(), { role: 'teacher' }), '/teacher')
  const expectOffered = async (times: 0 | 1) => {
    for (const [path, button] of [
      ['/teacher/initiatives/new', 'initiative-form-partnerId'],
      ['/teacher/hackathons?new=1', 'hb-partner'],
    ] as const) {
      await open(theirs, path)
      await theirs.getByTestId(button).click()
      const list = theirs.getByRole('dialog', { name: /^Партнёр/ })
      await expect(list.getByRole('radio', { name: 'Без партнёра' })).toBeVisible()
      await expect(list.getByRole('radio', { name: partner.name_ru })).toHaveCount(times)
    }
  }
  await expectOffered(1)

  await signIn(page, ADMIN)
  await openPartners(page)
  const row = rowOf(page, partner)
  await row.getByTestId('partner-active').click()
  await expect(toast(page, 'Сохранено')).toBeVisible()
  await expect(row.getByTestId('partner-active')).toHaveAttribute('aria-checked', 'false')
  // Certificates leave it out until it is active again, so there is nothing to switch
  await expect(row.locator(`[data-testid="partner-on-certs"][data-school="${BINOM}"]`)).toBeDisabled()
  expect((await partnerRow(partner.slug))!.is_active).toBe(false)
  await expectOffered(0)
  await theirs.close()
})

// P7-S3 · «add or edit a partner»
test('a change of a partner leaves the rest as it was, and its place on the certificates follows its number', async ({
  page,
}) => {
  const website_url = 'https://example.org/'
  const partner = await createPartner({ name_kk: 'Серіктес', kind: 'venue', website_url })
  const school = await createSchool()
  await printOn(school, partner)
  await signIn(page, ADMIN)
  await openPartners(page)
  await rowOf(page, partner).getByTestId('partner-edit').click()
  const form = page.getByTestId('partner-form')
  await expect(field(form, 'slug')).toHaveValue(partner.slug)
  await expect(field(form, 'website')).toHaveValue(website_url)
  const [name, order] = [`Партнёр ${uniqueWord()}`, await freeOrder()]
  await type(form, 'nameRu', name)
  await type(form, 'nameKk', '')
  await type(form, 'order', String(order))
  await save(page)
  await expect(toast(page, 'Сохранено')).toBeVisible()
  await expect(form).toHaveCount(0)
  await expect(rowOf(page, partner)).toContainText(name)
  expect(await partnerRow(partner.slug)).toMatchObject({
    name_ru: name,
    name_kk: null,
    kind: 'venue',
    website_url,
    sort_order: order,
    is_active: true,
    school_partners: [{ school_id: school, on_certificates: true, sort_order: order }],
  })
})

// P7-S3 · F4.2: every certificate carries the seal, so its weight is the weight of each of them
test('a heavy photo of a seal arrives as a light JPEG', async ({ page }) => {
  const partner = await createPartner()
  await signIn(page, ADMIN)
  await openPartners(page)
  const row = rowOf(page, partner)
  await row.getByTestId('partner-edit').click()
  const form = page.getByTestId('partner-form')
  const photo = photoPng()
  expect(photo.length).toBeGreaterThan(600 * 1024)
  const chooser = page.waitForEvent('filechooser')
  await form.getByRole('button', { name: 'Загрузить печать' }).click()
  await (await chooser).setFiles(file('photo.png', photo))
  await expect(preview(form, partner.name_ru)).toBeVisible()
  await save(page)
  await expect(toast(page, 'Сохранено')).toBeVisible()
  await expect(form).toHaveCount(0)
  const { seal_path } = (await partnerRow(partner.slug))!
  expect(seal_path).toMatch(pathOf(partner.slug, 'seal', 'jpg'))
  const seal = await publicFile(seal_path!)
  expect([seal.status, seal.type, seal.bytes.subarray(0, 3).toString('hex')]).toEqual([200, 'image/jpeg', 'ffd8ff'])
  expect(seal.bytes.length).toBeLessThan(60 * 1024)
  await expectSeal(row, partner.name_ru)
})

// P7-S3 · N4: PNG or JPEG up to 1 MB, by what is in the file and not by its name
test('a file that is too large or no picture is refused at its place, and nothing of it is stored', async ({
  page,
}) => {
  const partner = await createPartner()
  await signIn(page, ADMIN)
  await openPartners(page)
  await rowOf(page, partner).getByTestId('partner-edit').click()
  const form = page.getByTestId('partner-form')
  await expect(form.getByRole('heading', { name: 'Изменить партнёра' })).toBeVisible()

  const refused = 'Нужен PNG или JPEG до 1 МБ.'
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')
  const broken = Buffer.concat([sealPng().subarray(0, 8), Buffer.from('дальше не картинка')])
  for (const [name, content] of [
    ['heavy.png', heavyPng()],
    ['text.png', Buffer.from('Это не картинка')],
    ['drawing.png', svg],
    ['broken.png', broken],
  ] as const) {
    // A good one in between takes the sentence away, so each file is refused for itself
    await field(form, 'seal-upload').setInputFiles(file(name, content))
    await expect(field(form, 'seal-error'), name).toHaveText(refused)
    await field(form, 'seal-upload').setInputFiles(SEAL)
    await expect(field(form, 'seal-error'), name).toHaveCount(0)
  }
  await field(form, 'logo-upload').setInputFiles(file('logo.png', heavyPng()))
  await expect(field(form, 'logo-error')).toHaveText(refused)
  await expect(field(form, 'seal-error')).toHaveCount(0)
  await checkScreen(page, field(form, 'logo-error'))
  await save(page)
  await expect(toast(page, 'Сохранено')).toBeVisible()
  const { seal_path, logo_path } = (await partnerRow(partner.slug))!
  expect(seal_path).toMatch(pathOf(partner.slug, 'seal', 'png')) // the good one, and nothing else
  expect(logo_path).toBeNull()
  expect(await partnerFiles(partner.slug)).toEqual([seal_path])

  // Past the form the bucket refuses them too, even from the admin
  const bucket = (await clientFor(ADMIN)).storage.from('partner-assets')
  for (const [content, contentType] of [
    [heavyPng(), 'image/png'],
    [svg, 'image/svg+xml'],
  ] as const) {
    const { error } = await bucket.upload(`${partner.slug}/seal-${randomUUID()}.png`, content, { contentType })
    expect(error, contentType).not.toBeNull()
  }
  expect(await partnerFiles(partner.slug)).toEqual([seal_path])
})

// P7-S3 · N4: a browser draws what has arrived of a picture, and half a seal would stay in the certificates of that time.
test('a picture that has broken off on its way is refused as well', async ({ page }) => {
  const partner = await createPartner()
  await signIn(page, ADMIN)
  await openPartners(page)
  await rowOf(page, partner).getByTestId('partner-edit').click()
  const form = page.getByTestId('partner-form')
  for (const [name, whole, type] of [
    ['half.png', sealPng(), 'image/png'],
    ['half.jpg', await page.screenshot({ type: 'jpeg' }), 'image/jpeg'],
  ] as const) {
    await field(form, 'seal-upload').setInputFiles(file(name, whole.subarray(0, whole.length / 2), type))
    await expect(field(form, 'seal-error'), name).toHaveText('Нужен PNG или JPEG до 1 МБ.')
    // Some cameras write more behind the end of a picture
    await field(form, 'seal-upload').setInputFiles(file(name, Buffer.concat([whole, Buffer.alloc(200, 7)]), type))
    await expect(field(form, 'seal-error'), name).toHaveCount(0)
    // Safari loads a picture only once it is in sight
    await preview(form, partner.name_ru).evaluate((image) => image.scrollIntoView({ block: 'center' }))
    await expect(preview(form, partner.name_ru), name).toBeVisible()
  }
})

// P7-S3 · N5
test('what is wrong or already taken is said at its field, and nothing that was typed gets lost', async ({ page }) => {
  const taken = await createPartner()
  const first = await createPartner()
  const [slug, name] = [partnerSlug(), `Партнёр ${uniqueWord()}`]
  await signIn(page, ADMIN)
  await openPartners(page)
  const form = await add(page)
  await type(form, 'slug', taken.slug)
  await type(form, 'nameEn', `${name} (en)`)
  await type(form, 'website', 'http://example.org')
  await type(form, 'order', String(first.sort_order))
  await save(page)
  await expect(form).toContainText('Проверьте поля: 2')
  await expect(field(form, 'nameRu')).toBeFocused() // the first of them
  await expect(field(form, 'nameRu')).toHaveAttribute('aria-invalid', 'true')
  await expect(field(form, 'website')).toHaveAttribute('aria-invalid', 'true')
  await expect(form).toContainText('Ссылка должна начинаться с https://')
  await checkScreen(page, form)

  await type(form, 'nameRu', name)
  await type(form, 'website', 'https://example.org')
  await save(page)
  await expect(form).toContainText('Это число уже занято другим партнёром. Выберите другое.')
  await expect(field(form, 'order')).toBeFocused()

  const order = await freeOrder()
  await type(form, 'order', String(order))
  await save(page)
  await expect(form).toContainText('Это короткое имя уже занято.')
  await expect(field(form, 'slug')).toBeFocused()
  expect(await partnerRow(slug)).toBeNull()

  await type(form, 'slug', slug)
  await save(page)
  await expect(toast(page, 'Партнёр добавлен')).toBeVisible()
  expect(await partnerRow(slug)).toMatchObject({
    name_ru: name,
    name_en: `${name} (en)`,
    website_url: 'https://example.org/',
    sort_order: order,
  })
  expect(await partnerRow(taken.slug)).toMatchObject({ name_ru: taken.name_ru, sort_order: taken.sort_order })
})

test.describe('with a weak network', () => {
  test.use({ serviceWorkers: 'block' }) // a worker would answer in the place of `page.route`

  // P7-S3 · N5: the partner goes first, then its pictures
  test('when only the seal gets lost on its way, the partner is there, and the next press sends the seal', async ({
    page,
  }) => {
    const [slug, name] = [partnerSlug(), `Партнёр ${uniqueWord()}`]
    await signIn(page, ADMIN)
    await openPartners(page)
    const form = await add(page)
    await type(form, 'slug', slug)
    await type(form, 'nameRu', name)
    await type(form, 'order', String(await freeOrder()))
    await field(form, 'seal-upload').setInputFiles(SEAL)
    await expect(preview(form, name)).toBeVisible()
    await page.route('**/storage/v1/object/partner-assets/**', (route) => route.abort(), { times: 1 })
    await save(page)
    await expect(field(form, 'seal-error')).toHaveText('Файл не загрузился. Попробуйте ещё раз.')
    await expect(form).toContainText('Партнёр добавлен')
    await expect(form.getByRole('heading', { name: 'Изменить партнёра' })).toBeVisible()
    const added = (await partnerRow(slug))!
    expect(added.seal_path).toBeNull()

    await save(page)
    await expect(toast(page, 'Сохранено')).toBeVisible()
    await expect(form).toHaveCount(0)
    const { seal_path, ...same } = (await partnerRow(slug))!
    expect({ ...same, seal_path: null }).toEqual(added)
    expect(await partnerFiles(slug)).toEqual([seal_path])
  })
})

// P7-S3 · §9.3: «a student gets 403 state»; N6: the database and the Storage ask again
test('nobody but the admin sees the partners, and nobody else can change one', async ({ page, browser }) => {
  const partner = await createPartner()
  const school = await createSchool()
  const [student, teacher, deputy, officer] = await Promise.all([
    join(school),
    join(school, { role: 'teacher' }),
    join(school, { role: 'school_admin' }),
    createOfficer(),
  ])
  const before = await partnerRow(partner.slug)
  for (const person of [student, teacher, deputy, officer]) {
    const client = await clientFor(person)
    const { error: added } = await client.from('partners').insert({ slug: partnerSlug(), name_ru: 'Свой партнёр' })
    expect(added?.code).toBe('42501')
    const { error: printed } = await client
      .from('school_partners')
      .insert({ school_id: school, partner_id: partner.id, on_certificates: true })
    expect(printed?.code).toBe('42501')
    // A row that they may not change is no error for the database: it just finds none
    const changed = await client.from('partners').update({ name_ru: 'Чужое имя' }).eq('id', partner.id).select('id')
    const deleted = await client.from('partners').delete().eq('id', partner.id).select('id')
    expect([changed.data, deleted.data]).toEqual([[], []])
    const { error: sent } = await client.storage
      .from('partner-assets')
      .upload(`${partner.slug}/seal-${randomUUID()}.png`, sealPng(), { contentType: 'image/png' })
    expect(sent).not.toBeNull()
  }
  expect(await partnerRow(partner.slug)).toEqual(before)
  expect(await partnerFiles(partner.slug)).toEqual([])

  await page.goto('/admin/partners')
  await expect(page).toHaveURL(/\/login/) // a guest
  await signIn(page, student)
  await open(page, '/admin/partners')
  await checkScreen(page, page.getByTestId('no-access'))
  const theirs = await signInAs(browser, deputy, '/admin/partners')
  await expect(theirs.getByTestId('no-access')).toBeVisible()
  for (const reader of [page, theirs]) {
    await expect(reader.getByTestId('admin-partners')).toHaveCount(0)
    expect(await (await reader.request.get('/admin/partners')).text()).not.toContain(partner.name_ru)
  }
  await theirs.close()
})
