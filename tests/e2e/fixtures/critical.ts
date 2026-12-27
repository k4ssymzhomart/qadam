// What the critical paths and the accessibility spec share (P7 §9.3): how somebody opens a page, types and reads the answer,
// and what no test can wait for. The people, their schools and the clean-up come from the fixtures of the phases.
import { expect, type Locator, type Page } from '@playwright/test'
import { hydrated } from '../helpers'
import { service } from './users'

export const open = async (page: Page, path: string) => {
  await page.goto(path)
  await hydrated(page)
}
/** Taps first, as people do: before its part of the page has hydrated, `fill` alone can be lost. */
export const type = async (field: Locator, text: string) => {
  await field.click()
  await field.fill(text)
}
/** What the app says after a tap: over the page, or in the sheet that stands open */
export const told = (page: Page, text: string) =>
  page.getByTestId(/^(toast|sheet-message)$/).filter({ hasText: text, visible: true })
export const noSheet = (page: Page) => expect(page.locator('dialog[open]')).toHaveCount(0)
/** From 1200 px on the staff works at a desk: tables, and the decision beside the work */
export const isWide = (page: Page) => page.viewportSize()!.width >= 1200

/** Words that are still fading in have too little contrast. What never ends, such as a spinner, does not count. */
export const still = (page: Page) =>
  page.evaluate(async () => {
    const moving = document
      .getAnimations()
      .filter(
        ({ effect, timeline }) =>
          timeline === document.timeline && Number.isFinite(effect?.getComputedTiming().endTime),
      )
    await Promise.allSettled(moving.map(({ finished }) => finished))
  })

/**
 * The day of this action comes: it begins in so many hours from now, or has begun that long ago, and lasts as long as before.
 * Whoever has a place and no mark yet reads of the new time (N-04), as after any change of the curator.
 */
export async function beginsIn({ id }: { id: string }, hours: number) {
  const { data, error } = await service.from('initiatives').select('starts_at, ends_at').eq('id', id).single()
  if (error) throw error
  const start = Date.now() + hours * 3_600_000
  const end = start + Date.parse(data.ends_at) - Date.parse(data.starts_at)
  const day = { starts_at: new Date(start).toISOString(), ends_at: new Date(end).toISOString() }
  const moved = await service.from('initiatives').update(day).eq('id', id)
  if (moved.error) throw moved.error
}

/** Whose address this is, for an account that somebody has made in the app; the newest accounts come first. */
export async function signedUp(email: string): Promise<string | undefined> {
  const { data, error } = await service.auth.admin.listUsers({ perPage: 200 })
  if (error) throw error
  return data.users.find((user) => user.email === email)?.id
}

// Аружан of the seed -----------------------------------------------------------------------------------------------

const ARU = '10000000-0000-4000-a000-000000000005'

/** The code of a certificate and the token of the coupon are new after every reset of the database. */
export async function seededCodes() {
  const [certificate, coupon] = await Promise.all([
    service.from('certificates').select('code').eq('recipient_id', ARU).eq('title', 'Сбор макулатуры').single(),
    service
      .from('coupons')
      .select('token, campaigns!inner(slug)')
      .match({ user_id: ARU, 'campaigns.slug': 'launch' })
      .single(),
  ])
  if (certificate.error ?? coupon.error) throw certificate.error ?? coupon.error
  return { code: certificate.data!.code, token: coupon.data!.token }
}

/** Somebody else is told all that Аружан has been told: opening the list marks it as read, and hers stays as it is. */
export async function tellLikeAru({ id }: { id: string }) {
  const { data, error } = await service.from('notifications').select('kind, payload, link').eq('user_id', ARU)
  if (error) throw error
  const told = await service.from('notifications').insert(data.map((notice) => ({ ...notice, user_id: id })))
  if (told.error) throw told.error
}
