// Input of ./actions (prompt P6 §5.5). The form of a campaign runs the same check in the browser, so that a mistake has the
// same words in both places. The form of `/go`: ./go-schemas.
import { z } from 'zod'
import { almatyIso } from '@/features/hackathons/schemas'
import { addErrors, errorsOf, type FieldErrors } from '@/features/works/field-errors'
import { fits, tidyLine } from '@/features/works/text'
import { latinLetters } from '@/lib/code-letters'
import { CAMPAIGN_SLUG } from './config'

const id = z.uuid()
const text = (value: FormDataEntryValue | null) => (typeof value === 'string' ? value : '')
/** «Проверьте введённые данные»: for what our own forms cannot send */
const INVALID = 'errors.invalid_input'

// A campaign -------------------------------------------------------------------------------------------------------

export const CAMPAIGN_TITLE = { min: 3, max: 120 } as const
/** The item and the place, on the card of the student and on the green screen */
export const CAMPAIGN_LABEL_MAX = 80
export const COUPONS_MAX = 100_000
const ELIGIBLE = ['student', 'teacher'] as const

const labels = z.object({ ru: z.string(), kk: z.string(), en: z.string() })
type Labels = z.infer<typeof labels>
const settings = {
  title: z.string(),
  prize_label: labels,
  redeem_location: labels,
  registration_starts_at: z.string(),
  registration_ends_at: z.string(),
  redeem_starts_at: z.string(),
  redeem_ends_at: z.string(),
  max_coupons: z.string(),
  eligible_roles: z.array(z.string()),
  require_telegram: z.boolean(),
  initiative_id: z.string(),
}
const create = { slug: z.string(), school_id: z.string(), ...settings }
type Settings = z.infer<z.ZodObject<typeof settings>>
type LabelField = `${'prize_label' | 'redeem_location'}.${keyof Labels}`
export type CampaignField = Exclude<keyof typeof create, 'prize_label' | 'redeem_location'> | LabelField

/**
 * The fields carry the names of the columns; the words of an item and a place are `prize_label.ru`, `prize_label.kk`, … A
 * mistake comes back under the same name. A time is one field (`2026-12-28T08:00`) or a date and a time that share the name,
 * the date first.
 */
export function campaignForm(form: FormData): z.infer<z.ZodObject<typeof create>> {
  const one = (name: CampaignField) => text(form.get(name))
  const time = (name: CampaignField) => form.getAll(name).map(text).filter(Boolean).join('T')
  const words = (name: 'prize_label' | 'redeem_location') => ({
    ru: one(`${name}.ru`),
    kk: one(`${name}.kk`),
    en: one(`${name}.en`),
  })
  return {
    slug: one('slug'),
    school_id: one('school_id'),
    title: one('title'),
    prize_label: words('prize_label'),
    redeem_location: words('redeem_location'),
    registration_starts_at: time('registration_starts_at'),
    registration_ends_at: time('registration_ends_at'),
    redeem_starts_at: time('redeem_starts_at'),
    redeem_ends_at: time('redeem_ends_at'),
    max_coupons: one('max_coupons'),
    eligible_roles: form.getAll('eligible_roles').map(text),
    require_telegram: form.get('require_telegram') === 'on',
    initiative_id: one('initiative_id'),
  }
}

// The texts under a field name the limits from above; some are those of other forms that have the same ones.
const isId = (value: string) => id.safeParse(value).success
const wrongTime = (value: string) => almatyIso(value) === null && 'hackathons.builder.errDate'
/** All four times have the same shape and the same offset, so they compare as text. */
const wrongEnd = (start: string, end: string) =>
  wrongTime(end) || (!wrongTime(start) && end <= start && 'launch.admin.errWindow')
const wrongLabels = <Name extends 'prize_label' | 'redeem_location'>(name: Name, words: Labels) =>
  ({
    [`${name}.ru`]: !fits(tidyLine(words.ru), 1, CAMPAIGN_LABEL_MAX) && 'launch.admin.errRussian',
    [`${name}.kk`]: tidyLine(words.kk).length > CAMPAIGN_LABEL_MAX && INVALID,
    [`${name}.en`]: tidyLine(words.en).length > CAMPAIGN_LABEL_MAX && INVALID,
  }) as Record<`${Name}.${keyof Labels}`, string | false>

/** Everything that is wrong at once, top to bottom */
const checkSettings = (v: Settings): FieldErrors<CampaignField> =>
  errorsOf({
    title: !fits(tidyLine(v.title), CAMPAIGN_TITLE.min, CAMPAIGN_TITLE.max) && 'volunteer.form.errors.title',
    ...wrongLabels('prize_label', v.prize_label),
    ...wrongLabels('redeem_location', v.redeem_location),
    registration_starts_at: wrongTime(v.registration_starts_at),
    registration_ends_at: wrongEnd(v.registration_starts_at, v.registration_ends_at),
    redeem_starts_at: wrongTime(v.redeem_starts_at),
    redeem_ends_at: wrongEnd(v.redeem_starts_at, v.redeem_ends_at),
    max_coupons:
      !(/^\d{1,6}$/.test(v.max_coupons.trim()) && stock(v) >= 1 && stock(v) <= COUPONS_MAX) && 'launch.admin.errStock',
    eligible_roles: v.eligible_roles.some((role) => !isEligible(role)) && INVALID,
    initiative_id: v.initiative_id !== '' && !isId(v.initiative_id) && INVALID,
  })

const stock = (v: Pick<Settings, 'max_coupons'>) => Number(v.max_coupons)
const isEligible = (role: string): role is (typeof ELIGIBLE)[number] => ELIGIBLE.some((r) => r === role)
/** A language without words is left out: the readers fall back to Russian. */
const wordsOf = ({ ru, kk, en }: Labels) => ({
  ru: tidyLine(ru),
  ...(tidyLine(kk) && { kk: tidyLine(kk) }),
  ...(tidyLine(en) && { en: tidyLine(en) }),
})

/** The columns, ready for insert or update. The times are read on the clock of Almaty, whatever the laptop thinks. */
const rowOf = (v: Settings) => {
  const roles = ELIGIBLE.filter((role) => v.eligible_roles.includes(role))
  return {
    title: tidyLine(v.title),
    prize_label: wordsOf(v.prize_label),
    redeem_location: wordsOf(v.redeem_location),
    registration_starts_at: almatyIso(v.registration_starts_at)!,
    registration_ends_at: almatyIso(v.registration_ends_at)!,
    redeem_starts_at: almatyIso(v.redeem_starts_at)!,
    redeem_ends_at: almatyIso(v.redeem_ends_at)!,
    max_coupons: stock(v),
    eligible_roles: roles.length > 0 ? roles : [ELIGIBLE[0]],
    require_telegram: v.require_telegram,
    initiative_id: v.initiative_id || null,
  }
}

/** `createCampaign`: `campaignSchema.safeParse(campaignForm(formData))`, mistakes through `formError` */
export const campaignSchema = z
  .object(create)
  .superRefine((v, ctx) =>
    addErrors(ctx, {
      ...errorsOf({
        slug: !CAMPAIGN_SLUG.test(v.slug.trim()) && 'admin.schools.slugHint',
        school_id: !isId(v.school_id) && 'teacher.school.chooseMissing',
      }),
      ...checkSettings(v),
    }),
  )
  .transform((v) => ({ slug: v.slug.trim(), school_id: v.school_id, ...rowOf(v) }))

/** `updateCampaign`: the slug is printed and the school owns the accounts, so both stay as they are. */
export const campaignUpdateSchema = z
  .object(settings)
  .superRefine((v, ctx) => addErrors(ctx, checkSettings(v)))
  .transform(rowOf)

// Running a campaign -----------------------------------------------------------------------------------------------

/** `issueProbeCoupon`, `resetCampaignTestData` */
export const campaignIdSchema = z.object({ campaignId: id })

/** `setCampaignSwitches`: start, stop, reopen; pause and resume. A campaign never goes back to a draft. */
export const switchSchema = z
  .object({
    campaignId: id,
    status: z.enum(['live', 'closed']).optional(),
    issuancePaused: z.boolean().optional(),
  })
  .refine((v) => v.status !== undefined || v.issuancePaused !== undefined)

/** `grantCampaignCoordinator` and `revokeCampaignCoordinator` */
export const coordinatorSchema = z.object({ campaignId: id, userId: id })
export const revokeCoordinatorSchema = z.object({ grantId: id })

export const modeSchema = z.object({ campaignId: id, mode: z.enum(['test', 'live']) })

/**
 * Staff may type the letters of a code in Cyrillic. Names and addresses stay as they are: they hold no digits, or a dot, and
 * never the letters of two alphabets.
 */
const searched = (query: string) => {
  const tidy = tidyLine(query)
  const latin = latinLetters(tidy)
  const isCode = /\d/.test(tidy) || (/[a-z]/i.test(tidy) && /\p{Script=Cyrillic}/u.test(tidy))
  return isCode && /^[0-9A-Z -]+$/.test(latin) ? latin : tidy
}
/** `findCoupons`: a first name, a code or the start of an address */
export const findSchema = z.object({
  campaignId: id,
  query: z.string().transform(searched).pipe(z.string().min(3).max(60)),
})

const VOID_REASON = { min: 3, max: 300 } as const
/** `voidCoupon`: a reason is asked for, except for taking it back */
export const voidSchema = z
  .object({ couponId: id, reason: z.string().optional(), reinstate: z.boolean() })
  .transform((v) => ({ ...v, reason: tidyLine(v.reason ?? '') || undefined }))
  .superRefine((v, ctx) => {
    const { reason = '' } = v
    const missing = !v.reinstate && !fits(reason, VOID_REASON.min, Infinity)
    addErrors(
      ctx,
      errorsOf({ reason: (missing && 'errors.reason_required') || (reason.length > VOID_REASON.max && INVALID) }),
    )
  })
