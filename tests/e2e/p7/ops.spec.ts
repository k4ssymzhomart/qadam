import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { createAction, uniqueWord } from '../fixtures/actions'
import { createOfficer } from '../fixtures/committee'
import { dropLaunch } from '../fixtures/launch'
import { createSchool, join } from '../fixtures/moderation'
import { enter } from '../fixtures/scan'
import { linkTelegram } from '../fixtures/telegram'
import { account, clientFor, seeded, service } from '../fixtures/users'
import { hydrated, overflows, smallTargets, squeezed } from '../helpers'

// P7-S18, P7-S20 · §5.9, §5.10, N6, N9: what runs by itself, who learns how the service is, and what a failed page tells about
// the person in front of it.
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

const ADMIN = 'admin@qadam.test' // only looks
/** When each of the scheduled tasks has run, as the database tells the admin */
const lastRuns = async () => {
  const { data, error } = await (await seeded(ADMIN)).rpc('admin_health')
  if (error) throw error
  return (data as { jobs: Record<string, string> }).jobs
}

// The schedule -----------------------------------------------------------------------------------------------------

// P7-S18, P7 §5.9 · the addresses of vercel.json, which anybody can read
test('the scheduled tasks run for nobody who does not know the secret', async ({ page, request }) => {
  const before = await lastRuns()
  const strangers = [undefined, 'Bearer', 'Bearer ', 'Bearer undefined', 'Bearer null', 'Bearer wrong', 'wrong']
  await enter(page, account(ADMIN)) // to be the admin is not enough either
  for (const from of [request, page.request])
    for (const path of ['/api/cron/tick', '/api/cron/tick?slot=morning', '/api/cron/tick?slot=evening'])
      for (const method of ['GET', 'POST'])
        for (const authorization of strangers) {
          const answer = await from.fetch(path, { method, headers: authorization ? { authorization } : undefined })
          const said = [answer.status(), await answer.json()]
          expect(said, `${method} ${path} with ${authorization}`).toEqual([401, { ok: false }])
        }
  expect(await lastRuns()).toEqual(before)
})

// How the service is -----------------------------------------------------------------------------------------------

const card = (page: Page) => page.getByTestId('admin-health')
const TASKS = {
  keepalive: 'Поддержка базы',
  telegram_flush: 'Отправка в Telegram',
  account_deletion: 'Удаление аккаунтов',
  orphans: 'Очистка лишних файлов',
  staff_nudges: 'Напоминания учителям',
  evening: 'Вечерние напоминания',
  reminders_2h: 'Напоминания за 2 часа',
  digest: 'Воскресная подборка',
}
/** These have to run every day */
const DAILY = ['keepalive', 'account_deletion', 'orphans', 'staff_nudges', 'evening'] as const

// P7-S20 · CAP-A7
test('the admin sees what has to be done, and when each task has run', async ({ page }) => {
  const school = await createSchool()
  const [linked, stopped] = await Promise.all([join(school), join(school)])
  await Promise.all([linkTelegram(linked), linkTelegram(stopped, { blocked: true })])
  const runs = await lastRuns()
  await enter(page, account(ADMIN))
  await open(page, '/admin')
  await expect(card(page)).toHaveAttribute('data-state', /^(ok|warning)$/)
  const lines = card(page).getByTestId('admin-health-job')
  await expect(lines).toHaveCount(Object.keys(TASKS).length)
  for (const [task, name] of Object.entries(TASKS)) {
    const line = card(page).locator(`[data-task="${task}"]`)
    if (runs[task]) await expect(line).toHaveText(new RegExp(`^${name}: \\d+ \\S+, \\d\\d:\\d\\d$`))
    else await expect(line).toHaveText(`${name}: ещё не запускалась`)
  }
  // No schedule runs on this machine, so the daily ones are missed, and the card says what to do about it
  const todo = card(page).getByTestId('admin-health-todo')
  const missed = DAILY.filter((task) => !runs[task])
  if (missed.length > 0) {
    await expect(card(page)).toHaveAttribute('data-state', 'warning')
    await expect(card(page)).toContainText('Нужно проверить')
    for (const task of missed) await expect(todo).toContainText(TASKS[task])
    await expect(todo).toContainText('Проверьте расписание в Vercel.')
  }
  await expect(card(page)).toContainText('Telegram не подключён') // the token of these tests is no real one
  const number = async (line: RegExp) => Number(line.exec(await card(page).innerText())?.[1]?.replace(/\s/g, ''))
  expect(await number(/Telegram: связано ([\d\s]+),/)).toBeGreaterThanOrEqual(1)
  expect(await number(/Заблокировали бота: ([\d\s]+)/)).toBeGreaterThanOrEqual(1)
  expect(await number(/Ошибок за сутки: ([\d\s]+)/)).toBeGreaterThanOrEqual(0)
  await checkScreen(page)
})

// P7-S20, N9 · ROLE1 to ROLE4
test('nobody else learns how the service is', async ({ page, request }) => {
  const school = await createSchool()
  const people = await Promise.all([
    join(school),
    join(school, { role: 'teacher' }),
    join(school, { role: 'school_admin' }),
    createOfficer(),
  ])
  for (const person of people) {
    const { data, error } = await (await clientFor(person)).rpc('admin_health')
    expect([data, error?.code]).toEqual([null, '42501'])
    await enter(page, person)
    await page.goto('/admin')
    await expect(page.getByTestId('no-access')).toBeVisible()
    await expect(card(page)).toHaveCount(0)
    expect(await (await page.request.get('/admin')).text()).not.toContain('admin-health') // nor hidden in the page
  }
  await page.context().clearCookies()
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/)
  const guest = await request.post(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/admin_health`, {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
  })
  expect([guest.status(), (await guest.json()).code]).toEqual([401, '42501'])
})

// docs/03 §3.2 · the card of the admin is the only place
test('no address tells the state of the service', async ({ page, request }) => {
  await enter(page, account(ADMIN))
  for (const from of [request, page.request]) expect((await from.get('/api/health')).status()).toBe(404)
})

// A page that fails ------------------------------------------------------------------------------------------------

const lastEvent = async () => {
  const { data, error } = await service.from('analytics_events').select('id').order('id', { ascending: false }).limit(1)
  if (error) throw error
  return data[0]?.id ?? 0
}
/** What has been noted down about failures since then, by anybody */
const failuresSince = async (id: number) => {
  const { data, error } = await service
    .from('analytics_events')
    .select()
    .in('event', ['server_error', 'client_error'])
    .gt('id', id)
    .order('id')
  if (error) throw error
  return data.map(({ props, ...row }) => ({ ...row, props: props as Record<string, string> }))
}
const forget = async (ids: number[]) => {
  const { error } = await service.from('analytics_events').delete().in('id', ids)
  if (error) throw error
}
/** Nothing else may stand in such a row */
const nobody = { actor_key: null, role: null, school_id: null }
/** All that such a row knows of the browser */
const platformOf = ({ isMobile, browserName }: { isMobile: boolean; browserName: string }) =>
  !isMobile ? 'desktop' : browserName === 'webkit' ? 'ios' : 'android'

/** Somebody who opens an action of their school from a search */
const reader = async () => {
  const school = await createSchool()
  const [student, teacher] = await Promise.all([join(school), join(school, { role: 'teacher' })])
  const action = await createAction({ school_id: school, teacher })
  const word = uniqueWord()
  const own = [student.id, student.email, student.firstName, student.lastName, student.pseudonym]
  const secrets = [...own, teacher.id, teacher.firstName, school, action.id, action.title.split(' ')[1]!, word]
  return { student, action, path: `/volunteer/${action.id}?q=${encodeURIComponent(word)}`, secrets }
}
const failed = (page: Page) => page.locator('[data-testid="status-screen"][data-kind="error"]')

// P7-S20, §5.10 · P3 §6
test('a page that fails says so, and tells us which page it was, not whose', async ({
  page,
  isMobile,
  browserName,
}) => {
  const { student, action, path, secrets } = await reader()
  // A time that cannot be printed fails the page on the server, as a failed query would; only this school reads the action
  const broken = await service.from('initiatives').update({ ends_at: 'infinity' }).eq('id', action.id)
  if (broken.error) throw broken.error
  await enter(page, student)
  const start = await lastEvent()
  const report = page.waitForRequest((asked) => asked.method() === 'POST' && !!asked.postData()?.includes('"digest"'))
  await page.goto(path)
  await expect(failed(page)).toContainText('Что-то пошло не так.')
  await expect(failed(page).getByRole('button', { name: 'Повторить' })).toBeVisible()

  // What leaves the browser: the pattern of the address, the kind of the error and the number that Next gave it
  const told = JSON.parse((await report).postData()!)
  const [route, name] = ['/volunteer/[id]', expect.stringMatching(/^\w+$/)]
  expect(told).toEqual([{ route, name, digest: expect.stringMatching(/^\d+$/) }])
  const { digest } = told[0]
  const platform = platformOf({ isMobile, browserName })
  const since = async (event: string, of: string) =>
    (await failuresSince(start)).filter(
      ({ event: kind, props }) => kind === event && props.digest === digest && props.platform === of,
    )
  // Another browser may fail in the same way at the same moment, and its rows look like these
  await expect.poll(async () => (await since('client_error', platform)).length).toBeGreaterThan(0)
  const [client] = await since('client_error', platform)
  expect(client).toMatchObject(nobody)
  expect(client!.props).toEqual({ route, name, digest, locale: 'ru', platform })
  await expect.poll(async () => (await since('server_error', 'other')).length).toBeGreaterThan(0)
  const server = await since('server_error', 'other')
  for (const row of server) {
    expect(row).toMatchObject(nobody)
    expect(row.props).toEqual({ route, route_type: 'render', digest, platform: 'other' })
  }
  const written = JSON.stringify(await failuresSince(start))
  for (const secret of secrets) expect(written).not.toContain(secret)
  await checkScreen(page)
  await forget([client!.id, ...server.slice(0, 2).map(({ id }) => id)]) // the layout and the page fail, each for itself
})

// P7-S20, §5.10, N9 · the words of an error may hold anything
test('what an error says about somebody never leaves the browser', async ({ page, isMobile, browserName }) => {
  const { student, path, secrets } = await reader()
  await enter(page, student)
  await open(page, path)
  const start = await lastEvent()
  const sent: string[] = []
  page.on('request', (asked) => void sent.push(asked.postData() ?? ''))
  // Nobody else's error has this name
  const name = `Fault${randomUUID().replaceAll('-', '')}`
  await page.evaluate(
    ({ name, words }) => {
      const fail = () => {
        throw Object.assign(new Error(words), { name })
      }
      Object.defineProperty(navigator, 'onLine', { get: fail })
      window.dispatchEvent(new Event('online')) // the bar «Нет сети» looks now
    },
    { name, words: `${secrets.join(' ')} ${page.url()}` },
  )
  await expect(failed(page)).toContainText('Что-то пошло не так.')
  const rows = async () => (await failuresSince(start)).filter((row) => row.props.name === name)
  await expect.poll(async () => (await rows()).length).toBe(1)
  const [row] = await rows()
  const route = '/volunteer/[id]'
  expect(row).toMatchObject({ event: 'client_error', ...nobody })
  expect(row!.props).toEqual({ route, name, locale: 'ru', platform: platformOf({ isMobile, browserName }) })
  // One report has left the browser, and nothing that it has sent holds the words
  const reports = sent.filter((body) => body.includes(name)).map((body) => JSON.parse(body))
  expect(reports).toEqual([[{ route, name, digest: '$undefined' }]]) // only the server's errors have a number
  for (const secret of secrets) expect(sent.join('\n')).not.toContain(secret)
  await checkScreen(page)
  await forget([row!.id])
})
