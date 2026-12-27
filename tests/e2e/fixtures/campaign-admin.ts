// The office of a launch (P6 §9), on the local stack only: who runs it, the form behind «Новая кампания», and what the
// database has written down about it. Campaigns come from `campaigns.ts`, a school with its people from `moderation.ts`, the
// buffet and somebody who is signed in without the form from `scan.ts`.
import type { BrowserContext, Locator, Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { createCampaign, redeem, type Campaign, type CampaignOptions } from './campaigns'
import { createSchool, join, type Member } from './moderation'
import { addToQueue, addVolunteer, dropBuffet, NOBODYS, openBuffet } from './scan'
import { account, clientFor, service } from './users'

/** The one account that sets campaigns up. It is a seeded one, so a test leaves nothing in it but its own campaigns. */
export const ADMIN = account('admin@qadam.test')

/** A campaign that runs, and the deputy head of its school who looks after it on the day. */
export async function openOffice(options: CampaignOptions = {}) {
  const school = await createSchool()
  const [campaign, deputy] = await Promise.all([
    createCampaign({ school_id: school, ...options }),
    join(school, { role: 'school_admin' }),
  ])
  return { school, campaign, deputy }
}

/**
 * A buffet at its busiest. Five students got a coupon, from the screen, from the poster and from where nobody knows; two
 * volunteers have used four of them and have met everything else that comes to a counter. All seven signed up for the launch.
 */
export async function busyBuffet(options: CampaignOptions = {}) {
  const { school, campaign, volunteer, student, coupon } = await openBuffet(options)
  const [second, ...later] = await Promise.all([
    addVolunteer(school, campaign),
    ...Array.from({ length: 4 }, () => addToQueue(school, campaign)),
  ])
  const queue = [{ student, coupon }, ...later]
  const people = [volunteer, second, ...queue.map(({ student }) => student)]
  const { error } = await service
    .from('profile_private')
    .update({ signup_campaign_id: campaign.id })
    .in(
      'user_id',
      people.map(({ id }) => id),
    )
  if (error) throw error

  const ways = [
    [20_000, 'screen'],
    [26_000, 'poster'],
    [41_000, 'poster'],
  ] as const
  for (const [i, [p_ms, p_src]] of ways.entries()) {
    const { student, coupon } = queue[i]!
    const db = await clientFor(student)
    const { error } = await db.rpc('report_time_to_coupon', { p_coupon_id: coupon.id, p_ms, p_src })
    if (error) throw error
  }

  const [one, two] = await Promise.all(
    [volunteer, second].map(async (person) => ({ ...person, client: await clientFor(person) })),
  )
  const [a, b, c, d] = queue.map(({ coupon }) => coupon.token)
  const answers = [await redeem(one!, a!), await redeem(one!, b!), await redeem(two!, c!), await redeem(one!, d!)]
  await redeem(one!, a!) // in his own hand, a moment later: no fraud
  await redeem(two!, a!)
  await redeem(two!, b!)
  for (let i = 0; i < 6; i++) await redeem(one!, NOBODYS.token)
  for (const [i, { scan_ref }] of [answers[0]!, answers[1]!, answers[3]!].entries()) {
    const { error } = await one!.client.rpc('report_scan_latency', { p_scan_ref: scan_ref, p_ms: 120 * 2 ** i })
    if (error) throw error
  }
  return { school, campaign, volunteers: [volunteer, second], queue, people }
}

const typed: string[] = []
/** An address for «Новая кампания». What is made there belongs to BINOM, the only active school, and goes with the test. */
export function newAddress(): string {
  const slug = `e2e-${randomUUID().slice(0, 13)}`
  typed.push(slug)
  return slug
}

/** In `afterEach`: the pages, which still ask for numbers, then the campaigns, then the schools with everybody in them. */
export async function dropOffice(context: BrowserContext) {
  await Promise.all(context.pages().map((page) => page.close()))
  await dropBuffet()
  const { error } = await service.from('campaigns').delete().in('slug', typed.splice(0))
  if (error) throw error
}

/** This student is in another school now. Nothing of what they were given here has been taken back. */
export async function moveAway({ id }: Pick<Member, 'id'>) {
  const { error } = await service
    .from('profiles')
    .update({ school_id: await createSchool() })
    .eq('id', id)
  if (error) throw error
}

// The form ---------------------------------------------------------------------------------------------------------

/** One field by the name of its column: `prize_label.ru`, or `redeem_ends_at-time` for the second half of a time */
export const fieldOf = (form: Locator | Page, name: string) => form.locator(`[id="campaign-field-${name}"]`)

/** Types into these fields. A time is `2026-12-28T09:30` on the clock of Almaty; either half may be missing. */
export async function fillCampaign(form: Locator, values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) {
    if (!name.endsWith('_at')) {
      await fieldOf(form, name).fill(value)
      continue
    }
    const [date = '', time = ''] = value.split('T')
    await fieldOf(form, name).fill(date)
    await fieldOf(form, `${name}-time`).fill(time)
  }
}

/** `2026-12-28T09:30`: what the clock in Almaty shows so many hours from now, to the minute */
export const almatyIn = (hours: number) => new Date(Date.now() + (hours + 5) * 3_600_000).toISOString().slice(0, 16)

// What the database holds ------------------------------------------------------------------------------------------

/** Who has done this to a campaign or a coupon, and what was written down about it, the oldest first */
export async function auditOf({ id }: { id: string }, action: string) {
  const { data, error } = await service
    .from('audit_log')
    .select('actor_id, details')
    .eq('target_id', id)
    .eq('action', action)
    .order('id')
  if (error) throw error
  return data.map(({ actor_id: by, details }) => ({ by, details }))
}

/** Everybody who may scan or could, the one who was asked first first */
export async function grantsOf({ id }: Pick<Campaign, 'id'>) {
  const { data, error } = await service
    .from('coordinator_grants')
    .select('id, user_id, granted_by, expires_at, revoked_at, revoked_by')
    .eq('campaign_id', id)
    .order('created_at')
  if (error) throw error
  return data
}

/** Every coupon of the campaign, in the order in which they were given out */
export async function couponsOf({ id }: Pick<Campaign, 'id'>) {
  const { data, error } = await service
    .from('coupons')
    .select()
    .eq('campaign_id', id)
    .order('issued_at')
    .order('short_code')
  if (error) throw error
  return data
}
