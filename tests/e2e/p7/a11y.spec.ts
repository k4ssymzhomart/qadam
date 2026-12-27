import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'
import { certify, createHolder, dropCertificates } from '../fixtures/certificates'
import { addReviewed, createOfficer, setOpen, star } from '../fixtures/committee'
import { open, seededCodes, still, tellLikeAru } from '../fixtures/critical'
import { createSchool, join } from '../fixtures/moderation'
import { enter } from '../fixtures/scan'
import { account } from '../fixtures/users'
import { BASE_URL, overflows, smallTargets, squeezed } from '../helpers'

// P7-S18 · US-QA-02, D7, N1, N3: every page that §9.3 names, for people who cannot see it well, hear it read out, tap with
// one thumb or have no mouse. The seeded people only look. Two pages remember that somebody has looked, so the people there
// are made for the test: a portfolio names the officer to its student, and an opened list of notices counts as read.
test.afterEach(dropCertificates)

const LANGUAGES = ['ru', 'kk', 'en'] as const
const WORK = '50000000-0000-4000-a000-00000000000'
const ACTION = '/20000000-0000-4000-a000-000000000006'
const HACKATHON = '/hackathons/40000000-0000-4000-a000-000000000001'
/** Portal, verify, Home, feed, builder, scanner and review: the pages that P7-S18 names one by one */
const BY_KEYS = ['/', '/verify', '/home', '/volunteer', '/projects/new', '/scan', `/teacher/reviews/${WORK}3`]

/** Two links inside the sentence of the consent on /go: they are as high as its lines, which WCAG 2.5.8 allows */
const IN_A_SENTENCE = [ru, kk, en].flatMap(({ launch: { go } }) => [`${go.terms} (`, `${go.privacy} (`])
/** Whatever keeps somebody from reading or using this page: axe, sizes, and words that do not fit. */
const faultsOf = async (page: Page) => {
  await still(page)
  const small = (await smallTargets(page)).filter((target) => !IN_A_SENTENCE.some((link) => target.startsWith(link)))
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .exclude('nextjs-portal') // the badge of `next dev`
    .analyze()
  return [
    ...violations
      .filter(({ impact }) => impact === 'serious' || impact === 'critical')
      .map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(' | ')}`),
    ...small.map((target) => `under 44 px: ${target}`),
    ...(await overflows(page)),
    ...(await squeezed(page)),
  ]
}

/** An address, and what is there once its content has arrived. `over`: a congratulation that is read first, once on a device */
type Stop = { path: string; shows: string; over?: string }

/** In Russian in every browser, on one phone in all three languages: they differ in their words, not in their colours. */
const look = async (page: Page, { path, shows, over }: Stop, languages: readonly string[]) => {
  for (const language of languages)
    await test.step(language, async () => {
      await page.context().addCookies([{ name: 'NEXT_LOCALE', value: language, url: BASE_URL }])
      await open(page, path)
      await expect(page.locator('html')).toHaveAttribute('lang', language)
      await expect(page.getByTestId(shows).filter({ visible: true }).first()).toBeVisible()
      if (over && language === languages[0]) {
        const party = page.getByTestId(over)
        await expect(party).toBeVisible()
        expect.soft(await faultsOf(page), `${language}, the congratulation`).toEqual([])
        await party.getByRole('button').last().click()
        await expect(party).toHaveCount(0)
      }
      expect.soft(await faultsOf(page), language).toEqual([])
    })
}
const languagesOf = ({ browserName, isMobile }: { browserName: string; isMobile: boolean }) =>
  browserName === 'chromium' && isMobile ? LANGUAGES : LANGUAGES.slice(0, 1)

/**
 * Where somebody without a mouse is lost: the Tab key goes through the page once, control by control, and out of it. Each of
 * them shows that it is the one, no bar lies over it, and the way follows the page. Also names what still moves.
 */
const keyFaults = async (page: Page) => {
  await page.addStyleTag({ content: 'nextjs-portal { display: none }' })
  const way = await page.evaluateHandle(() => {
    const nameOf = (part: HTMLElement) =>
      part.dataset.testid ?? part.getAttribute('aria-label') ?? (part.textContent!.trim().slice(0, 30) || part.tagName)
    /** A field shows the focus on its box, a card on the layer over it */
    const looks = (control: HTMLElement) =>
      [control, control.parentElement!, control.parentElement!.parentElement!]
        .flatMap((part) => [undefined, '::before', '::after'].map((layer) => getComputedStyle(part, layer)))
        .map(({ outline, boxShadow }) => `${outline} ${boxShadow}`)
        .join()
    /** Of several radio buttons the chosen one, or the first: the arrows lead to the others */
    const isStop = (control: HTMLElement) => {
      if (!(control instanceof HTMLInputElement) || control.type !== 'radio') return control.tabIndex >= 0
      const group = [...document.querySelectorAll<HTMLInputElement>(`input[name="${control.name}"]`)]
      return control === (group.find(({ checked }) => checked) ?? group[0])
    }
    const controls = 'a[href], button, input, select, textarea, summary, [tabindex]'
    const expected = [...document.querySelectorAll<HTMLElement>(controls)].filter(
      (control) =>
        isStop(control) &&
        control.checkVisibility({ visibilityProperty: true }) &&
        !control.closest(':disabled, [inert]'),
    )
    const faults = [...document.querySelectorAll<HTMLElement>('body *:not(.motion-keep)')]
      .filter((part) => {
        const { animationName, animationDuration, transitionDuration } = getComputedStyle(part)
        const seconds = (times: string) => Math.max(...times.split(',').map(parseFloat))
        return seconds(transitionDuration) > 0.001 || (animationName !== 'none' && seconds(animationDuration) > 0.001)
      })
      .map((part) => `moves: ${nameOf(part)}`)
    return {
      nameOf,
      looks,
      unfocused: new Map(expected.map((stop) => [stop, looks(stop)])),
      stops: [] as HTMLElement[],
      faults,
    }
  })

  const tab = async () => {
    await page.keyboard.press('Tab')
    return page.evaluate(async ({ nameOf, looks, unfocused, stops, faults }) => {
      await new Promise(requestAnimationFrame)
      const stop = document.activeElement as HTMLElement
      if (stop === document.body) return false
      if (stops.includes(stop)) {
        faults.push(`comes back to ${nameOf(stop)} and does not leave the page`)
        return false
      }
      stops.push(stop)
      if (looks(stop) === unfocused.get(stop)) faults.push(`does not show the focus: ${nameOf(stop)}`)
      const { x, y, width, height } = stop.getBoundingClientRect()
      const onTop = document.elementFromPoint(
        Math.min(Math.max(x + width / 2, 0), innerWidth - 1),
        Math.min(Math.max(y + height / 2, 0), innerHeight - 1),
      )
      if (!stop.contains(onTop) && !onTop?.closest('label')?.contains(stop))
        faults.push(`${nameOf(stop)} is under ${onTop && nameOf(onTop as HTMLElement)}`)
      return true
    }, way)
  }
  let goesOn = true
  while (goesOn) goesOn = await tab()

  return page.evaluate(({ nameOf, unfocused, stops, faults }) => {
    const [expected, walked] = [[...unfocused.keys()], stops].map((controls) => controls.map(nameOf).join(' > '))
    if (walked !== expected) faults.push(`the way is ${walked}, the page is ${expected}`)
    /** Bars stay where they are while the page moves on, so only what lies in the same one is compared. */
    const barOf = (part: Element | null): Element | null =>
      !part || /fixed|sticky/.test(getComputedStyle(part).position) ? part : barOf(part.parentElement)
    stops.forEach((next, index) => {
      const last = stops[index - 1]
      if (!last || barOf(last) !== barOf(next)) return
      const [from, to] = [last.getBoundingClientRect(), next.getBoundingClientRect()]
      // A second column begins at the top again
      if (to.bottom <= from.top && to.left < from.right)
        faults.push(`jumps back from ${nameOf(last)} to ${nameOf(next)}`)
    })
    return faults
  }, way)
}

const SEEDED: Record<string, readonly Stop[]> = {
  guest: [
    { path: '/', shows: 'portal-headline' },
    { path: '/explore', shows: 'work-card' },
    { path: `/explore/works/${WORK}1`, shows: 'public-work' },
    { path: '/verify', shows: 'verify-code-input' },
    { path: '/verify/<code>', shows: 'verify-result' },
    { path: '/go/launch', shows: 'go-form' },
    { path: '/coupon/<token>', shows: 'coupon-info' },
    { path: '/privacy', shows: 'legal-version' },
    { path: '/login', shows: 'auth-with-password' },
    { path: '/signup', shows: 'signup-role' },
  ],
  'aru@binom.test': [
    { path: '/home', shows: 'home-cta' },
    { path: '/volunteer', shows: 'initiative-card' },
    { path: `/volunteer${ACTION}`, shows: 'volunteer-join-panel' },
    { path: '/projects', shows: 'work-card' },
    { path: '/projects/new', shows: 'builder-next' },
    { path: `/projects/${WORK}1`, shows: 'work-status' },
    { path: HACKATHON, shows: 'hackathon-actions' },
    { path: '/me', shows: 'medals', over: 'medal-celebration' },
    { path: '/me/qr', shows: 'participant-qr' },
    { path: '/me/coupon', shows: 'coupon-card' },
    { path: '/me/certificates', shows: 'certificate-card', over: 'first-certificate' },
    { path: '/me/settings', shows: 'settings-notifications' },
    { path: '/search', shows: 'search-input' },
  ],
  // before anybody is asked for the camera
  'timur@binom.test': [{ path: '/scan', shows: 'scan-attendance' }],
  'g.serikovna@binom.test': [
    { path: '/teacher', shows: 'inbox-primary' },
    { path: '/teacher/reviews', shows: 'review-queue-row' },
    { path: `/teacher/reviews/${WORK}3`, shows: 'review-status' },
    { path: `/teacher/initiatives${ACTION}`, shows: 'attendance-row' },
  ],
  'zavuch@binom.test': [{ path: '/teacher/school?view=students', shows: 'school-directory-row' }],
  'admin@qadam.test': [
    { path: '/admin', shows: 'admin-health' },
    { path: '/admin/partners', shows: 'partner-row' },
    { path: '/admin/campaigns/launch', shows: 'campaign-live-stats' },
  ],
}

for (const [who, stops] of Object.entries(SEEDED))
  test.describe(who, () => {
    for (const stop of stops)
      test(`nothing stands in the way on ${stop.path}`, async ({ page, browserName, isMobile }) => {
        const { code, token } = await seededCodes()
        const path = stop.path.replace('<code>', code).replace('<token>', token)
        if (who !== 'guest') await enter(page, account(who))
        await look(page, { ...stop, path }, languagesOf({ browserName, isMobile }))
      })

    for (const { path, shows } of stops.filter((stop) => BY_KEYS.includes(stop.path)))
      test(`${path} can be used with the keys alone, and does not move for whoever has asked for that`, async ({
        page,
        browserName,
      }) => {
        test.skip(
          browserName === 'webkit',
          'Safari passes over links and buttons unless its owner has set it otherwise',
        )
        if (who !== 'guest') await enter(page, account(who))
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await open(page, path)
        await expect(page.getByTestId(shows).filter({ visible: true }).first()).toBeVisible()
        expect(await keyFaults(page)).toEqual([])
      })
  })

test('nothing stands in the way on /notifications', async ({ page, browserName, isMobile }) => {
  const student = await join(await createSchool())
  await tellLikeAru(student)
  await enter(page, student)
  await look(page, { path: '/notifications', shows: 'notification-item' }, languagesOf({ browserName, isMobile }))
})

test.describe('committee', () => {
  const STOPS = [
    { path: '/committee', shows: 'committee-count' },
    { path: '/committee/students/<aru>', shows: 'portfolio-legal-name' },
    { path: '/committee/shortlist', shows: 'shortlist-note' },
  ]
  for (const stop of STOPS)
    test(`nothing stands in the way on ${stop.path}`, async ({ page, browserName, isMobile }) => {
      const { student, teacher } = await createHolder()
      await setOpen(student, true)
      await Promise.all([certify(student, teacher), addReviewed(student, teacher)])
      const officer = await createOfficer()
      await star(officer, [student], ['Позвонить в школу'])
      await enter(page, officer)
      const path = stop.path.replace('<aru>', student.id)
      await look(page, { ...stop, path }, languagesOf({ browserName, isMobile }))
    })
})

// P7-S18 · docs/02 §2.9: the biggest movement of the app is a congratulation (`CelebrationScreen`)
test('whoever has asked for less motion is congratulated without any', async ({ page }) => {
  const { student, teacher } = await createHolder()
  await certify(student, teacher)
  await enter(page, student)
  const party = page.getByTestId('first-certificate')
  const moving = () =>
    party.evaluate((screen) =>
      [screen, ...screen.querySelectorAll('*')]
        .map((part) => getComputedStyle(part).animationName)
        .filter((name) => name !== 'none'),
    )
  await open(page, '/me/certificates')
  await expect(party).toBeVisible()
  expect(await moving()).not.toEqual([])

  await page.evaluate(() => localStorage.clear()) // as on another phone: it is said once on each
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, '/me/certificates')
  await expect(party).toBeVisible()
  expect(await moving()).toEqual([])
})

// WCAG 2.4.7: the ring is for the keyboard. Safari draws it around whatever a dialog gives the focus to, also after a tap.
test('a sheet that is opened and closed with a finger leaves no ring, and with the keys it shows where one is', async ({
  page,
  hasTouch,
}) => {
  const { student, teacher } = await createHolder()
  await certify(student, teacher)
  await enter(page, student)
  await open(page, '/me/certificates')
  const press = (control: Locator) => (hasTouch ? control.tap() : control.click())
  const ringOf = async (control: Locator) => {
    await expect(control).toBeFocused()
    return control.evaluate((at) => at.matches(':focus-visible'))
  }
  const party = page.getByTestId('first-certificate')
  const card = page.getByTestId('certificate-card').getByRole('button')
  const text = page.getByRole('dialog').getByRole('region')
  await press(party.getByRole('button').last())
  await expect(party).toHaveCount(0)

  await press(card)
  expect(await ringOf(text)).toBe(false)
  await press(page.getByRole('dialog').getByRole('button', { name: ru.ui.close }))
  expect(await ringOf(card)).toBe(false)

  await page.keyboard.press('Enter')
  expect(await ringOf(text)).toBe(true)
  await page.keyboard.press('Escape')
  expect(await ringOf(card)).toBe(true)
})

// WCAG 2.4.1, docs/02 §5.1.7: nobody goes through the whole menu again on every page
test('whoever has no mouse passes over the menu with the first key', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari passes over links and buttons unless its owner has set it otherwise')
  await enter(page, account('aru@binom.test'))
  await open(page, '/home')
  const first = page.getByTestId('home-cta')
  await expect(first).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('skip-link')).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await expect(first).toBeFocused()
})
