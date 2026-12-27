import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { uniqueWord } from '../fixtures/actions'
import {
  bookedFor,
  certificatesOf,
  certify,
  checkUrl,
  codesIn,
  countedFor,
  createHolder,
  daysAgo,
  dropCertificates,
  giveAward,
  issuedAt,
  keptPdfs,
  nameSchool,
  printPartner,
  readPaper,
  recode,
  rename,
  replaceKept,
  signAs,
  STAFF_TITLE,
  stateOf,
} from '../fixtures/certificates'
import {
  addCertificate,
  createOfficer,
  kept,
  legalName,
  readPdf,
  schoolNameOf,
  setOpen,
  shortName,
  statisticsSince,
  type Certificate,
} from '../fixtures/committee'
import { addWork, createSchool, join, newsOf, type Member } from '../fixtures/moderation'
import { accept, addSent, day } from '../fixtures/reviews'
import { enter } from '../fixtures/scan'
import { signIn } from '../fixtures/sign-in'
import { account, clientFor, service, type TestUser } from '../fixtures/users'
import { BASE_URL, hydrated, overflows, smallTargets, squeezed } from '../helpers'

// P7-S1, S2, S5, S6 · US-CERT-01…-04, -06, F4.1, F4.2, F4.3, N6, N9, D6: what a certificate says on paper and to a stranger, and
// what the school can still do with it (§9.3). Every test has a school of its own, which goes afterwards; the certificates
// come from the real RPC, past the list of an action. The seeded one is only looked at.
test.afterEach(dropCertificates) // the kept files and the schools with everybody in them

/** Words that are still fading in have too little contrast. What never ends, such as a spinner, does not count. */
const still = (page: Page) =>
  page.evaluate(async () => {
    const moving = document
      .getAnimations()
      .filter(
        ({ effect, timeline }) =>
          timeline === document.timeline && Number.isFinite(effect?.getComputedTiming().endTime),
      )
    await Promise.allSettled(moving.map(({ finished }) => finished))
  })
/** `part` is what is looked at: a page arrives in parts, and without it only its frame would be measured. */
const checkScreen = async (page: Page, part: Locator) => {
  await expect(part).toBeVisible()
  await still(page)
  expect(await overflows(page)).toEqual([])
  expect(await smallTargets(page)).toEqual([])
  expect(await squeezed(page)).toEqual([])
  // What a screen reader or weak eyes would stumble over (§9.3 item 5); legacy: without a page of its own, which the
  // browser of a second person does not let it open
  const { violations } = await new AxeBuilder({ page }).setLegacyMode().exclude('nextjs-portal').analyze()
  const serious = violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')
  expect(serious.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(' | ')}`)).toEqual([])
}
const open = async (page: Page, path: string) => {
  await page.goto(path)
  await hydrated(page)
}
/** What the app says after a tap: over the page, or in the sheet that stands open */
const told = (page: Page, text: string) =>
  page.getByTestId(/^(toast|sheet-message)$/).filter({ hasText: text, visible: true })
const noSheet = (page: Page) => expect(page.locator('dialog[open]')).toHaveCount(0)
/** «27 декабря 2026 г.», in Kazakhstan */
const dateOf = (moment: string, locale = 'ru') =>
  new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Almaty',
  }).format(Date.parse(moment))
const today = () => dateOf(new Date().toISOString())

/** «Твоя первая грамота!» lies over the list once on every device: it is closed as everybody closes it. */
const celebrate = async (page: Page) => {
  const party = page.getByTestId('first-certificate')
  await page.addLocatorHandler(party, () => party.getByRole('button', { name: 'Открыть' }).click())
}
/** Somebody else in their own browser */
const openAs = async (browser: Browser, who: Pick<TestUser, 'email' | 'password'>, path: string) => {
  const page = await browser.newPage()
  await celebrate(page)
  await enter(page, who)
  await open(page, path)
  return page
}

// The student ------------------------------------------------------------------------------------------------------

const CERTIFICATES = '/me/certificates'
/** The sheet of this certificate, from the list of the student */
const openCertificate = async (page: Page, { code }: Pick<Certificate, 'code'>) => {
  await open(page, CERTIFICATES)
  await page.getByTestId('certificate-card').filter({ hasText: code }).getByRole('button').click()
  const sheet = page.getByTestId('certificate-sheet')
  await expect(sheet).toContainText(code)
  return sheet
}
const pdfOf = ({ code }: Pick<Certificate, 'code'>, lang = 'ru') => `/api/certificates/${code}/pdf?lang=${lang}`
const notified = (page: Page, text: string) => page.getByTestId('notification-item').filter({ hasText: text })

/**
 * What the page copies, in the order it does. The clipboard itself is left alone: it is the one of the computer, whose owner
 * may be using it, and three browsers would share it.
 */
const watchCopies = async (page: Page) => {
  const copied: string[] = []
  await page.exposeFunction('keepCopy', (text: string) => void copied.push(text))
  await page.addInitScript(() => {
    const { keepCopy } = window as unknown as { keepCopy: (text: string) => Promise<void> }
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: keepCopy } })
  })
  return copied
}

// The check --------------------------------------------------------------------------------------------------------

type Status = 'valid' | 'revoked' | 'not_found'
const answer = (part: Page | Locator) => part.getByTestId('verify-result')
const expectAnswer = async (part: Page | Locator, status: Status) => {
  await expect(answer(part)).toHaveAttribute('data-status', status)
  const heading = { valid: 'действителен', revoked: 'отозван', not_found: 'не найден' }[status]
  await expect(answer(part).getByRole('heading')).toHaveText(`Сертификат ${heading}`)
}
/** What /verify/<code> says to whoever opens it */
const check = async (page: Page, { code }: Pick<Certificate, 'code'>, status: Status) => {
  await open(page, `/verify/${code}`)
  await expectAnswer(page, status)
}
/** The rows of the answer; the partners are a list of their own in one of them */
const rows = (part: Page | Locator) => answer(part).locator(':scope > ul > li')
/** «Кому» and who it is */
const fact = (part: Page | Locator, label: string) => rows(part).filter({ hasText: new RegExp(`^${label}`) })
/** These rows in this order, and nothing else */
const expectFacts = (part: Page | Locator, facts: Record<string, string>) =>
  expect(rows(part)).toHaveText(Object.entries(facts).map((row) => row.join('')))
const CHECKED = /Проверено \d{1,2} \S+ \d{4} г\., \d\d:\d\d \(Астана\)/

/** What the statistics keep of a check: the answer and who asked, never which certificate (docs/01 §12.2) */
const asked = (result: Status, source: 'committee' | 'school') => ({
  event: 'certificate_verified',
  props: { result, source, locale: 'ru', platform: expect.any(String) },
})

const codeField = (page: Page) => page.getByTestId('verify-code-input')
const askFor = async (page: Page, typed: string) => {
  await codeField(page).click()
  await codeField(page).fill(typed)
  await page.getByTestId('verify-submit').click()
}

/** What nobody outside the school reads of a student: a stranger gets «Имя Ф.» and no more (N6, N9). */
const secretsOf = ({ id, email, lastName, pseudonym }: Member) => [id, email, lastName, pseudonym]
const expectNothingOf = (text: string, words: readonly string[]) =>
  expect(words.filter((word) => text.includes(word))).toEqual([])

// The school ------------------------------------------------------------------------------------------------------

/** The sheet of a student, as the deputy head opens it */
const openStudent = async (page: Page, { lastName }: Member) => {
  await open(page, '/teacher/school?view=students')
  await page.getByTestId('school-search').click()
  await page.getByTestId('school-search').fill(lastName)
  const found = page.getByTestId('school-directory-row')
  await expect(found).toHaveCount(1)
  await found.getByRole('button').click()
  return page.getByTestId('student-sheet')
}
/** A certificate in a list of the staff */
const certificateIn = (part: Page | Locator, { code }: Pick<Certificate, 'code'>) =>
  part.locator(`[data-testid="staff-certificate"][data-id="${code}"]`)
/** «···» of a row, and what can be chosen there */
const openMenu = async (page: Page, row: Locator) => {
  await row.getByTestId('certificate-menu').click()
  return page.getByRole('menuitem')
}
const choose = async (page: Page, row: Locator, item: string) => {
  await openMenu(page, row)
  await page.getByRole('menuitem', { name: item }).click()
}
/** A student in the list of an action */
const attendanceOf = (page: Page, signup: string) => page.locator(`[data-testid="attendance-row"][data-id="${signup}"]`)

/** The deputy head takes it back, or gives it back, somewhere else. */
const revokeAs = async (deputy: Member, { code }: Pick<Certificate, 'code'>, reason = 'ошибка в списке') => {
  const { error } = await (await clientFor(deputy)).rpc('revoke_certificate', { p_code: code, p_reason: reason })
  if (error) throw error
}

// The paper --------------------------------------------------------------------------------------------------------

/** P7-S1: A4, lying on its side */
const A4 = [841.89, 595.28]

// P7-S1 · US-CERT-02, F4.1, F4.2, D6
test('a student takes the certificate home: the paper says whose it is, what for, of which day and who confirms it', async ({
  page,
}) => {
  const { student, teacher, school } = await createHolder()
  const certificate = await certify(student, teacher)
  const { code, title } = certificate
  await celebrate(page)
  await signIn(page, student)
  const sheet = await openCertificate(page, certificate)
  await expect(sheet).toContainText(`${title} · 3 ч`)
  await checkScreen(page, sheet.getByTestId('certificate-pdf'))

  const file = await kept(page, () => sheet.getByTestId('certificate-pdf').click())
  expect(file.name).toBe(`${code}.pdf`)
  const name = await schoolNameOf(school)
  expect(await readPaper(file.bytes)).toEqual({
    pages: 1,
    size: A4,
    words: [
      name,
      'Сертификат волонтёра',
      'Награждается',
      legalName(student),
      `за 3 часа волонтёрской работы в акции «${title}»`,
      `Дата выдачи: ${today()}`,
      `Подтверждено: ${name}`,
      legalName(teacher),
      STAFF_TITLE,
      code,
      `Проверить подлинность: ${checkUrl(code).replace(/^https?:\/\//, '')}`,
    ].join(' '),
    qr: checkUrl(code),
    links: [checkUrl(code), checkUrl(code)],
    about: { title: `Qadam ${code}` }, // nobody's name where a program shows the title of a file
  })

  const response = await page.request.get(pdfOf(certificate))
  expect(response.status()).toBe(200)
  const headers = response.headers()
  expect(headers['content-type']).toBe('application/pdf')
  expect(headers['x-robots-tag']).toContain('noindex')
  expect(headers['cache-control']).toContain('no-store')
  const bytes = await response.body()
  expect(bytes.length).toBeGreaterThan(10_000)
  expect(bytes.length).toBeLessThan(300_000)
  expect(bytes.equals(file.bytes)).toBe(true)
})

// P7-S1 · US-CERT-02: the phone of a student is not always online
// Safari once counted the padding of a picture twice: cards 64 px too tall, and the words of some in the middle
test('the pictures of a row are as high as their words need, and all the words stand at the foot', async ({ page }) => {
  const { student, teacher } = await createHolder()
  for (const title of ['Субботник', 'Карта доступной среды Астаны']) await certify(student, teacher, { title })
  await enter(page, student)
  await open(page, '/me/certificates')
  await page.getByTestId('first-certificate').getByRole('button').last().click()
  await still(page)
  const pictures = await page.getByTestId('certificate-card').evaluateAll((cards) =>
    cards.map((card) => {
      const picture = card.firstElementChild!
      const [box, medal, words] = [picture, picture.children[1]!, picture.lastElementChild!].map((part) =>
        part.getBoundingClientRect(),
      )
      const needed = 16 + medal!.height + 8 + words!.height + 16
      return { height: box!.height, needed: Math.max(needed, box!.width * 0.75), foot: box!.bottom - words!.bottom }
    }),
  )
  expect(pictures).toHaveLength(2)
  const height = Math.max(...pictures.map(({ needed }) => needed))
  for (const picture of pictures) {
    expect(picture.height).toBeCloseTo(height, 0)
    expect(picture.foot).toBeCloseTo(16, 0)
  }
})

test('without a connection the sheet says why there is no file, and «Повторить» brings it once there is one', async ({
  page,
  context,
}) => {
  const { student, teacher } = await createHolder()
  const certificate = await certify(student, teacher)
  await celebrate(page)
  await enter(page, student)
  const sheet = await openCertificate(page, certificate)
  await context.setOffline(true)
  await sheet.getByTestId('certificate-pdf').click()
  const problem = sheet.getByTestId('export-error')
  await expect(problem).toContainText('Не получилось скачать файл.')
  await expect(problem).toContainText('Нет сети')
  await expect(page).toHaveURL(CERTIFICATES) // no white page of the browser in place of the app
  await checkScreen(page, problem)
  await context.setOffline(false)
  const file = await kept(page, () => problem.getByTestId('export-retry').click())
  expect(file.name).toBe(`${certificate.code}.pdf`)
  await expect(problem).toHaveCount(0)
})

const TITLE_KK = 'Әлем · Қадам · Ұстаз · Үміт · Іскер · Ә Ғ Қ Ң Ө Ұ Ү Һ І'

// P7-S1 · F4.1, D6. It was given at half past one at night: the day is the one in Kazakhstan, not in Greenwich.
test('the paper is in the language of the app, with every Kazakh letter, and drawn only once', async ({ page }) => {
  test.slow() // three languages, one after another
  const { student: pupil, teacher: curator, school } = await createHolder()
  const [student, teacher] = await Promise.all([
    rename(pupil, 'Әйгерім', 'Ұлықбекова'),
    rename(curator, 'Күләш', 'Өмірханқызы'),
  ])
  const inRussian = await schoolNameOf(school)
  await nameSchool(school, { name_kk: 'Ғабит Мүсірепов атындағы мектеп', name_en: 'Musrepov School' })
  const certificate = await certify(student, teacher, { hours: 2.5, title: TITLE_KK })
  await issuedAt(certificate, '2026-12-05T20:30:00Z')
  const { code } = certificate
  const address = checkUrl(code).replace(/^https?:\/\//, '')
  const papers = {
    ru: {
      button: 'Скачать PDF',
      words: [
        inRussian,
        'Сертификат волонтёра',
        'Награждается',
        'Ұлықбекова Әйгерім',
        `за 2,5 часа волонтёрской работы в акции «${TITLE_KK}»`,
        'Дата выдачи: 6 декабря 2026 г.',
        `Подтверждено: ${inRussian}`,
        `Өмірханқызы Күләш ${STAFF_TITLE} ${code}`,
        `Проверить подлинность: ${address}`,
      ],
    },
    kk: {
      button: 'PDF жүктеу',
      words: [
        'Ғабит Мүсірепов атындағы мектеп',
        'Волонтер сертификаты',
        'Марапатталады',
        'Ұлықбекова Әйгерім',
        `«${TITLE_KK}» акциясындағы 2,5 сағат волонтерлік жұмысы үшін`,
        'Берілген күні: 2026 ж. 6 желтоқсан',
        'Растаған: Ғабит Мүсірепов атындағы мектеп',
        `Өмірханқызы Күләш ${STAFF_TITLE} ${code}`,
        `Түпнұсқалығын тексеру: ${address}`,
      ],
    },
    en: {
      button: 'Download PDF',
      words: [
        'Musrepov School',
        'Volunteer certificate',
        'Awarded to',
        'Ұлықбекова Әйгерім',
        `for 2.5 hours of volunteer work in “${TITLE_KK}”`,
        'Issued on 6 December 2026',
        'Confirmed by Musrepov School',
        `Өмірханқызы Күләш ${STAFF_TITLE} ${code}`,
        `Verify at ${address}`,
      ],
    },
  }
  await celebrate(page)
  await enter(page, student)
  for (const [lang, { button, words }] of Object.entries(papers)) {
    await page.context().addCookies([{ name: 'NEXT_LOCALE', value: lang, url: BASE_URL }])
    const sheet = await openCertificate(page, certificate)
    const link = sheet.getByTestId('certificate-pdf')
    await expect(link).toHaveText(button)
    const drawn = await page.request.get((await link.getAttribute('href'))!)
    const { pages, words: said } = await readPaper(await drawn.body())
    expect(said).toBe(words.join(' '))
    expect(pages).toBe(1)
  }
  expect(await keptPdfs(student, certificate)).toEqual(['en.pdf', 'kk.pdf', 'ru.pdf'])
  expect(await stateOf(certificate)).toMatchObject({ pdf_path: `${student.id}/${code}/` })

  // The next one comes from there: it is the file that was put in the place of the kept one
  const other = await addCertificate(student, { kind: 'award' })
  const swapped = await (await page.request.get(pdfOf(other, 'kk'))).body()
  await replaceKept(student, certificate, 'kk', swapped)
  const again = await (await page.request.get(pdfOf(certificate, 'kk'))).body()
  expect(again.equals(swapped)).toBe(true)
})

// P7-S1, P7-S2 · R6, N6: a mark is between the student and the school
test('a defence: neither the paper nor the check says which mark it was', async ({ page }) => {
  const { student, teacher, school } = await createHolder()
  const work = await addSent(student, { waits: 5 })
  await accept(teacher, work, { mark: 5, comment: 'Отличная защита', defendedOn: day(-2) })
  const [certificate] = await certificatesOf(student)
  const { code } = certificate!
  const name = await schoolNameOf(school)
  await enter(page, student)
  const response = await page.request.get(pdfOf(certificate!))
  expect((await readPaper(await response.body())).words).toBe(
    [
      name,
      'Сертификат о защите проекта',
      'Награждается',
      legalName(student),
      `за успешную защиту работы «${work.title}»`,
      `Дата защиты: ${dateOf(day(-2))}`,
      `Подтверждено: ${name}`,
      `${legalName(teacher)} ${STAFF_TITLE} ${code}`,
      `Проверить подлинность: ${checkUrl(code).replace(/^https?:\/\//, '')}`,
    ].join(' '),
  )
  await check(page, certificate!, 'valid')
  await expect(answer(page)).toContainText('Грамота за защиту проекта')
  await expectFacts(page, {
    Кому: shortName(student),
    Дата: today(),
    Выдала: name,
    Подтверждение: `${legalName(teacher)}, ${STAFF_TITLE}`,
    Код: code,
  })
  const source = await (await page.request.get(`/verify/${code}`)).text()
  expectNothingOf(source, ['Отличная защита'])
})

// P7-S1 · N6, N9: 404, not 403: that there is such a certificate is nobody's business either
test('only the student and their school get the file; a stranger signs in first and is led on to it', async ({
  page,
  browser,
}) => {
  const { student, classmate, teacher } = await createHolder()
  const [officer, outsider] = await Promise.all([
    createOfficer(),
    createSchool().then((school) => join(school, { role: 'teacher' })),
  ])
  await setOpen(student, true) // committees read the portfolio, and the paper is not in it
  const certificate = await certify(student, teacher)
  const path = pdfOf(certificate)
  const askAs = async (who: TestUser, file = path) => {
    const theirs = await browser.newPage()
    await enter(theirs, who)
    const response = await theirs.request.get(file)
    const said = { status: response.status(), type: response.headers()['content-type'], text: await response.text() }
    await theirs.close()
    return said
  }
  const refused = await askAs(classmate)
  expect(refused.status).toBe(404)
  expect(await askAs(officer)).toEqual(refused)
  expect(await askAs(outsider)).toEqual(refused)
  expect(await askAs(classmate, pdfOf({ code: 'QDM-ZZZZ-ZZZZ' }))).toEqual(refused)
  expect(await askAs(teacher)).toMatchObject({ status: 200, type: 'application/pdf' })
  expect((await page.request.get(path)).status()).toBe(401) // a program, not a person

  await page.goto(path)
  await expect(page).toHaveURL(`/login?next=${encodeURIComponent(path)}`)
  await hydrated(page)
  await page.getByTestId('auth-with-password').click()
  await page.getByTestId('auth-email').fill(student.email)
  await page.getByTestId('auth-password').fill(student.password)
  const file = await kept(page, () => page.getByTestId('auth-sign-in').click())
  expect(file.name).toBe(`${certificate.code}.pdf`)
  expect((await readPdf(file.bytes)).pagesWith(legalName(student))).toEqual([1])
})

// What a stranger reads --------------------------------------------------------------------------------------------

// P7-S1, P7-S2 · US-CERT-03, F4.2, F4.3, N9, D6
test('whoever gets the copied link reads that the certificate is valid, and «Имя Ф.» in place of the surname', async ({
  page,
  browser,
}) => {
  const { student, teacher, school } = await createHolder()
  const partner = await printPartner(school, 'bi-group')
  const certificate = await certify(student, teacher)
  const { code, title } = certificate
  const copied = await watchCopies(page)
  await celebrate(page)
  await enter(page, student)
  const sheet = await openCertificate(page, certificate)
  await sheet.getByTestId('certificate-copy-link').click()
  await expect(told(page, 'Ссылка скопирована')).toBeVisible()
  expect(copied).toEqual([`${BASE_URL}/verify/${code}`])

  const stranger = await browser.newPage()
  const response = await stranger.goto(copied[0]!)
  await hydrated(stranger)
  await expectAnswer(stranger, 'valid')
  await expect(answer(stranger)).toContainText('Грамота за волонтёрские часы')
  await expect(answer(stranger)).toContainText(title)
  await expectFacts(stranger, {
    Кому: shortName(student),
    Часы: '3',
    Дата: today(),
    Выдала: await schoolNameOf(school),
    Подтверждение: `${legalName(teacher)}, ${STAFF_TITLE}`,
    Партнёры: partner,
    Код: code,
  })
  await expect(answer(stranger)).toContainText(CHECKED)
  await checkScreen(stranger, answer(stranger))

  expect(response!.headers()['x-robots-tag']).toContain('noindex')
  await expect(stranger.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  const source = await response!.text() // with what React gets, shown or not
  expect(source).toContain(shortName(student))
  expectNothingOf(source, [...secretsOf(student), teacher.id, teacher.email, school])
  await stranger.close()
})

// P7-S2, §6 · US-CERT-03, docs/02 §7.16
test('a stranger who has never heard of the app reads what the code is for, and finds out what this place is', async ({
  page,
}) => {
  const { student, teacher } = await createHolder()
  const certificate = await certify(student, teacher)
  await open(page, '/verify')
  await page.getByTestId('verify-how').click()
  const how = page.getByRole('dialog', { name: 'Как это работает' })
  await expect(how).toContainText('Введите его, чтобы увидеть, кто и когда её выдал.')
  await checkScreen(page, how)
  await how.getByRole('button', { name: 'Закрыть' }).last().click()
  await noSheet(page)
  await askFor(page, certificate.code)
  await expectAnswer(page, 'valid')
  await answer(page).getByRole('link', { name: 'Что такое Qadam?' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

// P7-S2 · US-CERT-03, N2: whoever checks may never have seen this app; their browser says which language they read
test('the answer comes in the language of whoever asks, with the name of the school in it', async ({ browser }) => {
  const { student, teacher, school } = await createHolder()
  await nameSchool(school, { name_kk: 'Ғабит Мүсірепов атындағы мектеп', name_en: 'Musrepov School' })
  const certificate = await certify(student, teacher, { hours: 2.5 })
  await issuedAt(certificate, '2026-12-05T20:30:00Z')
  const signatory = `${legalName(teacher)}, ${STAFF_TITLE}` // as the school has written it
  const answers = {
    'en-US': {
      heading: 'Certificate is valid',
      kind: 'Volunteer hours certificate',
      checked: /Checked .+, \d\d:\d\d \(Astana\)/,
      facts: {
        Holder: shortName(student),
        Hours: '2.5',
        Date: '6 December 2026',
        'Issued by': 'Musrepov School',
        'Confirmed by': signatory,
        Code: certificate.code,
      },
    },
    'kk-KZ': {
      heading: 'Сертификат жарамды',
      kind: 'Волонтерлік сағаттар үшін мадақтама',
      checked: /Тексерілді: .+, \d\d:\d\d \(Астана\)/,
      facts: {
        Кімге: shortName(student),
        Сағат: '2,5',
        Күні: '2026 ж. 6 желтоқсан',
        Берген: 'Ғабит Мүсірепов атындағы мектеп',
        Растаған: signatory,
        Код: certificate.code,
      },
    },
  }
  for (const [locale, { heading, kind, checked, facts }] of Object.entries(answers)) {
    const stranger = await browser.newPage({ locale })
    await open(stranger, `/verify/${certificate.code}`)
    await expect(answer(stranger).getByRole('heading')).toHaveText(heading)
    await expect(answer(stranger)).toContainText(kind)
    await expectFacts(stranger, facts)
    await expect(answer(stranger)).toContainText(checked)
    await checkScreen(stranger, answer(stranger))
    await stranger.close()
  }
})

// P7-S1, §6 · US-CERT-01, F4.3
test('the QR on the screen and the QR on the paper lead to the check of this certificate', async ({
  page,
  browser,
}) => {
  const { student, teacher } = await createHolder()
  const certificate = await certify(student, teacher)
  const { code } = certificate
  await celebrate(page)
  await enter(page, student)
  const sheet = await openCertificate(page, certificate)
  await sheet.getByTestId('certificate-show-qr').click()
  const shown = page.getByTestId('certificate-qr')
  await expect(shown.getByRole('img', { name: 'QR-код проверки грамоты' })).toBeVisible()
  await expect(shown).toContainText('Покажи этот код: по нему откроется страница проверки.')
  await expect(shown).toContainText(code)
  await expect.poll(async () => codesIn(await shown.screenshot())).toEqual([checkUrl(code)]) // it has come to rest
  await checkScreen(page, shown)
  const paper = await readPaper(await (await page.request.get(pdfOf(certificate))).body())
  expect(paper.qr).toBe(checkUrl(code))

  const phone = await browser.newPage()
  await open(phone, new URL(paper.qr!).pathname)
  await expectAnswer(phone, 'valid')
  await expect(fact(phone, 'Код')).toContainText(code)
  await phone.close()
})

// P7-S2 · US-CERT-03, F4.3
test('a code leads to its certificate in whichever shape it is typed, pasted or opened', async ({ page }) => {
  test.slow() // a dozen shapes, each of them asks the server
  const { student, teacher } = await createHolder()
  const issued = await certify(student, teacher)
  const code = await recode(issued)
  const [, start, end] = code.split('-') as [string, string, string]
  const canonical = `/verify/${code}`
  const arrived = async () => {
    await expect(page).toHaveURL(canonical)
    await expectAnswer(page, 'valid')
    await expect(answer(page)).toContainText(issued.title)
  }

  await open(page, '/verify')
  await checkScreen(page, codeField(page))
  await codeField(page).click()
  await page.keyboard.type(`qdm${start}${end}`.toLowerCase()) // letter by letter, without the dashes
  await expect(codeField(page)).toHaveValue(code)
  await page.keyboard.press('Enter')
  await arrived()
  const shapes = {
    'small letters': code.toLowerCase(),
    'no prefix, a space': `${start} ${end}`,
    'letters for digits': `QDM-OHIK-${end}`,
    'a small L for the one': `qdm-ohlk-${end.toLowerCase()}`,
    'a Russian keyboard': `QDM-0Н1К-${end}`,
    'long dashes': ` QDM — ${start} — ${end} `,
    'the whole link': `${BASE_URL}/verify/${code}?from=mail`,
  }
  for (const [shape, typed] of Object.entries(shapes)) {
    await test.step(shape, async () => {
      await page.getByRole('link', { name: 'Проверить другой' }).click()
      await expect(page).toHaveURL('/verify')
      await hydrated(page)
      await askFor(page, typed)
      await arrived()
    })
  }

  // In the address, as somebody writes it down or a form without scripts sends it
  for (const path of [
    `/verify/${code.toLowerCase()}`,
    `/verify/${start}${end}`,
    `/verify/QDM-OHIK-${end}`,
    `/verify?code=${encodeURIComponent(`qdm ${start} ${end}`)}`,
  ]) {
    const response = await page.request.get(path, { maxRedirects: 0 })
    expect([path, response.status(), response.headers()['location']]).toEqual([path, 307, canonical])
  }
  await open(page, `/verify/qdm${start}${end}`)
  await arrived()
})

// P7-S2 · US-CERT-03, F4.3
test('a code that nobody has is said to be unknown, and only its wrong letter is typed again', async ({ page }) => {
  const { student, teacher } = await createHolder()
  const { code } = await certify(student, teacher)
  const letter = code.at(-2)!
  const wrong = `${code.slice(0, -2)}${letter === '7' ? '8' : '7'}${code.slice(-1)}`
  await open(page, '/verify')
  await askFor(page, wrong.toLowerCase())
  await expect(page).toHaveURL(`/verify/${wrong}`)
  await expectAnswer(page, 'not_found')
  await expect(codeField(page)).toHaveValue(wrong)
  await expect(answer(page)).toContainText('Код не найден. Проверьте буквы и цифры.')
  await checkScreen(page, codeField(page))
  await hydrated(page)
  // Behind the wrong letter, wherever the tap has put the cursor. The field writes the dashes itself and must not throw the
  // cursor to the end for it
  await codeField(page).click()
  for (const key of [...wrong].map(() => 'ArrowRight')) await page.keyboard.press(key)
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Backspace')
  await page.keyboard.type(letter.toLowerCase())
  await expect(codeField(page)).toHaveValue(code)
  await page.getByTestId('verify-submit').click()
  await expect(page).toHaveURL(`/verify/${code}`)
  await expectAnswer(page, 'valid')
})

// P7-S2 · N6, N9: docs/01 lets everybody sign as they like, and the check of a certificate says «Имя Ф.» all the same
test('a student who hides the name from strangers: the check says «Имя Ф.» and nothing that leads to their works', async ({
  page,
}) => {
  const { student, teacher } = await createHolder()
  await signAs(student, 'anonymous')
  const work = await addWork(student, teacher, { author_display: 'anonymous' })
  const certificate = await certify(student, teacher)

  await open(page, `/explore/works/${work.id}`)
  await expect(page.getByTestId('public-work-author')).toHaveText('Автор скрыт')
  const shown = await (await page.request.get(`/explore/works/${work.id}`)).text()
  expectNothingOf(shown, [...secretsOf(student), student.firstName, certificate.code])

  await check(page, certificate, 'valid')
  await expect(fact(page, 'Кому')).toHaveText(`Кому${shortName(student)}`)
  const source = await (await page.request.get(`/verify/${certificate.code}`)).text()
  expectNothingOf(source, [...secretsOf(student), work.id, work.title])
})

// P7-S2, §8 · N9
test('no name, no title and no code gets into a tab, a preview, the address of another page or the statistics', async ({
  page,
  browser,
}) => {
  test.slow() // three people, one after another
  const { student, teacher, deputy, school } = await createHolder()
  const certificate = await certify(student, teacher)
  const other = await certify(student, teacher)
  await revokeAs(deputy, other)
  const words = [certificate.title, other.title, student.firstName, student.lastName, student.pseudonym]
  const codes = [certificate.code, other.code]
  const seen = { tabs: new Set<string>(), addresses: new Set<string>(), previews: new Set<string>() }
  const watch = (theirs: Page) =>
    theirs.on('request', (request) => seen.addresses.add(decodeURIComponent(request.url())))
  const look = async (theirs: Page) => {
    seen.tabs.add(await theirs.title())
    const preview = theirs.locator('meta[property^="og:"], meta[name^="twitter:"], meta[name="description"]')
    for (const text of await preview.evaluateAll((all) => all.map((one) => one.getAttribute('content') ?? '')))
      seen.previews.add(text)
  }

  watch(page)
  await celebrate(page)
  await enter(page, student)
  const sheet = await openCertificate(page, certificate)
  await look(page)
  await sheet.getByTestId('certificate-show-qr').click()
  await expect(page.getByTestId('certificate-qr-code')).toBeVisible()
  await open(page, '/notifications')
  await expect(notified(page, certificate.title)).toBeVisible()
  await look(page)

  const staff = await browser.newPage()
  watch(staff)
  await enter(staff, deputy)
  const details = await openStudent(staff, student)
  await expect(certificateIn(details, certificate)).toBeVisible()
  await look(staff)
  await choose(staff, certificateIn(details, certificate), 'Открыть проверку')
  await expect(staff).toHaveURL(`/verify/${certificate.code}`)
  await expectAnswer(staff, 'valid')
  await look(staff)
  await staff.close()

  const stranger = await browser.newPage()
  watch(stranger)
  for (const [one, status] of [
    [certificate, 'valid'],
    [other, 'revoked'],
    [{ code: 'QDM-ZZZZ-ZZZZ' }, 'not_found'],
  ] as const) {
    await check(stranger, one, status)
    await look(stranger)
    expect(await stranger.title()).toBe('Проверка сертификата · Qadam')
  }
  await stranger.close()

  expect(seen.tabs.size).toBeGreaterThan(3) // «Грамоты», «Уведомления», the students of the school and the check
  expect(seen.previews.size).toBeGreaterThan(0)
  for (const text of [...seen.tabs, ...seen.previews]) expectNothingOf(text, [...words, ...codes])
  for (const address of seen.addresses) expectNothingOf(address, words)
  const withCode = [...seen.addresses].filter((address) => codes.some((code) => address.includes(code)))
  expect(withCode).toContain(`${BASE_URL}/verify/${certificate.code}`)
  // The two addresses that a certificate has
  for (const address of withCode)
    expect(new URL(address).pathname).toMatch(/^\/(verify\/[^/]+|api\/certificates\/[^/]+\/pdf)$/)
  const checks = async () => (await countedFor(school)).filter(({ event }) => event === 'certificate_verified')
  await expect.poll(checks).toEqual([asked('valid', 'school')]) // written after the answer
  expectNothingOf(JSON.stringify(await countedFor(school)), [...words, ...codes, student.id])
})

// What the school does -------------------------------------------------------------------------------------------

// P7-S6, P7-S2, P7-S1 · US-CERT-04, F4.3, N-19
test('a certificate that the school takes back is over everywhere: the check, the file and the sheet of the student', async ({
  page,
  browser,
}) => {
  test.slow() // two people and a stranger
  const { student, teacher, deputy } = await createHolder()
  const certificate = await certify(student, teacher)
  const { code, title } = certificate
  const theirs = await openAs(browser, student, CERTIFICATES)
  const sheet = await openCertificate(theirs, certificate)
  expect((await theirs.request.get(pdfOf(certificate))).status()).toBe(200)
  expect(await keptPdfs(student, certificate)).toEqual(['ru.pdf'])

  await enter(page, deputy)
  const row = certificateIn(await openStudent(page, student), certificate)
  await expect(row).toHaveAttribute('data-status', 'issued')
  await choose(page, row, 'Отозвать грамоту')
  const question = page.getByTestId('certificate-revoke-sheet')
  await expect(question).toContainText('Проверка покажет «Сертификат отозван». Ученик получит уведомление.')
  await expect(question).toContainText(`${legalName(student)} · ${code}`)
  await checkScreen(page, question)
  await question.getByTestId('certificate-revoke-confirm').click()
  await expect(question.getByTestId('certificate-reason')).toHaveAttribute('aria-invalid', 'true') // no reason, no answer
  expect(await stateOf(certificate)).toMatchObject({ status: 'issued' })
  const reason = `Ученика не было на акции ${uniqueWord()}`
  await question.getByTestId('certificate-reason').fill(reason)
  await question.getByTestId('certificate-revoke-confirm').click()
  await expect(told(page, 'Грамота отозвана')).toBeVisible()
  await expect(row).toHaveAttribute('data-status', 'revoked')
  await expect(row).toContainText('Отозван')
  const { revoked_at, ...state } = await stateOf(certificate)
  expect(state).toMatchObject({ status: 'revoked', revoked_by: deputy.id, revoke_reason: reason, pdf_path: null })

  const stranger = await browser.newPage()
  await check(stranger, certificate, 'revoked')
  await expect(answer(stranger)).toContainText(`Отозван ${dateOf(revoked_at!)}`)
  await expectFacts(stranger, { Код: code })
  await checkScreen(stranger, answer(stranger))
  const source = await (await stranger.request.get(`/verify/${code}`)).text()
  expectNothingOf(source, [...secretsOf(student), student.firstName, title, reason])
  await stranger.close()

  // The sheet has stood open all the time: the next tap finds it out
  await sheet.getByTestId('certificate-pdf').click()
  await expect(sheet).toContainText('Сертификат отозван')
  await expect(sheet).toContainText('Эта грамота больше не действует. О причине можно спросить в школе.')
  for (const button of ['certificate-pdf', 'certificate-copy-link', 'certificate-show-qr'])
    await expect(sheet.getByTestId(button)).toHaveCount(0)
  expect((await theirs.request.get(pdfOf(certificate))).status()).toBe(410)
  await expect.poll(() => keptPdfs(student, certificate)).toEqual([])
  await open(theirs, '/notifications')
  await expect(notified(theirs, `Грамота «${title}» отозвана.`)).toHaveCount(1)
  await theirs.close()
})

// P7-S6 · US-CERT-04
test('a certificate that was taken back by mistake is valid again, with the code that is on the paper', async ({
  page,
  browser,
}) => {
  test.slow() // the deputy head, a stranger and the student
  const { student, teacher, deputy } = await createHolder()
  const certificate = await certify(student, teacher)
  await revokeAs(deputy, certificate)
  await check(page, certificate, 'revoked')

  const staff = await openAs(browser, deputy, '/teacher')
  const row = certificateIn(await openStudent(staff, student), certificate)
  await choose(staff, row, 'Восстановить')
  const question = staff.getByTestId('certificate-reinstate-sheet')
  await expect(question).toContainText('Проверка снова покажет «Сертификат действителен».')
  await expect(question).toContainText(certificate.title)
  await checkScreen(staff, question)
  await question.getByTestId('certificate-reinstate-confirm').click()
  await expect(told(staff, 'Грамота снова действительна')).toBeVisible()
  await expect(row).toHaveAttribute('data-status', 'issued')
  await staff.close()
  expect(await stateOf(certificate)).toMatchObject({ status: 'issued', revoked_at: null, revoke_reason: null })

  await check(page, certificate, 'valid')
  await expect(fact(page, 'Кому')).toContainText(shortName(student))
  await celebrate(page)
  await enter(page, student)
  const sheet = await openCertificate(page, certificate)
  await expect(sheet).toContainText('Действителен')
  const response = await page.request.get(pdfOf(certificate))
  expect(response.status()).toBe(200)
  expect((await readPaper(await response.body())).words).toContain(certificate.code)
})

const MENU = ['Открыть проверку', 'Исправить грамоту', 'Отозвать грамоту']

// P7-S6 · US-CERT-04 · G9: certificate and account stay in step, whichever way the school takes
test('taken back, then the hours corrected: the old paper stays revoked, and the student gets one with the new hours', async ({
  page,
  browser,
}) => {
  test.slow() // the school, a stranger and the student
  const { student, teacher, deputy } = await createHolder()
  const old = await certify(student, teacher)
  await enter(page, deputy)
  await open(page, `/teacher/initiatives/${old.action.id}`)
  const row = attendanceOf(page, old.signup)
  await openMenu(page, row)
  await page.getByRole('menuitem', { name: 'Отозвать грамоту' }).click()
  await page.getByTestId('certificate-reason').fill('Часы указаны неверно')
  await page.getByTestId('certificate-revoke-confirm').click()
  await noSheet(page)
  await expect(row).toContainText('Грамота отозвана')

  const revoked = ['Открыть проверку', 'Изменить часы', 'Исправить грамоту', 'Восстановить']
  await expect(await openMenu(page, row)).toHaveText(revoked)
  await page.getByRole('menuitem', { name: 'Изменить часы' }).click()
  const hours = page.getByTestId('attendance-hours-sheet')
  await expect(hours).toContainText('Отозванная грамота не изменится.')
  await hours.getByTestId('attendance-hours-value').fill('1')
  await hours.getByTestId('attendance-hours-reason').fill('Был один час')
  await hours.getByTestId('attendance-hours-save').click()
  await noSheet(page)
  await expect(row).toContainText('+1 ч')
  // The paper says 3 hours: it must not become valid beside an account that holds one
  await expect(await openMenu(page, row)).toHaveText(revoked.slice(0, 3))
  await page.getByRole('menuitem', { name: 'Исправить грамоту' }).click()
  const form = page.getByTestId('certificate-reissue-sheet')
  await expect(form).toContainText('Эта грамота останется отозванной, ученик получит новую с новым кодом.')
  await expect(form.getByTestId('certificate-hours')).toHaveValue('1')
  await checkScreen(page, form)
  await form.getByTestId('certificate-reason').fill('Был один час')
  await form.getByTestId('certificate-reissue-confirm').click()
  await expect(told(page, 'Новая грамота: ')).toBeVisible()
  await noSheet(page)
  await expect(row).not.toContainText('Грамота отозвана')
  await expect(await openMenu(page, row)).toHaveText(MENU)

  const both = await certificatesOf(student)
  expect(both.map(({ status, hours }) => [status, hours])).toEqual([
    ['revoked', 3],
    ['issued', 1],
  ])
  expect((await bookedFor(student)).map((entry) => entry.hours)).toEqual([3, -2]) // nothing twice
  const stranger = await browser.newPage()
  await check(stranger, old, 'revoked')
  await check(stranger, { code: both[1]!.code }, 'valid')
  await expect(fact(stranger, 'Часы')).toHaveText('Часы1')
  await stranger.close()
})

// P7-S6 · US-CERT-04, F4.3, N-19
test('wrong hours: the old code is revoked, the school and the student read that it was replaced, and only the new one counts', async ({
  page,
  browser,
}) => {
  test.slow() // the school, a stranger and the student
  const { student, teacher, deputy } = await createHolder()
  const old = await certify(student, teacher)
  await enter(page, deputy)
  await open(page, `/teacher/initiatives/${old.action.id}`)
  const row = attendanceOf(page, old.signup)
  // «Изменить часы» would change the account behind the back of a valid certificate
  await expect(await openMenu(page, row)).toHaveText(MENU)
  await page.getByRole('menuitem', { name: 'Исправить грамоту' }).click()
  const form = page.getByTestId('certificate-reissue-sheet')
  await expect(form).toContainText('Старая грамота будет отозвана, ученик получит новую с новым кодом.')
  await expect(form).toContainText(/Исправить можно до \d{1,2} \S+/)
  await expect(form.getByTestId('certificate-hours')).toHaveValue('3')
  await checkScreen(page, form)
  const reason = `Помогал дольше ${uniqueWord()}`
  await form.getByTestId('certificate-reason').fill(reason)
  await form.getByTestId('certificate-reissue-confirm').click()
  await expect(form).toContainText('Измените часы или название.')
  await form.getByTestId('certificate-hours').fill('4.5')
  await form.getByTestId('certificate-reissue-confirm').click()
  const news = told(page, 'Новая грамота: ')
  await expect(news).toBeVisible()
  const code = /QDM-\w{4}-\w{4}/.exec((await news.textContent())!)![0]
  await noSheet(page)
  await expect(row).toContainText('+4,5 ч') // the list knows it without being opened again

  expect(await certificatesOf(student)).toEqual([
    { code: old.code, kind: 'volunteer_hours', status: 'revoked', title: old.title, hours: 3, issued_by: teacher.id },
    { code, kind: 'volunteer_hours', status: 'issued', title: old.title, hours: 4.5, issued_by: deputy.id },
  ])
  expect(await bookedFor(student)).toEqual([
    { hours: 3, kind: 'initiative', note: null },
    { hours: 1.5, kind: 'adjustment', note: `certificate ${code}: ${reason}` },
  ])
  const { data: signup } = await service.from('initiative_signups').select('hours').eq('id', old.signup).single()
  expect(signup).toEqual({ hours: 4.5 })

  // The school reads which one took its place; it cannot come back beside it
  const details = await openStudent(page, student)
  await expect(certificateIn(details, { code })).toHaveAttribute('data-status', 'issued')
  await expect(certificateIn(details, old)).toContainText('Заменена новой')
  await expect(await openMenu(page, certificateIn(details, old))).toHaveText(['Открыть проверку'])

  const stranger = await browser.newPage()
  await check(stranger, old, 'revoked')
  await expect(answer(stranger)).not.toContainText(reason)
  await check(stranger, { code }, 'valid')
  await expect(fact(stranger, 'Часы')).toHaveText('Часы4,5')
  await expect(fact(stranger, 'Кому')).toContainText(shortName(student))
  await stranger.close()

  const theirs = await openAs(browser, student, '/notifications')
  await expect(notified(theirs, `Грамоту «${old.title}» исправили: старая отозвана, у новой другой код.`)).toHaveCount(
    1,
  )
  expect((await theirs.request.get(pdfOf(old))).status()).toBe(410)
  const paper = await readPaper(await (await theirs.request.get(pdfOf({ code }))).body())
  expect(paper.words).toContain(`за 4,5 часа волонтёрской работы в акции «${old.title}»`)
  expect(paper.qr).toBe(checkUrl(code))
  await theirs.close()
})

// P7-S6 · US-CERT-04
test('after seven days a certificate is not corrected any more, not even in a form that was opened before', async ({
  page,
}) => {
  const { student, teacher, deputy } = await createHolder()
  const certificate = await certify(student, teacher)
  await issuedAt(certificate, daysAgo(6.9))
  await enter(page, deputy)
  await open(page, `/teacher/initiatives/${certificate.action.id}`)
  const row = attendanceOf(page, certificate.signup)
  await choose(page, row, 'Исправить грамоту')
  const form = page.getByTestId('certificate-reissue-sheet')
  await form.getByTestId('certificate-hours').fill('4')
  await form.getByTestId('certificate-reason').fill('Помогал дольше')
  await issuedAt(certificate, daysAgo(7.1)) // the form stood open for some hours
  await form.getByTestId('certificate-reissue-confirm').click()
  await expect(told(page, 'Исправлять грамоту можно в течение 7 дней после выдачи.')).toBeVisible()
  expect(await certificatesOf(student)).toMatchObject([{ code: certificate.code, status: 'issued', hours: 3 }])
  expect(await bookedFor(student)).toEqual([{ hours: 3, kind: 'initiative', note: null }])

  await page.reload()
  await hydrated(page)
  await expect(await openMenu(page, row)).toHaveText(['Открыть проверку', 'Отозвать грамоту'])
})

// P7-S5 · US-CERT-06, F4.1, N-20
test('a teacher gives an award: the student finds it among the certificates, and everybody can check it', async ({
  page,
  browser,
}) => {
  test.slow() // the teacher, the student and a stranger
  const { student, teacher, school } = await createHolder()
  const newcomer = await join(school, { waits: true })
  const title = `За лучший доклад ${uniqueWord()}`
  const addresses: string[] = []
  page.on('request', (request) => addresses.push(decodeURIComponent(request.url())))
  await enter(page, teacher)
  await open(page, '/teacher')
  await page.getByTestId('award-open').click()
  const form = page.getByTestId('award-sheet')
  const give = form.getByTestId('award-submit')
  const search = form.getByTestId('award-student')
  await expect(form.getByTestId('award-mine')).toContainText('Вы ещё не выдавали наград.')
  await checkScreen(page, form)
  await give.click()
  await expect(form).toContainText('Ученик не выбран.')
  await expect(form).toContainText('От 3 до 200 символов.')

  await search.fill(newcomer.lastName) // not confirmed by the school yet
  await expect(form).toContainText('Никого не нашли.')
  await search.fill(student.lastName)
  const found = form.locator(`[data-testid="award-option"][data-id="${student.id}"]`)
  await found.getByRole('button').click()
  await expect(form.getByTestId('award-chosen')).toContainText(legalName(student))
  await form.getByTestId('award-title').fill(title)
  await give.dblclick() // an impatient finger
  const news = told(page, 'Награда выдана: ')
  await expect(news).toBeVisible()
  const [award, ...others] = await certificatesOf(student)
  expect(others).toEqual([])
  expect(award).toMatchObject({ kind: 'award', status: 'issued', title, hours: null, issued_by: teacher.id })
  const { code } = award!
  await expect(news).toContainText(code)
  // The title still stands there for the next one. The same student once more is the same tap, for the server too
  await search.fill(student.lastName)
  await found.getByRole('button').click()
  await give.click()
  await expect(form.getByTestId('award-chosen')).toHaveCount(0) // the answer is there
  expect(await certificatesOf(student)).toEqual([award])
  const mine = certificateIn(form.getByTestId('award-mine'), award!)
  await expect(mine).toContainText(legalName(student))
  await expect(await openMenu(page, mine)).toHaveText(['Открыть проверку', 'Отозвать грамоту']) // hers to take back
  for (const address of addresses) expectNothingOf(address, [student.lastName, newcomer.lastName, title])

  expect(await newsOf(student)).toEqual(['certificate.issued'])
  const theirs = await openAs(browser, student, '/notifications')
  await expect(notified(theirs, `Новая грамота: «${title}».`)).toHaveCount(1)
  const sheet = await openCertificate(theirs, award!)
  await expect(sheet.getByRole('heading', { name: 'Награда' })).toBeVisible()
  const name = await schoolNameOf(school)
  const paper = await readPaper(await (await theirs.request.get(pdfOf(award!))).body())
  expect(paper.words).toContain(
    `${name} Грамота Награждается ${legalName(student)} ${title} Дата выдачи: ${today()} Подтверждено: ${name}`,
  )
  await theirs.close()

  const stranger = await browser.newPage()
  await check(stranger, award!, 'valid')
  await expectFacts(stranger, {
    Кому: shortName(student),
    Дата: today(),
    Выдала: name,
    Подтверждение: `${legalName(teacher)}, ${STAFF_TITLE}`,
    Код: code,
  })
  await stranger.close()
})

// P7-S6 · US-CERT-04: whoever has issued it may take it back; to give it back is a matter of the deputy head
test('a teacher takes back an award that went to the wrong student, and cannot bring it back alone', async ({
  page,
}) => {
  const { student, teacher } = await createHolder()
  const award = await giveAward(teacher, student, `За лучший доклад ${uniqueWord()}`)
  await enter(page, teacher)
  await open(page, '/teacher')
  await page.getByTestId('award-open').click()
  const mine = certificateIn(page.getByTestId('award-mine'), award)
  await choose(page, mine, 'Отозвать грамоту')
  const question = page.getByTestId('certificate-revoke-sheet')
  await expect(question).toContainText(award.title)
  await question.getByTestId('certificate-reason').fill('Другой ученик')
  await question.getByTestId('certificate-revoke-confirm').click()
  await expect(told(page, 'Грамота отозвана')).toBeVisible()
  await expect(mine).toHaveAttribute('data-status', 'revoked')
  await expect(await openMenu(page, mine)).toHaveText(['Открыть проверку'])
  expect(await stateOf(award)).toMatchObject({ status: 'revoked', revoked_by: teacher.id })
  expect(await newsOf(student)).toEqual(['certificate.issued', 'certificate.revoked'])
  await check(page, award, 'revoked')
})

// §9.6 step 6 · N9: the list of an action belongs to its curator and to the heads of the school
test('a colleague finds no names and no certificates in the list of somebody else, also after it is confirmed', async ({
  page,
}) => {
  const { student, teacher, school } = await createHolder()
  const colleague = await join(school, { role: 'teacher' })
  const certificate = await certify(student, teacher)
  await enter(page, colleague)
  await open(page, `/teacher/initiatives/${certificate.action.id}`)
  await expect(page.getByTestId('attendance-not-curator')).toBeVisible()
  await expect(page.getByTestId('certificate-menu')).toHaveCount(0)
  const source = await (await page.request.get(`/teacher/initiatives/${certificate.action.id}`)).text()
  expectNothingOf(source, [student.lastName, student.id, certificate.code])
})

// P7-S5, P7-S6 · US-CERT-04, US-CERT-06: the deputy head gives an award where the student is, and corrects it there
test('a slip in the title of an award, and a surname that has changed since: the new certificate has both right', async ({
  page,
  browser,
}) => {
  test.slow() // twice through the list of the students, then a stranger
  const { student, deputy } = await createHolder()
  const word = uniqueWord()
  await enter(page, deputy)
  await openStudent(page, student)
  await page.getByTestId('student-sheet').getByTestId('award-open').click()
  const form = page.getByTestId('award-sheet')
  await expect(form).toContainText(legalName(student))
  await checkScreen(page, form)
  await form.getByTestId('award-title').fill(`За победу в алимпиаде ${word}`)
  await form.getByTestId('award-submit').click()
  await expect(told(page, 'Награда выдана: ')).toBeVisible()
  const [wrong] = await certificatesOf(student)

  const renamed = await rename(student, student.firstName, `Новая${student.lastName}`)
  const details = await openStudent(page, renamed)
  await choose(page, certificateIn(details, wrong!), 'Исправить грамоту')
  const correction = page.getByTestId('certificate-reissue-sheet')
  await expect(correction.getByTestId('certificate-new-name')).toHaveText(
    `Имя в профиле изменилось. На новой грамоте будет: ${legalName(renamed)}.`,
  )
  await expect(correction.getByTestId('certificate-hours')).toHaveCount(0) // an award has none
  const title = `За победу в олимпиаде ${word}`
  await correction.getByTestId('certificate-title').fill(title)
  await correction.getByTestId('certificate-reason').fill('Опечатка в названии')
  await correction.getByTestId('certificate-reissue-confirm').click()
  await expect(told(page, 'Новая грамота: ')).toBeVisible()
  const [old, corrected] = await certificatesOf(student)
  expect(old).toEqual({ ...wrong, status: 'revoked' })
  expect(corrected).toMatchObject({ kind: 'award', status: 'issued', title, hours: null })
  await expect(certificateIn(details, old!)).toContainText('Заменена новой')

  const stranger = await browser.newPage()
  await check(stranger, old!, 'revoked')
  await check(stranger, corrected!, 'valid')
  await expect(answer(stranger)).toContainText(title)
  await expect(fact(stranger, 'Кому')).toHaveText(`Кому${shortName(renamed)}`)
  await stranger.close()
  const paper = await readPaper(await (await page.request.get(pdfOf(corrected!))).body())
  expect(paper.words).toContain(`Награждается ${legalName(renamed)} ${title} Дата выдачи`)
})

// The committee ---------------------------------------------------------------------------------------------------

// P7-S2 · J-11, ROLE4, F4.3, N9
test('a committee checks a certificate without leaving the portfolio, and hears when it was taken back meanwhile', async ({
  page,
  browser,
}) => {
  test.slow() // two devices and two checks
  const { student, teacher, deputy, school } = await createHolder()
  await setOpen(student, true)
  const [first, second] = [await certify(student, teacher), await certify(student, teacher, { hours: 1 })]
  const officer = await createOfficer()
  const began = new Date()
  await enter(page, officer)
  await open(page, '/verify')
  await expect(page.getByTestId('verify-recent')).toContainText('Проверок пока не было.')
  await open(page, `/committee/students/${student.id}`)
  const buttonOf = ({ title }: Certificate) => page.getByRole('button', { name: `Проверить грамоту «${title}»` })
  await expect(page.getByTestId('committee-verify')).toHaveCount(2)
  await buttonOf(first).click()
  const sheet = page.getByTestId('verify-sheet')
  await expectAnswer(sheet, 'valid')
  await expectFacts(sheet, {
    Кому: shortName(student),
    Часы: '3',
    Дата: today(),
    Выдала: await schoolNameOf(school),
    Подтверждение: `${legalName(teacher)}, ${STAFF_TITLE}`,
    Код: first.code,
  })
  await checkScreen(page, sheet)
  await sheet.getByRole('button', { name: 'Закрыть' }).click()
  await noSheet(page)

  await revokeAs(deputy, second)
  await buttonOf(second).click() // the page still shows it as valid
  await expectAnswer(sheet, 'revoked')
  await expect(sheet).not.toContainText(second.title)
  await sheet.getByRole('button', { name: 'Закрыть' }).click()
  await noSheet(page)

  // The last one first, on this device only
  await open(page, '/verify')
  const recent = page.getByTestId('verify-recent')
  await expect(recent.getByRole('listitem')).toHaveCount(2)
  await expect(recent.getByRole('listitem').nth(0)).toContainText(second.code)
  await expect(recent.getByRole('listitem').nth(0)).toContainText('Отозван')
  await expect(recent.getByRole('listitem').nth(1)).toContainText(first.code)
  await expect(recent.getByRole('listitem').nth(1)).toContainText('Действителен')
  await expect(recent).toContainText('Список хранится только на этом устройстве.')
  await checkScreen(page, recent)
  const elsewhere = await openAs(browser, officer, '/verify')
  await expect(elsewhere.getByTestId('verify-recent')).toContainText('Проверок пока не было.')
  await elsewhere.close()

  await expect.poll(() => statisticsSince(began)).toContainEqual(asked('valid', 'committee'))
  await expect.poll(() => statisticsSince(began)).toContainEqual(asked('revoked', 'committee'))
})

// P7-S2 · N9: whoever deletes their account takes the certificates with them
test('a certificate that its owner has withdrawn says so, and no longer whose it was', async ({ page }) => {
  const { student } = await createHolder()
  const { code, title } = await addCertificate(student, {
    status: 'revoked',
    revoke_reason: 'owner_request',
    snapshot: { recipient_short: shortName(student) },
  })
  await check(page, { code }, 'revoked')
  await expect(answer(page)).toContainText('Отозван по запросу владельца')
  await checkScreen(page, answer(page))
  const source = await (await page.request.get(`/verify/${code}`)).text()
  expectNothingOf(source, [...secretsOf(student), student.firstName, title])
})

// §9.3, §9.4 · J-05: what the pilot school will be shown; nothing is written
test('with the seed, the certificate of Аружан says «Аружан С.» and not «Сейткали»', async ({ page }) => {
  const seeds = await clientFor(account('aru@binom.test'))
  const { data } = await seeds.from('certificates').select('code').eq('title', 'Сбор макулатуры').single()
  await check(page, data!, 'valid')
  await expect(answer(page)).toContainText('Сбор макулатуры')
  await expect(fact(page, 'Кому')).toHaveText('КомуАружан С.')
  await expect(page.locator('body')).not.toContainText('Сейткали')
  expectNothingOf(await (await page.request.get(`/verify/${data!.code}`)).text(), ['Сейткали', 'aru@binom.test'])
})
