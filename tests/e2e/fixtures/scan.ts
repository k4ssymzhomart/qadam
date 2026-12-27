// The buffet of a launch (P6 §9), on the local stack only: a campaign with its volunteers and students, the phone in a
// volunteer's hand, and what it asks the database. The campaign belongs to a school of its own (`moderation.ts`), so nobody
// in BINOM sees it, and all of it is gone after the test.
import type { Page, Route } from '@playwright/test'
import { createServerClient } from '@supabase/ssr'
import type { Database } from '../../../src/lib/supabase/types'
import { BASE_URL } from '../helpers'
import {
  createCampaign,
  dropCampaigns,
  giveCoupon,
  makeScanner,
  type Campaign,
  type CampaignOptions,
} from './campaigns'
import { createSchool, dropSchools, join } from './moderation'
import { clientFor, service, type TestUser } from './users'

type Login = Pick<TestUser, 'email' | 'password'>

// The buffet -------------------------------------------------------------------------------------------------------

/** A campaign that runs, a volunteer who may scan for it, and a student with a coupon in the hand. */
export async function openBuffet(options: CampaignOptions = {}) {
  const school = await createSchool()
  const [campaign, volunteer, student] = await Promise.all([
    createCampaign({ school_id: school, ...options }),
    join(school),
    join(school),
  ])
  const [grant, coupon] = await Promise.all([makeScanner(campaign, volunteer), giveCoupon(campaign, student)])
  return { school, campaign, volunteer, grant, student, coupon }
}

/** One more pair of hands at this buffet */
export async function addVolunteer(school: string, campaign: Campaign) {
  const volunteer = await join(school)
  await makeScanner(campaign, volunteer)
  return volunteer
}

/** One more student in the queue, with the coupon */
export async function addToQueue(school: string, campaign: Campaign) {
  const student = await join(school)
  return { student, coupon: await giveCoupon(campaign, student) }
}

/** The time of the right is over, as if the hours had passed; `revokeScanner` is what the organiser does. */
export async function endScanner(grantId: string) {
  const { error } = await service
    .from('coordinator_grants')
    .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
    .eq('id', grantId)
  if (error) throw error
}

/** This much later: the coupon was used `seconds` earlier than the database has it. */
export async function usedEarlier({ id }: { id: string }, seconds: number): Promise<string> {
  const { data, error } = await service.from('coupons').select('redeemed_at').eq('id', id).single()
  if (error) throw error
  const redeemed_at = new Date(Date.parse(data.redeemed_at!) - seconds * 1000).toISOString()
  const moved = await service.from('coupons').update({ redeemed_at }).eq('id', id)
  if (moved.error) throw moved.error
  return redeemed_at
}

/** Another code under the QR, one that is easily misread */
export async function printCode({ id }: { id: string }, short_code: string) {
  const { error } = await service.from('coupons').update({ short_code }).eq('id', id)
  if (error) throw error
}

/** Well formed, and on no coupon */
export const NOBODYS = { token: 'AAAAAAAAAAAAAAAAAAAAAA', code: 'ZZZZ-ZZZZ' } as const

/** Types codes that nobody has, on another phone, until the database has had enough of this volunteer for the minute. */
export async function typeTooMuch(volunteer: Login) {
  const client = await clientFor(volunteer)
  const guess = () => client.rpc('redeem_coupon', { p_token: NOBODYS.code })
  for (let refused = false; !refused;) {
    const answers = await Promise.all(Array.from({ length: 31 }, guess))
    for (const { error } of answers) if (error && error.code !== 'PT429') throw error
    refused = answers.some(({ error }) => error !== null)
  }
}

const phones = new Set<Page>()

/** In `afterEach`. A phone that still asks and the clean-up could wait for each other's rows, so the phones go first. */
export async function dropBuffet() {
  await Promise.all([...phones].map((page) => page.close()))
  phones.clear()
  await dropCampaigns() // they keep their school
  await dropSchools()
}

// The phone --------------------------------------------------------------------------------------------------------

/** Signed in without the form: the cookies that `/login` leaves behind. */
export async function enter(page: Page, { email, password }: Login) {
  const session: { name: string; value: string }[] = []
  const client = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { cookies: { getAll: () => [], setAll: (cookies) => void session.push(...cookies) } },
  )
  const { error } = await client.auth.signInWithPassword({ email, password })
  if (error) throw error
  phones.add(page)
  await page.context().clearCookies({ name: /^sb-/ })
  await page.context().addCookies(session.map(({ name, value }) => ({ name, value, url: BASE_URL })))
}

/** «Автопереход к камере» is off on this phone: a green screen waits, however slow the machine is that looks at it. */
export const keepGreen = (page: Page) =>
  page.addInitScript(() => localStorage.setItem('qadam-pref:scan', '{"sound":false,"autoReturn":false}'))

type CameraFault = 'NotAllowedError' | 'NotFoundError' | 'NotReadableError'
type PaintedCamera = {
  asked: number
  fault: CameraFault | null
  torch: boolean | null
  tracks: MediaStreamTrack[]
  show: (picture: string) => Promise<void>
}
const cameraIn = () => (window as unknown as { __camera: PaintedCamera }).__camera

/**
 * A phone with a camera: it sees an empty counter until `show` holds a picture in front of it. `fault`: what the browser says
 * instead (refused, none, used by another app), until `repair`.
 */
export async function giveCamera(
  page: Page,
  { fault = null, torch = false }: { fault?: CameraFault | null; torch?: boolean } = {},
) {
  await page.addInitScript(
    ({ fault, torch }) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 720, height: 960 })
      const pen = canvas.getContext('2d')!
      let held: HTMLImageElement | null = null
      const paint = () => {
        pen.fillStyle = 'dimgray'
        pen.fillRect(0, 0, 720, 960)
        if (held) pen.drawImage(held, 160, 280, 400, 400)
      }
      const eye = Object.assign(document.createElement('canvas'), { width: 36, height: 48 }).getContext('2d')!
      /** WebKit on Linux now and then stays with the first frame of a painted stream. Given the stream again, it moves on. */
      const reachTheVideo = async () => {
        for (let tries = 0; tries < 5; tries++) {
          await new Promise((resolve) => setTimeout(resolve, 1_000))
          const video = document.querySelector('video')
          if (!video?.srcObject) return
          eye.drawImage(video, 0, 0, 36, 48)
          if (eye.getImageData(0, 0, 36, 48).data.some((value, i) => i % 4 === 0 && value > 200)) return // white paper
          const stream = video.srcObject
          video.srcObject = null
          video.srcObject = stream
          await video.play().catch(() => {})
        }
      }
      const camera: PaintedCamera = {
        asked: 0,
        fault,
        torch: torch ? false : null,
        tracks: [],
        show: async (picture) => {
          const image = new Image()
          image.src = picture
          await image.decode()
          held = image
          void reachTheVideo()
        },
      }
      const getUserMedia = async () => {
        camera.asked++
        if (camera.fault) throw new DOMException('No picture', camera.fault)
        setInterval(paint, 50)
        const stream = canvas.captureStream(20)
        for (const track of stream.getTracks()) {
          camera.tracks.push(track)
          if (torch)
            Object.assign(track, {
              getCapabilities: () => ({ torch: true }),
              applyConstraints: async ({ advanced }: { advanced: { torch: boolean }[] }) => {
                camera.torch = advanced[0]!.torch
              },
            })
        }
        return stream
      }
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
      Object.assign(window, { __camera: camera })
    },
    { fault, torch },
  )
  const look = async <T>(at: (camera: PaintedCamera) => T) => (await page.evaluateHandle(cameraIn)).evaluate(at)
  return {
    /** How often the page has asked for it since it was loaded */
    asked: () => look(({ asked }) => asked),
    /** Its light burns: the page still holds it */
    isOn: () => look(({ tracks }) => tracks.some(({ readyState }) => readyState === 'live')),
    /** `null`: it has none */
    torch: () => look(({ torch }) => torch),
    repair: () => look((camera) => void (camera.fault = null)),
    show: async (picture: Buffer) =>
      (await page.evaluateHandle(cameraIn)).evaluate(
        (camera, src) => camera.show(src),
        `data:image/png;base64,${picture.toString('base64')}`,
      ),
  }
}

/** Every vibration that this phone has made since the page was loaded: 60, or [80, 60, 80] */
export async function watchVibrations(page: Page) {
  await page.addInitScript(() => {
    const felt: VibratePattern[] = []
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true, // an iPhone has none
      value: (pattern: VibratePattern) => felt.push(pattern) > 0,
    })
    Object.assign(window, { __felt: felt })
  })
  return () => page.evaluate(() => (window as unknown as { __felt: VibratePattern[] }).__felt)
}

/** This person is signed out on every phone, which a phone notices only when it needs a new token. */
export async function endSessions(volunteer: Login) {
  const { error } = await (await clientFor(volunteer)).auth.signOut({ scope: 'global' })
  if (error) throw error
}

// What it asks -----------------------------------------------------------------------------------------------------

const QUESTION = '**/rest/v1/rpc/redeem_coupon'
const isQuestion = (route: Route) => route.request().method() === 'POST'

/** The codes that the page asks the database about from now on */
export function watchQuestions(page: Page): string[] {
  const asked: string[] = []
  page.on('request', (request) => {
    if (request.method() !== 'POST' || !request.url().endsWith('/rpc/redeem_coupon')) return
    asked.push((request.postDataJSON() as { p_token: string }).p_token)
  })
  return asked
}

/** Every result that this page has shown since it was loaded, also one that was there for a moment only: «valid», «used» … */
export async function watchResults(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const RESULT = '[role="alert"][data-testid^="scan-result-"]'
    const seen: string[] = []
    const note = (node: Node) => {
      if (!(node instanceof HTMLElement)) return
      const all = [...(node.matches(RESULT) ? [node] : []), ...node.querySelectorAll<HTMLElement>(RESULT)]
      seen.push(...all.map(({ dataset }) => dataset.testid!.replace('scan-result-', '')))
    }
    new MutationObserver((changes) => changes.forEach(({ addedNodes }) => addedNodes.forEach(note))).observe(document, {
      childList: true,
      subtree: true,
    })
    Object.assign(window, { __results: seen })
  })
  return () => page.evaluate(() => (window as unknown as { __results: string[] }).__results)
}

/** Holds the question of every one of these phones until all have asked, and lets them go together. */
export async function inOneMoment(pages: readonly Page[]) {
  let missing = pages.length
  let go = () => {}
  const together = new Promise<void>((resolve) => (go = resolve))
  for (const page of pages)
    await page.route(QUESTION, async (route) => {
      if (!isQuestion(route)) return route.fallback()
      if (--missing === 0) go()
      await together
      await route.continue()
    })
}

/**
 * From now on the database gets every question at once, but its answers stay on the way: until they arrive or are lost. What
 * is asked after that is answered as usual.
 */
export async function holdAnswers(page: Page) {
  const held: { arrive: () => Promise<void>; vanish: () => Promise<void> }[] = []
  let holding = true
  await page.route(QUESTION, async (route) => {
    if (!holding || !isQuestion(route)) return route.fallback()
    const response = await route.fetch()
    held.push({ arrive: () => route.fulfill({ response }), vanish: () => route.abort('connectionreset') })
  })
  const letGo = async (how: 'arrive' | 'vanish') => {
    holding = false
    for (const answer of held.splice(0)) await answer[how]()
  }
  return {
    /** So many questions have been answered, though nobody at the buffet knows it yet */
    count: () => held.length,
    deliver: () => letGo('arrive'),
    lose: () => letGo('vanish'),
  }
}

/** The next question reaches the database, but the connection breaks before the answer is back. */
export async function loseNextAnswer(page: Page) {
  let lost = false
  await page.route(QUESTION, async (route) => {
    if (lost || !isQuestion(route)) return route.fallback()
    lost = true
    await route.fetch()
    await route.abort('connectionreset')
  })
}
