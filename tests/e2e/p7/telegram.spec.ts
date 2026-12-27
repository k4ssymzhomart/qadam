import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createAction, uniqueWord } from '../fixtures/actions'
import { giveCoupon } from '../fixtures/campaigns'
import { createOfficer } from '../fixtures/committee'
import { codesOn, createNewcomer, dropLaunch, openHall } from '../fixtures/launch'
import { createSchool, join, type Member } from '../fixtures/moderation'
import { enter } from '../fixtures/scan'
import {
  BOT,
  callWebhook,
  choiceOf,
  endLink,
  linkOf,
  linkTelegram,
  message,
  needsBot,
  newTelegram,
  standInForTelegram,
  START_LINK,
  startLinking,
  startWith,
  toldTo,
  useUpLinks,
  write,
} from '../fixtures/telegram'
import { account, clientFor, SCHOOL_CODE, service, type TestUser } from '../fixtures/users'
import { hydrated, overflows, pick, smallTargets, squeezed } from '../helpers'

// P7 §9.3 · F6.1, F6.2, F6.3, F5.2, L6: how somebody links their Telegram, what goes there, and how it ends. The bot of these
// tests exists nowhere: what it would say is a matter of tests/unit/telegram.
test.beforeEach(({ request }) => needsBot(request))
test.afterEach(({ context }) => dropLaunch(context))

const open = async (page: Page, path: string) => {
  await page.goto(path)
  await hydrated(page)
}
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
const checkScreen = async (page: Page) => {
  await still(page)
  expect(await overflows(page)).toEqual([])
  expect(await smallTargets(page)).toEqual([])
  expect(await squeezed(page)).toEqual([])
  const { violations } = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
  const serious = violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')
  expect(serious.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(' | ')}`)).toEqual([])
}

const connect = (page: Page) => page.getByTestId('settings-telegram-connect')
const status = (page: Page) => page.getByTestId('settings-telegram-status')
const sheet = (page: Page) => page.getByTestId('tg-link-sheet')
const toBot = (page: Page) => page.getByTestId('tg-open')
const toast = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })
/** Once the link is there */
const linkOn = async (page: Page) => {
  await expect(toBot(page)).toHaveAttribute('href', START_LINK)
  return (await toBot(page).getAttribute('href'))!
}

const newStudent = async () => join(await createSchool())
const studentAndTeacher = async () => {
  const school = await createSchool()
  const [student, teacher] = await Promise.all([join(school), join(school, { role: 'teacher' })])
  return { student, teacher }
}
/** «Выдать награду»: the student hears about a certificate. */
const award = async (teacher: Member, student: Member) => {
  const gift = { p_user_id: student.id, p_title: `Награда ${uniqueWord()}` }
  const { error } = await (await clientFor(teacher)).rpc('issue_award_certificate', gift)
  if (error) throw error
}
/** «Записаться»: the student hears that the place is theirs. */
const signUp = async (student: Member, teacher: Member) => {
  const { id } = await createAction({ school_id: student.school, teacher })
  const { error } = await (await clientFor(student)).rpc('join_initiative', { p_initiative_id: id })
  if (error) throw error
}

// Linking ----------------------------------------------------------------------------------------------------------

// F6.1, P7-S7 · the advice of the bot leads to this address
test('«Связать Telegram» opens the bot, and the settings find out by themselves', async ({
  page,
  context,
  isMobile,
}) => {
  const student = await newStudent()
  const visits = await standInForTelegram(context)
  await enter(page, student)
  await open(page, '/me/settings?section=notifications')
  await expect(connect(page)).toBeInViewport()
  await connect(page).click()
  const link = await linkOn(page)
  await expect(sheet(page)).toContainText('Открой Telegram и нажми «Start». Ссылка действует 10 минут.')
  const qr = page.getByTestId('tg-link-qr')
  if (isMobile) {
    await expect.poll(() => visits).toEqual([link]) // a phone goes there with the tap itself
    await expect(qr).toBeHidden()
  } else {
    await expect(async () => expect(await codesOn(qr)).toEqual([link])).toPass() // a phone beside this screen
    expect(visits).toEqual([])
  }
  await checkScreen(page)

  const { username } = await linkTelegram(student)
  await expect(status(page)).toBeVisible({ timeout: 5_000 }) // §9.3
  await expect(status(page)).toContainText('Telegram связан')
  await expect(status(page)).toContainText(`Связан: @${username}`)
  await expect(toast(page, 'Telegram связан')).toBeVisible()
  await expect(sheet(page)).toHaveCount(0)
  await expect(connect(page)).toHaveCount(0)
  await checkScreen(page)
})

// F6.1, L6
test('«Start» links the account that has asked for the link, and works once', async ({ page, context, request }) => {
  const student = await newStudent()
  await standInForTelegram(context)
  await enter(page, student)
  await open(page, '/me/settings')
  await connect(page).click()
  const start = startWith(await linkOn(page))
  const telegram = newTelegram()
  await write(request, telegram, start)
  await expect(status(page)).toContainText(`Связан: @${telegram.username}`)
  const linked = { ...telegram, chat: telegram.id, blocked: false }
  expect(await linkOf(student)).toEqual(linked)

  await write(request, newTelegram(), start) // somebody has found the link in the history of this browser
  expect(await linkOf(student)).toEqual(linked)
})

// §9.3, N9 · everybody knows the address of the webhook
test('nobody but Telegram can link an account', async ({ request }) => {
  const student = await newStudent()
  const telegram = newTelegram()
  const start = await startLinking(student)
  for (const secret of [null, '', 'e2e', 'e2e-secret1', 'E2E-SECRET', 'undefined'])
    expect(await callWebhook(request, message(telegram, start), secret), `the secret ${secret}`).toEqual({
      status: 401,
    })
  expect(await linkOf(student)).toBeNull()

  await write(request, telegram, start) // the same words from Telegram
  expect(await linkOf(student)).toMatchObject(telegram)
})

type Place = {
  /** Somebody without a link stands in front of the button. */
  come: (page: Page) => Promise<Pick<TestUser, 'id'>>
  button: string
  says: string
  /** Once Telegram is linked */
  then: (page: Page) => Promise<void>
}
const noButton = async (page: Page) => expect(page.getByTestId('tg-link-button')).toHaveCount(0)
const PLACES: Record<string, Place> = {
  // docs/02 §7.30
  'the notifications': {
    come: async (page) => {
      const student = await newStudent()
      await enter(page, student)
      await open(page, '/notifications')
      await expect(page.getByTestId('telegram-promo')).toContainText('Получай уведомления в Telegram')
      return student
    },
    button: 'tg-link-button',
    says: 'Открой Telegram и нажми «Start».',
    then: async (page) => expect(page.getByTestId('telegram-promo')).toHaveCount(0),
  },
  // F6.3 · the bot shows the same code after /qr
  'the QR of a student': {
    come: async (page) => {
      const student = await newStudent()
      await enter(page, student)
      await open(page, '/me/qr')
      return student
    },
    button: 'me-qr-telegram',
    says: 'Открой Telegram и нажми «Start».',
    then: async (page) => {
      await expect(page.getByTestId('me-qr-telegram')).toHaveAttribute('href', BOT)
      await expect(page.getByText('В чате с ботом отправь /qr.')).toBeVisible()
    },
  },
  // L2, P7-S9
  'the coupon': {
    come: async (page) => {
      const { campaign, student } = await openHall()
      await giveCoupon(campaign, student)
      await enter(page, student)
      await open(page, '/me/coupon')
      return student
    },
    button: 'tg-link-button',
    says: 'Открой Telegram и нажми «Start».',
    then: async (page) => {
      // The button asks the bot for the coupon now. This bot brings nothing, and the page says so.
      await page.getByTestId('tg-link-button').click()
      await expect(toast(page, 'Telegram сейчас недоступен. Попробуйте позже.')).toBeVisible()
      await expect(sheet(page)).toHaveCount(0)
    },
  },
  'the last step of the sign-up': {
    come: async (page) => {
      const newcomer = await createNewcomer()
      await enter(page, newcomer)
      await open(page, '/onboarding?role=student')
      const next = page.getByTestId('onb-next')
      await page.getByTestId('onb-first-name').fill('Айгерим')
      await page.getByTestId('onb-last-name').fill('Тестова')
      await page.getByTestId('onb-consent').check()
      await next.click()
      await page.getByTestId('onb-school-code').fill(SCHOOL_CODE)
      await next.click()
      await pick(page.getByTestId('onb-grade-10'))
      await next.click()
      await page.getByTestId('onb-interest-ecology').click()
      await next.click()
      for (const step of [5, 6]) {
        await expect(page.getByTestId(`onb-step-${step}`)).toBeVisible()
        await next.click()
      }
      await expect(page.getByTestId('onb-done')).toBeVisible()
      return newcomer
    },
    button: 'tg-link-button',
    says: 'Открой Telegram и нажми «Start».',
    then: async (page) => {
      await noButton(page)
      await expect(page.getByTestId('onb-open-feed')).toBeVisible()
    },
  },
  // P2-S9 · the decision of the school reaches them soonest there
  'the page of a teacher who waits for the school': {
    come: async (page) => {
      const teacher = await join(await createSchool(), { role: 'teacher', waits: true })
      await enter(page, teacher)
      await open(page, '/teacher')
      await expect(page.getByTestId('teacher-pending')).toBeVisible()
      return teacher
    },
    button: 'tg-link-button',
    says: 'Откройте Telegram и нажмите «Start».',
    then: async (page) => {
      await noButton(page)
      await expect(page.getByTestId('teacher-browse')).toHaveAttribute('data-variant', 'ink')
    },
  },
}

// F6.1, F6.3, P7-S7
for (const [place, { come, button, says, then }] of Object.entries(PLACES))
  test(`linking starts from ${place} as well`, async ({ page, context }) => {
    await standInForTelegram(context)
    const person = await come(page)
    await checkScreen(page)
    await page.getByTestId(button).click()
    await linkOn(page)
    await expect(sheet(page)).toContainText(says)
    await linkTelegram(person)
    await expect(toast(page, 'Telegram связан')).toBeVisible()
    await expect(sheet(page)).toHaveCount(0)
    await then(page)
    await checkScreen(page)
  })

// docs/02 §5.4.5 · «Открыть ленту» is the only button of this page, and there is nothing to scroll: the message stands under it
test('the message about it leaves the way into the app free', async ({ page, context }) => {
  await standInForTelegram(context)
  const newcomer = await PLACES['the last step of the sign-up']!.come(page)
  await page.getByTestId('tg-link-button').click()
  await linkOn(page)
  await linkTelegram(newcomer)
  await expect(sheet(page)).toHaveCount(0)
  await expect(toast(page, 'Telegram связан')).toBeVisible()
  await page.getByTestId('onb-open-feed').click({ timeout: 2_000 })
  await expect(page).toHaveURL(/\/home$/)
})

// P7-S7 · a new link would make the first one worthless, and it may lie open in Telegram already
test('the sheet can be closed: it is the same link afterwards, and the page goes on waiting', async ({
  page,
  context,
}) => {
  const student = await newStudent()
  await standInForTelegram(context)
  await enter(page, student)
  await open(page, '/me/settings')
  await connect(page).click()
  const link = await linkOn(page)
  const close = sheet(page).getByRole('button', { name: 'Закрыть' }).last()
  await close.click()
  await expect(sheet(page)).toHaveCount(0)
  await connect(page).click()
  expect(await linkOn(page)).toBe(link)
  await close.click()
  await expect(sheet(page)).toHaveCount(0)
  await linkTelegram(student)
  await expect(status(page)).toBeVisible()
})

// F6.1 · the way to Telegram and back is where a phone loses the network
test('without a network the tap says so, and a page that waits finds out later', async ({ page, context }) => {
  const student = await newStudent()
  await standInForTelegram(context)
  await enter(page, student)
  await open(page, '/me/settings')
  const offline = page.getByTestId('offline-banner')
  await context.setOffline(true)
  await expect(offline).toHaveText('Нет сети')
  await connect(page).click()
  await expect(toast(page, 'Нет сети — попробуйте, когда связь вернётся.')).toBeVisible()
  await expect(sheet(page)).toHaveCount(0)

  await context.setOffline(false)
  await expect(offline).toBeEmpty()
  await connect(page).click()
  await linkOn(page)
  const lost = page.waitForEvent('requestfailed')
  await context.setOffline(true)
  await lost
  await linkTelegram(student)
  await context.setOffline(false)
  await expect(status(page)).toBeVisible()
})

// Links that lead nowhere ------------------------------------------------------------------------------------------

// P7-S7, docs/01 US-TG-01
test('after ten minutes the page says that the link has run out, and gives another one', async ({ page, context }) => {
  const student = await newStudent()
  await standInForTelegram(context)
  await page.clock.install()
  await enter(page, student)
  await open(page, '/me/settings')
  await connect(page).click()
  const old = await linkOn(page)
  await page.clock.fastForward('10:01')
  await expect(sheet(page)).toContainText('Ссылка больше не действует. Нажми «Связать Telegram» ещё раз.')
  await expect(toBot(page)).toHaveCount(0)
  await expect(page.getByTestId('tg-link-qr')).toHaveCount(0)
  await checkScreen(page)

  await page.getByTestId('tg-start-again').click()
  expect(await linkOn(page)).not.toBe(old)
  await expect(sheet(page)).toContainText('Ссылка действует 10 минут.')
  await linkTelegram(student)
  await expect(status(page)).toBeVisible()
})

test('a link that has run out links nobody', async ({ request }) => {
  const student = await newStudent()
  const start = await startLinking(student)
  await endLink(student)
  const telegram = newTelegram()
  await write(request, telegram, start)
  expect(await linkOf(student)).toBeNull()

  await write(request, telegram, await startLinking(student))
  expect(await linkOf(student)).toMatchObject(telegram)
})

// L6
test('a Telegram belongs to one account only', async ({ request }) => {
  const school = await createSchool()
  const [student, classmate] = await Promise.all([join(school), join(school)])
  const telegram = await linkTelegram(classmate)
  await write(request, telegram, await startLinking(student))
  expect(await linkOf(student)).toBeNull()
  expect(await linkOf(classmate)).toMatchObject(telegram)

  await write(request, telegram, '/unlink') // the classmate lets it go
  await write(request, telegram, await startLinking(student))
  expect(await linkOf(student)).toMatchObject(telegram)
})

// P7 §5.5 · five links in ten minutes
test('whoever asks for too many links is told so, and the last one still works', async ({ page, context, request }) => {
  const student = await newStudent()
  await standInForTelegram(context)
  await enter(page, student)
  await open(page, '/me/settings')
  const start = await useUpLinks(student)
  await connect(page).click()
  await expect(sheet(page).getByTestId('sheet-message')).toHaveText(
    'Слишком много попыток. Подождите немного и попробуйте снова.',
  )
  await expect(toBot(page)).toHaveCount(0)
  await checkScreen(page)

  const telegram = newTelegram()
  await write(request, telegram, start)
  expect(await linkOf(student)).toMatchObject(telegram)
})

// What goes there --------------------------------------------------------------------------------------------------

const GROUPS = ['forYou', 'mySignups', 'reminders', 'reviews', 'teams', 'certificates', 'digest']
const main = (page: Page) => page.getByTestId('settings-telegram-master')
const group = (page: Page, name: string) => page.getByTestId(`settings-notif-${name}`)
/** Every switch below the main one, with what it says */
const groupsOn = (page: Page) =>
  page
    .locator('[data-testid^="settings-notif-"]')
    .evaluateAll((all) =>
      Object.fromEntries(
        all.map((one) => [
          one.getAttribute('data-testid')!.replace('settings-notif-', ''),
          `${one.getAttribute('aria-checked') === 'true' ? 'on' : 'off'}${(one as HTMLButtonElement).disabled ? ', rests' : ''}`,
        ]),
      ),
    )
const all = (state: string) => Object.fromEntries(GROUPS.map((name) => [name, state]))

// F6.2, F5.2, P7-S10
test('whoever switches off one group still hears about everything else', async ({ page }) => {
  const { student, teacher } = await studentAndTeacher()
  await linkTelegram(student)
  await enter(page, student)
  await open(page, '/me/settings')
  expect(await groupsOn(page)).toEqual(all('on'))
  await group(page, 'certificates').click()
  await expect(toast(page, 'Сохранено')).toBeVisible()
  const muted = ['certificate.issued', 'certificate.revoked']
  expect(await choiceOf(student)).toEqual({ telegram: true, telegram_muted: muted })
  await open(page, '/me/settings')
  expect(await groupsOn(page)).toEqual({ ...all('on'), certificates: 'off' })

  await award(teacher, student)
  await signUp(student, teacher)
  const news = [
    ['certificate.issued', 'skipped'],
    ['signup.registered', 'pending'],
  ]
  expect(await toldTo(student)).toEqual(news)
  await open(page, '/notifications') // here is everything
  await expect(page.getByTestId('notification-item').filter({ visible: true })).toHaveCount(news.length)

  await open(page, '/me/settings')
  await group(page, 'certificates').click()
  await expect(toast(page, 'Сохранено')).toBeVisible()
  expect(await choiceOf(student)).toEqual({ telegram: true, telegram_muted: [] })
  await award(teacher, student)
  expect(await toldTo(student)).toEqual([...news, ['certificate.issued', 'pending']])
})

// F6.2, P7-S10
test('«Присылать в Telegram» stops everything at once, and remembers the groups', async ({ page }) => {
  const { student, teacher } = await studentAndTeacher()
  await linkTelegram(student)
  await enter(page, student)
  await open(page, '/me/settings')
  await group(page, 'digest').click()
  await expect(group(page, 'digest')).toHaveAttribute('aria-checked', 'false')
  await main(page).click()
  await expect(main(page)).toHaveAttribute('aria-checked', 'false')
  await expect.poll(() => choiceOf(student)).toEqual({ telegram: false, telegram_muted: ['digest.weekly'] })
  expect(await groupsOn(page)).toEqual({ ...all('on, rests'), digest: 'off, rests' })
  await checkScreen(page)
  await award(teacher, student)
  await signUp(student, teacher)

  await open(page, '/me/settings')
  await main(page).click()
  await expect(toast(page, 'Сохранено')).toBeVisible()
  expect(await groupsOn(page)).toEqual({ ...all('on'), digest: 'off' })
  expect(await choiceOf(student)).toEqual({ telegram: true, telegram_muted: ['digest.weekly'] })
  await award(teacher, student)
  expect(await toldTo(student)).toEqual([
    ['certificate.issued', 'skipped'],
    ['signup.registered', 'skipped'],
    ['certificate.issued', 'pending'],
  ])
})

// P7-S10, ROLE2 to ROLE4
test('everybody has the switches of their own role', async ({ page }) => {
  const school = await createSchool()
  const [teacher, deputy, officer] = await Promise.all([
    join(school, { role: 'teacher' }),
    join(school, { role: 'school_admin' }),
    createOfficer(),
  ])
  for (const { person, groups } of [
    { person: teacher, groups: { staffDigest: 'on' } },
    { person: deputy, groups: { staffDigest: 'on' } },
    { person: officer, groups: {} },
    { person: account('admin@qadam.test'), groups: {} },
  ]) {
    await enter(page, person)
    await open(page, '/me/settings')
    await expect(main(page)).toBeVisible()
    expect(await groupsOn(page), person.email).toEqual(groups)
  }
})

// F6.2, docs/01 US-TG-04
test('whoever has stopped the bot reads so, and one word to it is enough to hear from it again', async ({
  page,
  request,
}) => {
  const { student, teacher } = await studentAndTeacher()
  const telegram = await linkTelegram(student, { blocked: true })
  await enter(page, student)
  await open(page, '/me/settings')
  const notice = page.getByTestId('settings-telegram-blocked')
  await expect(notice).toHaveText(
    'Бот в Telegram заблокирован: сообщения не приходят. Отвяжи Telegram и свяжи его снова.',
  )
  await checkScreen(page)
  await award(teacher, student)
  expect(await toldTo(student)).toEqual([['certificate.issued', 'skipped']])
  await open(page, '/notifications')
  await expect(page.getByTestId('notification-item').filter({ visible: true })).toHaveCount(1)

  await write(request, telegram, '/start') // what Telegram sends for «Перезапустить»
  expect(await linkOf(student)).toMatchObject({ ...telegram, blocked: false })
  await open(page, '/me/settings')
  await expect(status(page)).toBeVisible()
  await expect(notice).toHaveCount(0)
  await signUp(student, teacher)
  expect((await toldTo(student)).at(-1)).toEqual(['signup.registered', 'pending'])
})

// F6.1, P7-S10 · the advice of that notice
test('«Отвяжи Telegram и свяжи его снова» helps, without leaving the page', async ({ page, context, request }) => {
  const { student, teacher } = await studentAndTeacher()
  const telegram = await linkTelegram(student, { blocked: true })
  await standInForTelegram(context)
  await enter(page, student)
  await open(page, '/me/settings')
  await page.getByTestId('settings-telegram-unlink').click()
  await page.getByTestId('confirm-sheet-confirm').click()
  await connect(page).click()
  await write(request, telegram, startWith(await linkOn(page)))
  await expect(status(page)).toContainText(`Связан: @${telegram.username}`)
  await expect(page.getByTestId('settings-telegram-blocked')).toHaveCount(0)
  expect(await linkOf(student)).toMatchObject({ ...telegram, blocked: false })
  await award(teacher, student)
  expect((await toldTo(student)).at(-1)).toEqual(['certificate.issued', 'pending'])
})

// P7 §5.8 · docs/01 §12.2, event 26
test('a button of the bot leads into the app, is counted once and leaves no mark in the address', async ({ page }) => {
  const student = await newStudent()
  await enter(page, student)
  const clean = /\/me\/certificates$/
  await page.goto('/me/certificates?src=tg&nk=certificate.issued')
  await expect(page).toHaveURL(clean)
  const opened = async () => {
    const { data, error } = await service
      .from('analytics_events')
      .select('props')
      .eq('event', 'notification_opened')
      .eq('school_id', student.school)
    if (error) throw error
    return data.map(({ props }) => props)
  }
  const once = [expect.objectContaining({ channel: 'telegram', type: 'certificate.issued' })]
  await expect.poll(opened).toEqual(once)
  await page.reload()
  await hydrated(page)
  await expect(page).toHaveURL(clean)
  expect(await opened()).toEqual(once)
})

// The end of it ----------------------------------------------------------------------------------------------------

// F6.1, P7-S7
test('«Отвязать» asks first, and then the messages stay in the app', async ({ page }) => {
  const { student, teacher } = await studentAndTeacher()
  await linkTelegram(student)
  await enter(page, student)
  await open(page, '/me/settings')
  const unlink = page.getByTestId('settings-telegram-unlink')
  const question = page.getByRole('dialog')
  await unlink.click()
  await expect(question).toContainText('Отвязать Telegram?')
  await expect(question).toContainText('Уведомления останутся в приложении.')
  await checkScreen(page)
  await page.getByTestId('confirm-sheet-cancel').click()
  await expect(question).toHaveCount(0)
  expect(await linkOf(student)).not.toBeNull()

  await unlink.click()
  await page.getByTestId('confirm-sheet-confirm').click()
  await expect(toast(page, 'Telegram отвязан')).toBeVisible()
  await expect(connect(page)).toBeVisible()
  await expect(status(page)).toHaveCount(0)
  expect(await linkOf(student)).toBeNull()
  await award(teacher, student)
  expect(await toldTo(student)).toEqual([['certificate.issued', 'skipped']])
})

// F6.1 · both ways
test('/unlink in the bot is enough, and a page that was open all the time agrees', async ({ page, request }) => {
  const student = await newStudent()
  const telegram = await linkTelegram(student)
  await enter(page, student)
  await open(page, '/me/settings')
  await expect(status(page)).toBeVisible()
  await write(request, telegram, '/unlink')
  expect(await linkOf(student)).toBeNull()

  await page.getByTestId('settings-telegram-unlink').click()
  await page.getByTestId('confirm-sheet-confirm').click()
  await expect(toast(page, 'Telegram отвязан')).toBeVisible()
  await expect(connect(page)).toBeVisible()
})
