// Launch campaigns of their own for specs that change data (P6 §9), on the local stack only: what a campaign counts, who may
// scan for it and what it issues belongs to one test, so the specs run in every project and repeat without a reset. The seeded
// campaign `launch` is only looked at.
import type { SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import type { Database } from '../../../src/lib/supabase/types'
import { BINOM, clientFor, service, type TestUser } from './users'

type Tables = Database['public']['Tables']
type Person = TestUser & { client?: SupabaseClient<Database> }

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString()
const as = async (person: Person) => person.client ?? (await clientFor(person))

export type Campaign = Pick<Tables['campaigns']['Row'], 'id' | 'slug' | 'title'>
type Times = 'registration_starts_at' | 'registration_ends_at' | 'redeem_starts_at' | 'redeem_ends_at'
export type CampaignOptions = Omit<Partial<Tables['campaigns']['Insert']>, Times> & {
  /** Hours from now. Coupons are given out from one hour ago until tomorrow, and redeemed in the same time. */
  registration?: [from: number, to: number]
  redeem?: [from: number, to: number]
}

const made: string[] = []

/** `createCampaign()`: running, in test mode as every new one, 100 coupons, of BINOM. */
export async function createCampaign({
  registration = [-1, 24],
  redeem = registration,
  ...columns
}: CampaignOptions = {}): Promise<Campaign> {
  const slug = `e2e-${randomUUID().slice(0, 13)}`
  const { data, error } = await service
    .from('campaigns')
    .insert({
      slug,
      school_id: BINOM,
      title: `Запуск ${slug}`,
      prize_label: { ru: '1 позиция в буфете', kk: 'Буфеттен 1 тағам', en: '1 item at the buffet' },
      redeem_location: { ru: 'Буфет, 1 этаж', kk: 'Буфет, 1-қабат', en: 'Buffet, 1st floor' },
      status: 'live',
      max_coupons: 100,
      ...columns,
      registration_starts_at: inHours(registration[0]),
      registration_ends_at: inHours(registration[1]),
      redeem_starts_at: inHours(redeem[0]),
      redeem_ends_at: inHours(redeem[1]),
    })
    .select('id, slug, title')
    .single()
  if (error) throw error
  made.push(data.id)
  return data
}

/** What the admin changes while it runs: paused, stopped, another end. */
export async function changeCampaign({ id }: Campaign, columns: Tables['campaigns']['Update']) {
  const { error } = await service.from('campaigns').update(columns).eq('id', id)
  if (error) throw error
}

export async function campaignRow({ id }: Pick<Campaign, 'id'>) {
  const { data, error } = await service.from('campaigns').select().eq('id', id).single()
  if (error) throw error
  return data
}

/** The student's own coupon, asked for as `/me/coupon` does: `token` is the QR, `short_code` the eight characters below it. */
export async function giveCoupon({ slug }: Campaign, student: Person) {
  const { data, error } = await (await as(student)).rpc('issue_launch_coupon', { p_campaign_slug: slug })
  if (error) throw error
  return couponRow(data[0]!.coupon_id)
}

export async function couponRow(id: string) {
  const { data, error } = await service.from('coupons').select().eq('id', id).single()
  if (error) throw error
  return data
}

/** `null` while the student has none */
export async function couponOf({ id }: Campaign, student: Pick<TestUser, 'id'>) {
  const { data, error } = await service
    .from('coupons')
    .select()
    .eq('campaign_id', id)
    .eq('user_id', student.id)
    .maybeSingle()
  if (error) throw error
  return data
}

/** The student may scan for this campaign, until `hours` from now; `revokeScanner` takes it back. */
export async function makeScanner({ id }: Campaign, student: Pick<TestUser, 'id'>, hours = 24) {
  const { data, error } = await service
    .from('coordinator_grants')
    .insert({ user_id: student.id, scope: 'campaign', campaign_id: id, expires_at: inHours(hours) })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

export async function revokeScanner(grantId: string) {
  const { error } = await service
    .from('coordinator_grants')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', grantId)
  if (error) throw error
}

/** As the scanner sends it: the token of the QR or the typed code. */
export async function redeem(scanner: Person, code: string) {
  const { data, error } = await (await as(scanner)).rpc('redeem_coupon', { p_token: code })
  if (error) throw error
  return data[0]!
}

/** Every answer the scanners of this campaign got, the oldest first. */
export async function scansOf({ id }: Campaign) {
  const { data, error } = await service.from('coupon_scans').select().eq('campaign_id', id).order('id')
  if (error) throw error
  return data
}

/** In `afterEach`: with the campaign go its coupons, scans and grants. */
export async function dropCampaigns() {
  const { error } = await service.from('campaigns').delete().in('id', made.splice(0))
  if (error) throw error
}
