'use server'
// What the admin changes about the partners (P7-S3) [F4.2, P2.3]: no new code for a new partner. RLS lets nobody else write
// these tables and files. A certificate that exists keeps the names and the seals of its day.
import { refresh } from 'next/cache'
import type { z } from 'zod'
import { formError } from '@/features/works/field-errors'
import { requireViewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult, type AppError } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'
import * as P from './partner-rules'

type Client = Awaited<ReturnType<typeof createClient>>
type Refused = { ok: false; error: AppError }
type Columns = Database['public']['Tables']['partners']['Insert']

const refuse = (key: string, field?: string): Refused => ({ ok: false, error: { key, field } })
const failed = (scope: string, error: { code: string; message: string }): Refused => {
  console.error({ scope: `partners.${scope}`, code: error.code })
  if (error.code === '23505') return refuse('admin.partners.slugTaken', 'slug')
  return { ok: false, error: dbError(error) }
}
const done = (): ActionResult => {
  refresh()
  return { ok: true, data: undefined }
}
/** Partners are switched off, never deleted: only a page from before a change of rights or of the data asks like this. */
const gone = (): Refused => {
  refresh()
  return refuse('errors.forbidden')
}

async function open<T extends z.ZodType>(schema: T, input: unknown) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { stop: { ok: false as const, error: formError(parsed.error) } }
  const viewer = await requireViewer()
  if (!viewer.isAdmin) return { stop: refuse('errors.forbidden') }
  return { v: parsed.data, supabase: await createClient() }
}

/** The seals stand in this order on a certificate, so no two partners share a number. */
async function orderRefused(supabase: Client, order: number, own: { id?: string; slug?: string }) {
  let others = supabase.from('partners').select('id').eq('sort_order', order)
  if (own.id) others = others.neq('id', own.id)
  if (own.slug) others = others.neq('slug', own.slug)
  const { data, error } = await others.limit(1)
  if (error) return failed('order', error)
  return data.length > 0 ? refuse('admin.partners.orderTaken', 'order') : null
}

export async function createPartner(input: unknown): Promise<ActionResult<{ id: string }>> {
  const { stop, v, supabase } = await open(P.NewPartner, input)
  if (stop) return stop
  const refused = await orderRefused(supabase, v.order, { slug: v.slug })
  if (refused) return refused
  const row = {
    slug: v.slug,
    name_ru: v.nameRu,
    name_kk: v.nameKk ?? null,
    name_en: v.nameEn ?? null,
    kind: v.kind,
    website_url: v.website ?? null,
    sort_order: v.order,
    is_active: v.isActive,
  } satisfies Columns
  const { data, error } = await supabase.from('partners').insert(row).select('id').single()
  if (!error) {
    refresh()
    return { ok: true, data }
  }
  if (error.code !== '23505') return failed('create', error)
  // The very same partner is there: a second tap, or the answer to the first one got lost.
  const { data: twin } = await supabase
    .from('partners')
    .select('id, slug, name_ru, name_kk, name_en, kind, website_url, sort_order, is_active')
    .eq('slug', v.slug)
    .maybeSingle()
  const same = twin && Object.entries(row).every(([column, value]) => twin[column as keyof typeof row] === value)
  if (!same) return refuse('admin.partners.slugTaken', 'slug')
  refresh()
  return { ok: true, data: { id: twin.id } }
}

/** The form sends every field, a switch in the list only its own. */
export async function updatePartner(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(P.PartnerChange, input)
  if (stop) return stop
  const { partnerId, order } = v
  if (order !== undefined) {
    const refused = await orderRefused(supabase, order, { id: partnerId })
    if (refused) return refused
  }
  const { data, error } = await supabase
    .from('partners')
    .update({
      ...(v.slug !== undefined && { slug: v.slug }),
      ...(v.nameRu !== undefined && { name_ru: v.nameRu }),
      ...(v.nameKk !== undefined && { name_kk: v.nameKk }),
      ...(v.nameEn !== undefined && { name_en: v.nameEn }),
      ...(v.kind !== undefined && { kind: v.kind }),
      ...(v.website !== undefined && { website_url: v.website }),
      ...(order !== undefined && { sort_order: order }),
      ...(v.isActive !== undefined && { is_active: v.isActive }),
    })
    .eq('id', partnerId)
    .select('id')
    .maybeSingle()
  if (error) return failed('update', error)
  if (!data) return gone()
  if (order !== undefined) {
    // A certificate takes the order from here.
    const { error: unsorted } = await supabase
      .from('school_partners')
      .update({ sort_order: order })
      .eq('partner_id', partnerId)
    if (unsorted) return failed('sort', unsorted)
  }
  return done()
}

/**
 * The browser has put the file into the bucket, under a name of `partnerAssetPath`. It counts only when it is a picture
 * inside as well; what is none is taken away again. Older files stay: certificates point to them.
 */
export async function setPartnerAsset(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(P.PartnerPicture, input)
  if (stop) return stop
  const { data: partner, error: unread } = await supabase
    .from('partners')
    .select('slug')
    .eq('id', v.partnerId)
    .maybeSingle()
  if (unread) return failed('asset.read', unread)
  if (!partner) return gone()
  const type = P.typeOfAssetPath(v.path, partner.slug, v.asset)
  if (!type) return refuse('errors.invalid_input', 'path')

  const files = supabase.storage.from(P.PARTNER_FILE.bucket)
  const { data: file, error: missing } = await files.download(v.path)
  if (missing) {
    console.error({ scope: 'partners.asset.download', code: missing.name })
    return refuse('admin.partners.uploadFailed', v.asset)
  }
  const picture = await P.checkPicture(file)
  if (picture?.type !== type) {
    const { error: kept } = await files.remove([v.path])
    if (kept) console.error({ scope: 'partners.asset.remove', code: kept.name })
    return refuse('admin.partners.badFile', v.asset)
  }

  const { data, error } = await supabase
    .from('partners')
    .update(v.asset === 'seal' ? { seal_path: v.path } : { logo_path: v.path })
    .eq('id', v.partnerId)
    .select('id')
    .maybeSingle()
  if (error) return failed('asset', error)
  return data ? done() : gone()
}

/** «На грамотах · {school}», for the certificates from now on */
export async function setSchoolPartner(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(P.PartnerOfSchool, input)
  if (stop) return stop
  const links = supabase.from('school_partners')
  if (!v.on) {
    const { error } = await links.delete().eq('partner_id', v.partnerId).eq('school_id', v.schoolId)
    return error ? failed('off', error) : done()
  }
  const { data: partner, error: unread } = await supabase
    .from('partners')
    .select('sort_order')
    .eq('id', v.partnerId)
    .maybeSingle()
  if (unread) return failed('on.read', unread)
  if (!partner) return gone()
  const { error } = await links.upsert({
    partner_id: v.partnerId,
    school_id: v.schoolId,
    on_certificates: true,
    sort_order: partner.sort_order,
  })
  return error ? failed('on', error) : done()
}
