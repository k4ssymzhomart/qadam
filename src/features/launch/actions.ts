'use server'
// The launch (prompt P6 §5.5): how staff run a campaign. The database checks every right again. Nothing here logs a name, a
// code or a token. How a student gets a coupon: ./go-actions.
import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { getLocale } from 'next-intl/server'
import type { z } from 'zod'
import { defaultGrantExpiry } from '@/features/admin/grant-expiry'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import { formError } from '@/features/works/field-errors'
import { requireViewer } from '@/lib/auth/viewer'
import { formatShortDateTime } from '@/lib/dates'
import { dbError, type ActionResult, type AppError } from '@/lib/errors'
import { formatGrade } from '@/lib/grade'
import { renderQrSvg } from '@/lib/qr'
import { getSiteUrl } from '@/lib/site-url'
import { createClient } from '@/lib/supabase/server'
import { logFailure } from './log'
import * as S from './schemas'
import { printedCode } from './texts'
import type { CouponStatus, FoundCoupon, ModeChange, ProbeCoupon, TestDataReset } from './types'

type Client = Awaited<ReturnType<typeof createClient>>
type DbError = { code: string; message: string }

// Running a campaign ----------------------------------------------------------------------------------------------

type Refused = { ok: false; error: AppError }
const DONE: ActionResult = { ok: true, data: undefined }

/** Refusals that say that the page shows something that is over: it is read again under the message. */
const OLD_PAGE: readonly string[] = [
  'campaign_closed',
  'campaign_not_found',
  'coupon_not_found',
  'grant_not_found',
  'invalid_transition',
  'live_data_exists',
  'out_of_stock',
]

const refuse = (key: string, field?: string, values?: AppError['values']): Refused => ({
  ok: false,
  error: { key, field, ...(values && { values }) },
})
const failed = (scope: string, error: DbError): Refused => {
  logFailure(scope, error)
  if (OLD_PAGE.includes(error.message)) refresh()
  return error.code === '23514' ? refuse('errors.invalid_input') : { ok: false, error: dbError(error) }
}

async function open<T extends z.ZodType>(schema: T, input: unknown) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { stop: { ok: false as const, error: formError(parsed.error) } }
  const viewer = await requireViewer()
  return { v: parsed.data, viewer, supabase: await createClient() }
}

/** The coordinators get their hours from an action of the same school; the foreign key would take any. */
async function wrongAction(supabase: Client, initiativeId: string | null, schoolId: string) {
  if (!initiativeId) return false
  const { data } = await supabase.from('initiatives').select('school_id').eq('id', initiativeId).maybeSingle()
  return data?.school_id !== schoolId
}

/** A new campaign is a draft in test mode. */
export async function createCampaign(form: FormData): Promise<ActionResult> {
  const { stop, v, viewer, supabase } = await open(S.campaignSchema, S.campaignForm(form))
  if (stop) return stop
  if (!viewer.isAdmin) return refuse('errors.forbidden')
  if (await wrongAction(supabase, v.initiative_id, v.school_id)) return refuse('errors.invalid_input', 'initiative_id')
  const { error } = await supabase.from('campaigns').insert(v)
  if (error?.code === '23505') return refuse('launch.admin.errSlugTaken', 'slug')
  if (error) return failed('create', error)
  refresh() // «Back» leads to a list that has the new campaign
  redirect(`/admin/campaigns/${v.slug}`)
}

/** The slug, the school and the mode stay as they are; the counters and the switches have their own functions. */
export async function updateCampaign(id: string, form: FormData): Promise<ActionResult> {
  const campaign = S.campaignIdSchema.safeParse({ campaignId: id })
  if (!campaign.success) return refuse('errors.campaign_not_found')
  const { stop, v, viewer, supabase } = await open(S.campaignUpdateSchema, S.campaignForm(form))
  if (stop) return stop
  if (!viewer.isAdmin) return refuse('errors.forbidden')
  const row = () => supabase.from('campaigns').select('school_id, issued_count').eq('id', id).maybeSingle()
  const { data: before, error: unread } = await row()
  if (unread) return failed('update', unread)
  if (!before) return refuse('errors.campaign_not_found')
  if (await wrongAction(supabase, v.initiative_id, before.school_id))
    return refuse('errors.invalid_input', 'initiative_id')

  const { data, error } = await supabase.from('campaigns').update(v).eq('id', id).select('id').maybeSingle()
  if (error?.code === '23514' && error.message.includes('campaigns_stock_ck')) {
    const issued = (await row()).data?.issued_count ?? before.issued_count // students go on claiming
    return refuse('launch.admin.errMaxBelowIssued', 'max_coupons', { issued: String(issued) })
  }
  if (error) return failed('update', error)
  if (!data) return refuse('errors.forbidden')
  refresh()
  return DONE
}

export async function setCampaignSwitches(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.switchSchema, input)
  if (stop) return stop
  const { error } = await supabase.rpc('staff_set_campaign_switches', {
    p_campaign_id: v.campaignId,
    p_status: v.status,
    p_issuance_paused: v.issuancePaused,
  })
  if (error) return failed('switches', error)
  refresh()
  return DONE
}

/** Until two hours after the last coupon can be used. A grant without an end would never run out, so there is none. */
export async function grantCampaignCoordinator(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.coordinatorSchema, input)
  if (stop) return stop
  const { data: campaign, error: unread } = await supabase
    .from('campaigns')
    .select('redeem_ends_at')
    .eq('id', v.campaignId)
    .maybeSingle()
  if (unread) return failed('grant', unread)
  if (!campaign) return refuse('errors.campaign_not_found')
  const until = defaultGrantExpiry({ scope: 'campaign', redeemEndsAt: campaign.redeem_ends_at })
  if (!until) return refuse('errors.campaign_closed')
  const { error } = await supabase.rpc('grant_coordinator', {
    p_user_id: v.userId,
    p_scope: 'campaign',
    p_scope_id: v.campaignId,
    p_expires_at: until.toISOString(),
    p_note: 'Буфет',
  })
  if (error) return failed('grant', error)
  after(flushTelegram)
  refresh()
  return DONE
}

export async function revokeCampaignCoordinator(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.revokeCoordinatorSchema, input)
  if (stop) return stop
  const { error } = await supabase.rpc('revoke_coordinator', { p_grant_id: v.grantId })
  if (error) return failed('revoke', error)
  refresh()
  return DONE
}

/** The caller's own test coupon; a new one takes the place of the last. Its token leaves the server inside the picture only. */
export async function issueProbeCoupon(input: unknown): Promise<ActionResult<ProbeCoupon>> {
  const { stop, v, supabase } = await open(S.campaignIdSchema, input)
  if (stop) return stop
  const { data, error } = await supabase.rpc('staff_issue_probe_coupon', { p_campaign_id: v.campaignId }).single()
  if (error) return failed('probe', error)
  const svg = await renderQrSvg(`${getSiteUrl()}/coupon/${data.token}`)
  refresh() // in test mode it counts
  return { ok: true, data: { svg, shortCode: printedCode(data.short_code) } }
}

/** A row of `staff_find_coupons`: names of an account that has none yet are null */
type FoundRow = {
  coupon_id: string
  first_name: string | null
  last_initial: string | null
  grade: number | null
  short_code: string
  status: CouponStatus
  is_test: boolean
  issued_at: string
  redeemed_at: string | null
  redeemed_by_name: string | null
}

export async function findCoupons(input: unknown): Promise<ActionResult<FoundCoupon[]>> {
  const { stop, v, supabase } = await open(S.findSchema, input)
  if (stop) return stop
  const { data, error } = await supabase.rpc('staff_find_coupons', { p_campaign_id: v.campaignId, p_query: v.query })
  if (error) return failed('find', error)
  const locale = await getLocale()
  const found = ((data ?? []) as FoundRow[]).map((row) => ({
    id: row.coupon_id,
    holder: [row.first_name, row.last_initial && `${row.last_initial}.`].filter(Boolean).join(' ') || null,
    grade: row.grade === null ? null : formatGrade(row.grade, locale),
    shortCode: printedCode(row.short_code),
    status: row.status,
    isTest: row.is_test,
    issuedAt: formatShortDateTime(row.issued_at, locale),
    redeemedAt: row.redeemed_at && formatShortDateTime(row.redeemed_at, locale),
    redeemedBy: row.redeemed_by_name,
  }))
  return { ok: true, data: found }
}

export async function voidCoupon(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.voidSchema, input)
  if (stop) return stop
  const { error } = await supabase.rpc('void_coupon', {
    p_coupon_id: v.couponId,
    p_reason: v.reason,
    p_reinstate: v.reinstate,
  })
  if (error) return failed('void', error)
  refresh()
  return DONE
}

/** What the database deleted */
const counted = (data: unknown): TestDataReset => {
  const { coupons, scans } = (data ?? {}) as Partial<TestDataReset>
  return { coupons: coupons ?? 0, scans: scans ?? 0 }
}

/** To live mode: the test data goes in the same step. Back to test mode only while there is no real coupon. */
export async function setCampaignMode(input: unknown): Promise<ActionResult<ModeChange>> {
  const { stop, v, viewer, supabase } = await open(S.modeSchema, input)
  if (stop) return stop
  if (!viewer.isAdmin) return refuse('errors.forbidden')
  const { data, error } = await supabase.rpc('admin_set_campaign_mode', {
    p_campaign_id: v.campaignId,
    p_mode: v.mode,
  })
  if (error) return failed('mode', error)
  refresh()
  const changed = (data as { changed?: boolean } | null)?.changed === true
  return { ok: true, data: { mode: v.mode, changed, ...counted(data) } }
}

export async function resetCampaignTestData(input: unknown): Promise<ActionResult<TestDataReset>> {
  const { stop, v, viewer, supabase } = await open(S.campaignIdSchema, input)
  if (stop) return stop
  if (!viewer.isAdmin) return refuse('errors.forbidden')
  const { data, error } = await supabase.rpc('admin_reset_campaign_test_data', { p_campaign_id: v.campaignId })
  if (error) return failed('reset', error)
  refresh()
  return { ok: true, data: counted(data) }
}
