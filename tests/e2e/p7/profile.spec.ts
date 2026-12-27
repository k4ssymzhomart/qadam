import { expect, test, type Page } from '@playwright/test'
import { addSignup, createAction } from '../fixtures/actions'
import { addReviewed, createOfficer, dropCommittee, kept, setOpen, trustStudents } from '../fixtures/committee'
import { addHours, createSchool, join } from '../fixtures/moderation'
import { checkScreen, createFinal, createTeam, eventsOf, finishHackathon } from '../fixtures/results'
import { dropGuests, joinBinom, takePart } from '../fixtures/search'
import { signIn, signInAs } from '../fixtures/sign-in'
import { hydrated, pick } from '../helpers'

// P7-S13 and P7-S14 · G3, N9: what a student has earned, on /me: the medals, their one celebration, and the card to share.
// Every student is new; whoever needs the name of a school is a guest of the seeded one, for as long as the test runs.
test.afterEach(async () => {
  await dropGuests()
  await dropCommittee() // the schools of the tests as well
})

/** The medals come last on the page, and only with them the celebration */
const openMe = async (page: Page, path = '/me') => {
  await page.goto(path)
  await hydrated(page)
  await expect(page.getByTestId('medals')).toBeAttached()
}
/** In the order of the page (docs/01 §9.3) */
const MEDALS = [
  'firstStep',
  'hours10',
  'hours25',
  'hours50',
  'hours100',
  'sent',
  'reviewed',
  'inTeam',
  'hackathon',
  'firstCertificate',
] as const
type Medal = (typeof MEDALS)[number]
const medal = (page: Page, key: Medal) => page.locator(`[data-testid="medal"][data-key="${key}"]`)
/** The medals in colour, by their names in the code; the other ones are there too, and faint. */
const expectMedals = async (page: Page, ...earned: Medal[]) => {
  const all = page.getByTestId('medal')
  await expect(all).toHaveCount(MEDALS.length)
  const seen = await all.evaluateAll((items) =>
    items.map((item) => [item.getAttribute('data-key')!, item.getAttribute('data-earned')!]),
  )
  expect(seen).toEqual(MEDALS.map((key) => [key, String(earned.includes(key))]))
}
const celebration = (page: Page) => page.getByTestId('medal-celebration')
const openCard = async (page: Page) => {
  await page.getByTestId('share-open').click()
  const sheet = page.getByTestId('share-sheet')
  await expect(sheet.getByTestId('share-preview')).toHaveAttribute('data-ready', 'true')
  return sheet
}
/** The celebration comes a moment after the medals and would take this tap: whoever can open the card has none. */
const expectNoCelebration = async (page: Page) => {
  await openCard(page)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('share-sheet')).toHaveCount(0)
  await expect(celebration(page)).toHaveCount(0)
}

// P7-S13 · US-ENG-02: signing up, joining and trying count for nothing
test('whoever has nothing confirmed yet sees ten medals ahead, which one comes next, and no celebration', async ({
  page,
}) => {
  const school = await createSchool()
  const [teacher, student] = await Promise.all([join(school, { role: 'teacher' }), join(school)])
  await addSignup(await createAction({ school_id: school, teacher }), student)
  await createTeam(student) // nobody has joined it
  await signIn(page, student)
  await openMe(page)
  await expectMedals(page)
  await expect(medal(page, 'firstStep')).toContainText('Следующая: Первый шаг')
  await expect(medal(page, 'hours10')).toContainText('10 часов, ещё впереди') // colour alone would not say it
  await expect(page.getByTestId('me-medals')).toContainText('Медали видишь только ты.')
  await checkScreen(page, page.getByTestId('medals'))
  await expectNoCelebration(page)
})

// P7-S13 · «one celebration per device, however much is new»
test('new medals are celebrated together, once on a device, and the card is offered there', async ({
  page,
  browser,
}) => {
  const school = await createSchool()
  const [teacher, student, mate] = await Promise.all([join(school, { role: 'teacher' }), join(school), join(school)])
  await takePart(student, teacher)
  await addHours(student, 9)
  await signIn(page, student)
  await openMe(page)
  await expect(celebration(page)).toContainText('Новые медали!')
  await expect(celebration(page)).toContainText('Первый шаг, 10 часов, Первая грамота')
  await checkScreen(page, celebration(page))
  await celebration(page).getByRole('button', { name: 'Поделиться карточкой' }).click()
  await expect(page.getByTestId('share-preview')).toHaveAttribute('data-ready', 'true')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('share-sheet')).toHaveCount(0)
  await expect(celebration(page)).toHaveCount(0)
  await expectMedals(page, 'firstStep', 'hours10', 'firstCertificate')
  await expect(medal(page, 'hours25')).toContainText('Следующая: 25 часов')
  await checkScreen(page, page.getByTestId('medals'))

  // Next time only what is new since then
  await createTeam(mate, student)
  await openMe(page)
  await expect(celebration(page)).toContainText('Новая медаль!')
  await expect(celebration(page)).toContainText('В команде')
  await expect(celebration(page)).not.toContainText('Первый шаг')
  await celebration(page).getByRole('button', { name: 'Продолжить' }).click()
  await openMe(page)
  await expectMedals(page, 'firstStep', 'hours10', 'inTeam', 'firstCertificate')
  await expectNoCelebration(page)

  // Another device has celebrated nothing yet
  const phone = await signInAs(browser, student, '/me')
  await expect(celebration(phone)).toContainText('Первый шаг, 10 часов, В команде, Первая грамота')
  await phone.close()
})

// P7-S13, N9: the device remembers medals, not people
test('the next student on the same device gets a celebration of their own', async ({ page }) => {
  const school = await createSchool()
  const [teacher, first, second] = await Promise.all([join(school, { role: 'teacher' }), join(school), join(school)])
  await takePart(first, teacher)
  await takePart(second, teacher)
  await signIn(page, first)
  await openMe(page)
  await celebration(page).getByRole('button', { name: 'Продолжить' }).click()
  await page.getByTestId('settings-sign-out').click()
  await expect(page).not.toHaveURL(/\/me/)
  await signIn(page, second)
  await openMe(page)
  await expect(celebration(page)).toContainText('Первый шаг, Первая грамота')
})

// P7-S13: news lead to a sheet of this page, `/me?sheet=…`
test('a student who comes for a sheet reads that first, and the medals wait for the next visit', async ({ page }) => {
  const school = await createSchool()
  const [teacher, student] = await Promise.all([join(school, { role: 'teacher' }), join(school, { grade: 11 })])
  await takePart(student, teacher)
  await signIn(page, student)
  await openMe(page, '/me?sheet=profile-views')
  const views = page.getByRole('dialog', { name: 'Кто смотрел мой профиль' })
  await expect(views).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(views).toBeHidden()
  // The sheet leaves the address too. A `goto` before that cuts it off, and in WebKit Next then loads this page over the new one
  await expect(page).toHaveURL(/\/me$/)
  await expectNoCelebration(page)
  await openMe(page)
  await expect(celebration(page)).toContainText('Первый шаг, Первая грамота')
})

// P7-S13 · docs/01 §9.3: a medal is what the confirmed facts say
test('a hackathon, a reviewed work, a team and a certificate each bring their medal, to everybody in the team', async ({
  page,
  browser,
}) => {
  const { teacher, hackathon, teams } = await createFinal([{ people: 2 }])
  const [lead, mate] = teams[0].members
  expect(await finishHackathon(teacher, hackathon, teams[0])).toBe(4)
  await addReviewed(lead, teacher)
  await signIn(page, lead)
  await openMe(page)
  await expect(celebration(page)).toContainText('Отправлено, Проверено, В команде, Хакатон, Первая грамота')
  await expectMedals(page, 'sent', 'reviewed', 'inTeam', 'hackathon', 'firstCertificate')
  // The other member has sent it with the lead, and the reviewed work is not theirs
  const theirs = await signInAs(browser, mate!, '/me')
  await expect(celebration(theirs)).toBeVisible()
  await expectMedals(theirs, 'sent', 'inTeam', 'hackathon', 'firstCertificate')
  await theirs.close()
})

// P7-S13, N9 · ROLE4: «never for a teacher, a committee or a public page»
test('the medals and the card belong to the student alone: no teacher and no committee sees them', async ({
  page,
  browser,
}) => {
  const school = await createSchool()
  await trustStudents(school)
  const [teacher, student, officer] = await Promise.all([
    join(school, { role: 'teacher' }),
    join(school, { grade: 11 }),
    createOfficer(),
  ])
  await takePart(student, teacher)
  await setOpen(student, true)
  await signIn(page, officer)
  await page.goto(`/committee/students/${student.id}`)
  await expect(page.getByTestId('portfolio')).toContainText('Грамот')
  const theirs = await signInAs(browser, teacher, '/me')
  await expect(theirs.getByTestId('me-rows')).toBeVisible()
  for (const reader of [page, theirs]) {
    await expect(reader.getByText('Медали')).toHaveCount(0)
    await expect(reader.getByTestId('medal')).toHaveCount(0)
    await expect(reader.getByTestId('share-open')).toHaveCount(0)
    await expect(celebration(reader)).toHaveCount(0)
  }
  await theirs.close()
})

// «Поделиться карточкой» -----------------------------------------------------------------------------------------------

type Drawn = { text: string }
type Shared = { files: { name: string; type: string; width: number; height: number }[]; answer: string }
declare global {
  interface Window {
    drawn: Drawn
    shared: Shared
  }
}
/** Everything that is written on the picture now, letter by letter; a new drawing begins with its ground. */
const readDrawing = (page: Page) =>
  page.addInitScript(() => {
    window.drawn = { text: '' }
    const { fillRect, fillText } = CanvasRenderingContext2D.prototype
    CanvasRenderingContext2D.prototype.fillRect = function (...at) {
      window.drawn.text = ''
      fillRect.apply(this, at)
    }
    CanvasRenderingContext2D.prototype.fillText = function (letter, ...at) {
      window.drawn.text += letter
      fillText.call(this, letter, ...at)
    }
  })
/** Without the spaces: at the end of a line none is written. */
const drawn = (page: Page) => page.evaluate(() => window.drawn.text.replaceAll(/\s/g, ''))
const tight = (words: string) => words.replaceAll(/\s/g, '')

/** How the phone answers `navigator.share`; `null`: a browser that cannot share files, as on most computers. */
const sharing = (page: Page, answer: 'done' | null) =>
  page.addInitScript((answer) => {
    const define = (name: 'share' | 'canShare', value: unknown) =>
      Object.defineProperty(navigator, name, { value, configurable: true })
    window.shared = { files: [], answer: answer ?? '' }
    define('canShare', answer === null ? undefined : () => true)
    define('share', async ({ files }: { files: File[] }) => {
      const { width, height } = await createImageBitmap(files[0]!)
      window.shared.files.push(...files.map(({ name, type }) => ({ name, type, width, height })))
      if (window.shared.answer !== 'done') throw new DOMException('no', window.shared.answer)
    })
  }, answer)

const sizeOf = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)]

// P7-S14 · N9: a first name and numbers; the school only when the student asks for it
test('the card holds the first name and the numbers, the school only on request, and is saved in both formats', async ({
  page,
}) => {
  const teacher = await joinBinom({ role: 'teacher' })
  const student = await joinBinom({ grade: 11 })
  await takePart(student, teacher)
  await addHours(student, 21)
  await readDrawing(page)
  await sharing(page, null)
  await signIn(page, student)
  await openMe(page)
  await celebration(page).getByRole('button', { name: 'Продолжить' }).click()
  const sheet = await openCard(page)
  const words = [student.firstName, '24 часа волонтёрства.', 'Часы', 'Акции', 'Работы', 'Грамоты']
  const picture = sheet.getByRole('img', { name: /^Предпросмотр карточки: / })
  for (const word of words) {
    await expect(picture).toHaveAccessibleName(new RegExp(word))
    expect(await drawn(page)).toContain(tight(word))
  }
  await expect(sheet).toContainText('На карточке имя и числа. Фамилии и класса нет.')
  await checkScreen(page, sheet)
  const school = (await sheet.getByTestId('share-school').locator('xpath=ancestor::label').innerText())
    .replace('Показать школу', '')
    .trim()
  expect(school.length).toBeGreaterThan(3)
  for (const secret of [student.lastName, student.pseudonym, '11 класс', school])
    expect(await drawn(page)).not.toContain(tight(secret))

  const story = await kept(page, () => sheet.getByTestId('share-send').click())
  expect([story.name, ...sizeOf(story.bytes)]).toEqual(['qadam-story.png', 1080, 1920])
  await expect(sheet).toContainText('Карточка сохранена')

  await sheet.getByTestId('share-school').click()
  await pick(sheet.getByTestId('share-post'))
  await expect(picture).toHaveAccessibleName(new RegExp(school.replaceAll(/[()[\].]/g, '\\$&')))
  await expect(sheet.getByTestId('share-preview')).toHaveAttribute('data-ready', 'true')
  expect(await drawn(page)).toContain(tight(school))
  expect(await drawn(page)).not.toContain(student.lastName)
  const post = await kept(page, () => sheet.getByTestId('share-send').click())
  expect([post.name, ...sizeOf(post.bytes)]).toEqual(['qadam-post.png', 1080, 1080])
})

// P7-S14, N9 · docs/01 §9.4: the count knows the format and the way, and nobody's name
test('on a phone the card goes to the apps, a closed list means no, and when sharing fails the picture is saved', async ({
  page,
}) => {
  const school = await createSchool()
  const student = await join(school)
  await sharing(page, 'done')
  await signIn(page, student)
  await openMe(page)
  const sheet = await openCard(page)
  await expect(sheet.getByRole('img')).toHaveAccessibleName(/Мои первые шаги в волонтёрстве\./)
  await expect(sheet.getByTestId('share-send')).toHaveText('Поделиться')
  await sheet.getByTestId('share-send').click()
  const cards = () => page.evaluate(() => window.shared.files)
  const story = { name: 'qadam-story.png', type: 'image/png', width: 1080, height: 1920 }
  await expect.poll(cards).toEqual([story])
  /** What the statistics know of it. With every event: the classes 9–11, the language and the kind of the device. */
  const events = async () =>
    (await eventsOf(school, 'share_card_created')).map(({ role, props }) => {
      const { format, channel, ...about } = props as Record<string, unknown>
      return [role, format, channel, Object.keys(about).sort().join()].join(' ')
    })
  const event = (channel: string) => `student story ${channel} grade_band,locale,platform,standalone`
  await expect.poll(events).toEqual([event('native_share')])

  // The list of apps was closed again: nothing is saved behind the student's back
  await page.evaluate(() => (window.shared.answer = 'AbortError'))
  await sheet.getByTestId('share-send').click()
  await expect.poll(cards).toHaveLength(2)
  await expect(sheet.getByTestId('share-send')).toBeEnabled()
  await expect(sheet).not.toContainText('Карточка сохранена')

  await page.evaluate(() => (window.shared.answer = 'NotAllowedError'))
  const saved = await kept(page, () => sheet.getByTestId('share-send').click())
  expect(saved.name).toBe('qadam-story.png')
  await expect(sheet).toContainText('Карточка сохранена')
  await expect.poll(events).toEqual([event('native_share'), event('download')])
})

// docs/02 §5.4.1 · a phone has no Esc, and a button below the edge of a small screen is as good as none
test('the actions of the card stand in sight on every phone, also on its side, and one of them closes it', async ({
  page,
}) => {
  const student = await joinBinom() // with a school to show the sheet is at its longest
  await sharing(page, 'done')
  await signIn(page, student)
  for (const [width, height] of [
    [390, 844],
    [320, 640],
    [844, 390],
  ] as const) {
    await page.setViewportSize({ width, height })
    await openMe(page) // at every size: an open page in WebKit goes on measuring by its old window
    const sheet = await openCard(page)
    await checkScreen(page, sheet)
    for (const action of ['share-send', 'share-download', 'share-close'])
      await expect(sheet.getByTestId(action), `${action}, ${width} × ${height}`).toBeInViewport({ ratio: 1 })
    await expect(sheet.getByTestId('share-close')).toHaveText('Закрыть')
    await sheet.getByTestId('share-close').click()
    await expect(sheet).toHaveCount(0)
    await expect(page.getByTestId('share-open').getByRole('button')).toBeFocused()
  }
})
