// What the pages of the launch read (prompt P6 §6). Reading issues and redeems nothing: the preview of a link opens a page as
// well. `campaigns` has column grants, so every select names its columns.
import 'server-only'
import { cache } from 'react'
import type { Locale } from '@/i18n/locales'
import { readClaims } from '@/lib/auth/claims'
import type { Viewer } from '@/lib/auth/viewer'
import { formatShortDateTime, toAlmatyLocal } from '@/lib/dates'
import { formatGrade } from '@/lib/grade'
import { renderQrSvg } from '@/lib/qr'
import { getSiteUrl } from '@/lib/site-url'
import { createClient, createLetterClient } from '@/lib/supabase/server'
import { launchSlug } from './go-schemas'
import { logFailure } from './log'
import { parseCouponCode } from './parse-code'
import { getSchoolPartners } from './partners'
import type { ScanReason } from './scan-contract'
import { couponViewState, deriveCampaignState } from './state'
import { liveStats, presenterStats } from './stats'
import { printedCode, stateValues, textIn, textsOf } from './texts'
import { formatClock, formatMoment, formatOtherDay } from './time'
import type {
  CampaignAdmin,
  CampaignCoordinator,
  CampaignFormOptions,
  CampaignFormValues,
  CampaignListItem,
  CampaignScan,
  CouponCampaign,
  CouponInfo,
  CouponPage,
  CouponStatus,
  GoCampaign,
  GoViewer,
  LandingCampaign,
  LiveStats,
  Presenter,
  ScanCampaign,
  Texts,
  WithoutCoupon,
} from './types'

type Client = Awaited<ReturnType<typeof createClient>>

const check = (scope: string, error: { code: string } | null) => {
  if (error) throw Object.assign(new Error(`launch.${scope}: ${error.code}`), { code: error.code })
}

/** What guests may read too */
const COLUMNS = `id, slug, school_id, title, prize_label, redeem_location, mode, status, registration_starts_at,
  registration_ends_at, redeem_starts_at, redeem_ends_at, issuance_paused, max_coupons, issued_count` as const
const NAMES = 'name_ru, name_kk, name_en' as const
const CAMPAIGN = `${COLUMNS}, schools(${NAMES})` as const
const LANDING = `${COLUMNS}, schools(${NAMES}, school_partners(partners(${NAMES}, sort_order)))` as const
const campaigns = (supabase: Client) => supabase.from('campaigns').select(CAMPAIGN)
type CampaignRow = NonNullable<Awaited<ReturnType<typeof campaigns>>['data']>[number]

/** A school that is switched off has no name for anybody but the admin. */
const schoolTexts = (school: CampaignRow['schools']): Texts => ({
  ru: school?.name_ru ?? '',
  kk: school?.name_kk ?? null,
  en: school?.name_en ?? null,
})
const goCampaign = ({ schools, prize_label, redeem_location, mode, ...row }: CampaignRow): GoCampaign => ({
  ...row,
  school: schoolTexts(schools),
  prize: textsOf(prize_label),
  place: textsOf(redeem_location),
  isTest: mode === 'test',
})

const goPath = (slug: string) => `/go/${slug}`

// /go/[slug] ---------------------------------------------------------------------------------------------------

/**
 * Read as a guest, whoever asks: one short query without a session, for three hundred phones in the same minute. A draft is no
 * campaign here, also for those who prepare it. `null`: there is none.
 */
export const getCampaignForGo = cache(async (slug: string): Promise<LandingCampaign | null> => {
  if (!launchSlug.safeParse(slug).success) return null
  const { data, error } = await createLetterClient().from('campaigns').select(LANDING).eq('slug', slug).maybeSingle()
  check('campaign', error)
  if (!data) return null
  const partners = (data.schools?.school_partners ?? [])
    .flatMap(({ partners: partner }) => partner ?? []) // one that is switched off is hidden from guests
    .sort((a, b) => a.sort_order - b.sort_order)
  return { ...goCampaign(data), partners: partners.map((p) => ({ ru: p.name_ru, kk: p.name_kk, en: p.name_en })) }
})

/** The account or its session is gone. Trouble with the network says nothing about either. */
const isGone = (error: { name: string; status?: number } | null) =>
  error !== null && (error.name === 'AuthSessionMissingError' || [400, 401, 403, 404].includes(error.status ?? 0))

/** The visitor of `/go`. `getViewer` would read more, and most people come here signed out. */
export async function getGoViewer(campaignId: string): Promise<GoViewer> {
  const supabase = await createClient()
  const claims = await readClaims(supabase)
  if (claims === undefined) check('viewer', { code: 'auth_no_answer' })
  if (!claims) return { signedIn: false }
  const [fresh, profile, own, coupon] = await Promise.all([
    supabase.auth.getUser(), // the claims live on for an hour after the account has gone
    supabase.from('profiles').select('onboarded_at').eq('id', claims.sub).maybeSingle(),
    supabase.from('profile_private').select('first_name, last_name').eq('user_id', claims.sub).maybeSingle(),
    supabase.from('coupons').select('id').eq('campaign_id', campaignId).eq('user_id', claims.sub).maybeSingle(),
  ])
  if (isGone(fresh.error)) return { signedIn: false }
  check('viewer', profile.error ?? own.error ?? coupon.error)
  return {
    signedIn: true,
    onboarded: Boolean(profile.data?.onboarded_at),
    firstName: own.data?.first_name ?? '',
    lastName: own.data?.last_name ?? '',
    email: fresh.data.user?.email ?? claims.email ?? null,
    couponExists: coupon.data !== null,
  }
}

// /me/coupon ---------------------------------------------------------------------------------------------------

const couponCampaign = (campaign: GoCampaign, locale: Locale): CouponCampaign => ({
  id: campaign.id,
  slug: campaign.slug,
  title: campaign.title,
  school: textIn(campaign.school, locale),
  prize: textIn(campaign.prize, locale),
  place: textIn(campaign.place, locale),
  isTest: campaign.isTest,
  window: {
    status: campaign.status,
    registration_starts_at: campaign.registration_starts_at,
    registration_ends_at: campaign.registration_ends_at,
    redeem_ends_at: campaign.redeem_ends_at,
    issuance_paused: campaign.issuance_paused,
    max_coupons: campaign.max_coupons,
    issued_count: campaign.issued_count,
  },
  max: campaign.max_coupons,
  opensAt: formatClock(campaign.registration_starts_at) || null,
  redeemUntil: formatClock(campaign.redeem_ends_at) || null,
})

/** The admin may read everybody's coupons, so the owner is always named. */
const ownCoupons = (supabase: Client, userId: string) =>
  supabase
    .from('coupons')
    .select(`id, token, short_code, status, redeemed_at, is_test, campaigns!inner(${CAMPAIGN})`)
    .eq('user_id', userId)

/**
 * The coupon of `?c=<slug>`, or without a slug the newest one of a campaign that runs. `null`: there is nothing to show and no
 * campaign was asked for. The token stays inside the QR and the copy for the phone.
 */
export async function getCouponPage(
  viewer: Viewer,
  slug: string | null,
  locale: Locale,
): Promise<CouponPage | WithoutCoupon | null> {
  const wanted = slug === null ? null : (launchSlug.safeParse(slug).data ?? '')
  const supabase = await createClient()
  const own = ownCoupons(supabase, viewer.id)
  const [coupon, holder] = await Promise.all([
    (wanted === null
      ? own.eq('campaigns.status', 'live').order('issued_at', { ascending: false }).limit(1)
      : own.eq('campaigns.slug', wanted)
    ).maybeSingle(),
    supabase.from('profile_private').select('first_name').eq('user_id', viewer.id).maybeSingle(),
  ])
  check('coupon', coupon.error ?? holder.error)

  if (!coupon.data) {
    if (wanted === null) return null
    const campaign = await getCampaignForGo(wanted)
    const now = new Date()
    const state = couponViewState(null, campaign, now)
    return {
      serverNow: now.toISOString(),
      state,
      values: stateValues(state, wanted, campaign, locale),
      campaign: campaign && couponCampaign(campaign, locale),
      coupon: null,
    }
  }

  const { campaigns: row, token, ...mine } = coupon.data
  const campaign = goCampaign(row)
  const qrSvg = await renderQrSvg(`${getSiteUrl()}/coupon/${token}`)
  const now = new Date()
  const state = couponViewState(mine, campaign, now)
  const shown = couponCampaign(campaign, locale)
  const shortCode = printedCode(mine.short_code)
  const firstName = holder.data?.first_name ?? viewer.displayName
  return {
    serverNow: now.toISOString(),
    state,
    values: stateValues(state, campaign.slug, campaign, locale),
    campaign: shown,
    coupon: {
      id: mine.id,
      status: mine.status,
      isTest: mine.is_test,
      shortCode,
      redeemedAt: mine.redeemed_at,
      redeemedTime: formatClock(mine.redeemed_at) || null,
      qrSvg,
      holder: { firstName, grade: viewer.grade === null ? null : formatGrade(viewer.grade, locale) },
      offline: {
        token,
        short_code: shortCode,
        prize_label: shown.prize,
        redeem_location: shown.place,
        redeem_ends_at: campaign.redeem_ends_at,
        holder: { first_name: firstName, grade: viewer.grade },
        status: mine.status,
        qr_svg: qrSvg,
      },
    },
  }
}

/** For the pill on the start page: a coupon that still buys something. An organiser's test coupon is none. */
export async function getActiveCoupon(viewer: Viewer): Promise<{ slug: string } | null> {
  if (viewer.role !== 'student') return null
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('coupons')
    .select('campaigns!inner(slug)')
    .eq('user_id', viewer.id)
    .eq('status', 'active')
    .eq('campaigns.status', 'live')
    .or(`redeem_ends_at.is.null,redeem_ends_at.gt.${new Date().toISOString()}`, { referencedTable: 'campaigns' })
    .order('issued_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  // The start page is there for more than a coupon.
  if (error) logFailure('active_coupon', error)
  return data ? { slug: data.campaigns.slug } : null
}

// /coupon/[token] ----------------------------------------------------------------------------------------------

/** What a normal camera opens (docs/04 §4.6); looking redeems nothing. `null`: there is no such coupon. */
export async function getCouponInfo(token: string, locale: Locale): Promise<CouponInfo | null> {
  const code = parseCouponCode(token)
  if (code?.kind !== 'token' || code.value !== token) return null // no address of ours: nobody has to look for it
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('coupon_public_info', { p_token: token })
  check('coupon_info', error)
  const coupon = data?.[0]
  if (!coupon) return null
  if (coupon.is_mine) {
    // By the owner and not by the token: what a table is filtered by stands in an address, and addresses are logged
    const { data: auth } = await supabase.auth.getClaims()
    const own = await supabase.from('coupons').select('token, campaigns!inner(slug)').eq('user_id', auth!.claims.sub)
    check('coupon_info', own.error)
    return { for: 'holder', slug: own.data!.find((mine) => mine.token === token)!.campaigns.slug }
  }
  // The generated type knows no null: a stranger gets none of the two
  const { status, redeemed_at: redeemedAt } = coupon as { status: CouponStatus | null; redeemed_at: string | null }
  if (!status) return { for: 'stranger' }
  return {
    for: 'scanner',
    title: coupon.campaign_title,
    prize: textIn(textsOf(coupon.prize_label), locale),
    status,
    redeemedAt,
  }
}

// /scan --------------------------------------------------------------------------------------------------------

/** Where this person may scan now: a coordinator with a live grant, or the admin, who tries the scanner out (LR-10) */
export async function getScanCampaigns(viewer: Viewer, locale: Locale = viewer.locale): Promise<ScanCampaign[]> {
  const granted = viewer.liveGrants.filter((grant) => grant.scope === 'campaign').map((grant) => grant.id)
  if (!viewer.isAdmin && granted.length === 0) return []
  const supabase = await createClient()
  const live = supabase
    .from('campaigns')
    .select('id, slug, title, prize_label, mode, redeem_starts_at, redeem_ends_at')
    .eq('status', 'live')
    .order('redeem_ends_at')
  const { data, error } = await (viewer.isAdmin ? live : live.in('id', granted))
  check('scan', error)
  return (data ?? []).map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    prize: textIn(textsOf(row.prize_label), locale),
    isTest: row.mode === 'test',
    startsAt: row.redeem_starts_at,
    endsAt: row.redeem_ends_at,
  }))
}

// /admin/campaigns ----------------------------------------------------------------------------------------------

/** The admin runs every campaign, a school_admin those of the own school. Campaigns of other schools are readable: not the same. */
const mayRun = (viewer: Viewer, schoolId: string) =>
  viewer.isAdmin || (viewer.isSchoolAdmin && viewer.schoolId === schoolId)

export async function getCampaignList(viewer: Viewer, locale: Locale): Promise<CampaignListItem[]> {
  if (!viewer.isAdmin && !(viewer.isSchoolAdmin && viewer.schoolId)) return []
  const all = campaigns(await createClient()).order('created_at', { ascending: false })
  const { data, error } = await (viewer.isAdmin ? all : all.eq('school_id', viewer.schoolId!))
  check('list', error)
  const now = new Date()
  return (data ?? []).map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    school: textIn(schoolTexts(row.schools), locale),
    status: row.status,
    mode: row.mode,
    state: deriveCampaignState(row, now),
    issued: row.issued_count,
    max: row.max_coupons,
  }))
}

const LAST_SCANS = 20

/** The newest first. Whose coupon it was is not known here (docs/04 §4.10). */
export async function getLastScans(campaignId: string): Promise<CampaignScan[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('coupon_scans')
    .select('id, scanned_at, result, reason, self_repeat, is_test, profiles(display_name)')
    .eq('campaign_id', campaignId)
    .order('scanned_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(LAST_SCANS)
  check('scans', error)
  return (data ?? []).map((scan) => ({
    id: scan.id,
    time: formatClock(scan.scanned_at),
    result: scan.result,
    reason: scan.reason as ScanReason | null,
    selfRepeat: scan.self_repeat,
    by: scan.profiles?.display_name ?? null,
    isTest: scan.is_test,
  }))
}

/** A page of numbers opens without them too: it asks again by itself. */
async function getStats(supabase: Client, campaignId: string): Promise<LiveStats | null> {
  const { data, error } = await supabase.rpc('campaign_live_stats', { p_campaign_id: campaignId })
  if (error) logFailure('stats', error)
  return liveStats(data)
}

async function getCoordinators(
  supabase: Client,
  { id: campaignId, redeem_ends_at: end }: Pick<AdminRow, 'id' | 'redeem_ends_at'>,
  locale: Locale,
): Promise<CampaignCoordinator[]> {
  const { data, error } = await supabase
    .from('coordinator_grants')
    .select('id, user_id, expires_at, profiles!coordinator_grants_user_id_fkey(display_name, grade)')
    .eq('scope', 'campaign')
    .eq('campaign_id', campaignId)
    .is('revoked_at', null)
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
  check('coordinators', error)
  return (data ?? [])
    .map((grant): CampaignCoordinator => {
      const student = grant.profiles as typeof grant.profiles | null // RLS hides who has left the school
      return {
        grantId: grant.id,
        userId: grant.user_id,
        name: student?.display_name ?? null,
        grade: student && student.grade !== null ? formatGrade(student.grade, locale) : null,
        until: grant.expires_at && formatShortDateTime(grant.expires_at, locale),
        endsEarly: Boolean(grant.expires_at && end && Date.parse(grant.expires_at) < Date.parse(end)),
      }
    })
    .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', locale))
}

/** What a switch to live mode or a reset deletes */
async function getTestData(supabase: Client, campaignId: string) {
  const count = { count: 'exact', head: true } as const
  const [coupons, scans] = await Promise.all([
    supabase.from('coupons').select('id', count).eq('campaign_id', campaignId).eq('is_test', true),
    supabase.from('coupon_scans').select('id', count).eq('campaign_id', campaignId).eq('is_test', true),
  ])
  check('test_data', coupons.error ?? scans.error)
  return { coupons: coupons.count ?? 0, scans: scans.count ?? 0 }
}

const ADMIN = `${CAMPAIGN}, redeemed_count, eligible_roles, require_telegram, initiative_id` as const
const adminCampaigns = (supabase: Client) => supabase.from('campaigns').select(ADMIN)
type AdminRow = NonNullable<Awaited<ReturnType<typeof adminCampaigns>>['data']>[number]

const typed = ({ ru, kk, en }: Texts) => ({ ru, kk: kk ?? '', en: en ?? '' })
const local = (time: string | null) => (time ? toAlmatyLocal(time) : '')
const settingsOf = (row: AdminRow): CampaignFormValues => ({
  title: row.title,
  prize_label: typed(textsOf(row.prize_label)),
  redeem_location: typed(textsOf(row.redeem_location)),
  registration_starts_at: local(row.registration_starts_at),
  registration_ends_at: local(row.registration_ends_at),
  redeem_starts_at: local(row.redeem_starts_at),
  redeem_ends_at: local(row.redeem_ends_at),
  max_coupons: row.max_coupons === null ? '' : String(row.max_coupons),
  eligible_roles: row.eligible_roles,
  require_telegram: row.require_telegram,
  initiative_id: row.initiative_id ?? '',
})

/** `null`: no such campaign. `forbidden`: it is there and somebody else runs it. */
export async function getCampaignAdmin(
  viewer: Viewer,
  slug: string,
  locale: Locale,
): Promise<CampaignAdmin | 'forbidden' | null> {
  if (!launchSlug.safeParse(slug).success) return null
  const supabase = await createClient()
  const { data: row, error } = await adminCampaigns(supabase).eq('slug', slug).maybeSingle()
  check('admin', error)
  if (!row) return null
  if (!mayRun(viewer, row.school_id)) return 'forbidden'
  const [coordinators, stats, scans, testData] = await Promise.all([
    getCoordinators(supabase, row, locale),
    getStats(supabase, row.id),
    getLastScans(row.id),
    viewer.isAdmin ? getTestData(supabase, row.id) : null,
  ])
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    schoolId: row.school_id,
    school: textIn(schoolTexts(row.schools), locale),
    status: row.status,
    mode: row.mode,
    state: deriveCampaignState(row, new Date()),
    issuancePaused: row.issuance_paused,
    issued: row.issued_count,
    redeemed: row.redeemed_count,
    max: row.max_coupons,
    redeemUntil: row.redeem_ends_at && formatShortDateTime(row.redeem_ends_at, locale),
    goUrl: getSiteUrl() + goPath(row.slug),
    coordinators,
    stats,
    scans,
    settings: viewer.isAdmin ? settingsOf(row) : null,
    testData,
  }
}

/** The big screen (docs/04 §4.1): every text in all languages, because two of them stand there at once */
export async function getPresenter(
  viewer: Viewer,
  slug: string,
  locale: Locale,
): Promise<Presenter | 'forbidden' | null> {
  if (!launchSlug.safeParse(slug).success) return null
  const supabase = await createClient()
  const { data: row, error } = await campaigns(supabase).eq('slug', slug).maybeSingle()
  check('presenter', error)
  if (!row) return null
  if (!mayRun(viewer, row.school_id)) return 'forbidden'
  const { school, prize, place, isTest } = goCampaign(row)
  const url = getSiteUrl() + goPath(row.slug)
  const [qrSvg, posterQrSvg, stats, partners] = await Promise.all([
    renderQrSvg(url),
    renderQrSvg(`${url}?src=poster`),
    getStats(supabase, row.id),
    getSchoolPartners(supabase, row.school_id, locale),
  ])
  const now = new Date()
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    school,
    state: deriveCampaignState(row, now),
    isTest,
    address: url.replace(/^https?:\/\//, ''),
    qrSvg,
    posterQrSvg,
    opensAt: formatClock(row.registration_starts_at),
    opensOn: row.registration_starts_at ? formatOtherDay(row.registration_starts_at, now) : '',
    redeemUntil: formatMoment(row.redeem_ends_at, now),
    redeemUntilOnPaper: formatMoment(row.redeem_ends_at, 0),
    prize,
    place,
    partners,
    stats: stats && presenterStats(stats),
  }
}

/** Actions that are over for longer hold nobody's hours of this launch. */
const PAST_ACTIONS_MS = 30 * 86_400_000

/** The choices in «Новая кампания» and «Настройки». `current`: the campaign that is edited, whose school stays. */
export async function getCampaignFormOptions(
  viewer: Viewer,
  locale: Locale,
  current?: { schoolId: string; initiativeId: string | null },
): Promise<CampaignFormOptions> {
  if (!viewer.isAdmin) return { schools: [], initiatives: [] }
  const supabase = await createClient()
  const recent = `ends_at.gt.${new Date(Date.now() - PAST_ACTIONS_MS).toISOString()}`
  const actions = supabase
    .from('initiatives')
    .select('id, title, school_id')
    .in('status', ['published', 'completed'])
    .or(current?.initiativeId ? `${recent},id.eq.${current.initiativeId}` : recent)
    .order('starts_at', { ascending: false })
  const [schools, initiatives] = await Promise.all([
    supabase.from('schools').select('id, name_ru, name_kk, name_en').eq('is_active', true).order('name_ru'),
    current ? actions.eq('school_id', current.schoolId) : actions,
  ])
  check('options', schools.error ?? initiatives.error)
  return {
    schools: (schools.data ?? []).map((school) => ({ id: school.id, name: textIn(schoolTexts(school), locale) })),
    initiatives: (initiatives.data ?? []).map(({ id, title, school_id }) => ({ id, title, schoolId: school_id })),
  }
}

// /api/export/campaigns/[slug] ------------------------------------------------------------------------------------

const exported = (supabase: Client, campaignId: string) =>
  supabase.rpc('staff_export_campaign', { p_campaign_id: campaignId }).order('issued_at').order('short_code')
type ExportedCoupon = NonNullable<Awaited<ReturnType<typeof exported>>['data']>[number]
/** What PostgREST returns at most in one answer (`max_rows`) */
const PAGE = 1000

/** Every coupon, the first one first. Neither names nor addresses nor tokens: the function has none in its answer. */
export async function getCampaignExport(viewer: Viewer, slug: string): Promise<ExportedCoupon[] | 'forbidden' | null> {
  if (!launchSlug.safeParse(slug).success) return null
  const supabase = await createClient()
  const { data: campaign, error } = await supabase
    .from('campaigns')
    .select('id, school_id')
    .eq('slug', slug)
    .maybeSingle()
  check('export', error)
  if (!campaign) return null
  if (!mayRun(viewer, campaign.school_id)) return 'forbidden'
  const rows: ExportedCoupon[] = []
  for (;;) {
    const page = await exported(supabase, campaign.id).range(rows.length, rows.length + PAGE - 1)
    check('export', page.error)
    rows.push(...page.data!)
    if (page.data!.length < PAGE) return rows
  }
}
