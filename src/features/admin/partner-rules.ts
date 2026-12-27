// Partners of the certificates (P7-S3) [F4.2, P2.3]: input of the form, and what a picture has to be. Isomorphic: the form
// asks before it uploads, the action asks the stored file again. RLS lets only the admin write.
import { z } from 'zod'
import { parseWorkLink } from '@/features/works/links'
import { tidyLine } from '@/features/works/text'

export const PARTNER_KINDS = ['school', 'company', 'sports_club', 'venue', 'other'] as const
export type PartnerKind = (typeof PARTNER_KINDS)[number]
export const PARTNER_NAME = { min: 2, max: 160 } as const
export const PARTNER_ORDER = { min: 0, max: 999 } as const

/** A partner as the form shows it: every text as a string, the order as a number */
export type PartnerRow = {
  id: string
  slug: string
  /** In the language of the reader */
  name: string
  nameRu: string
  nameKk: string
  nameEn: string
  kind: PartnerKind
  website: string
  order: number
  isActive: boolean
  sealUrl: string | null
  logoUrl: string | null
  /** The schools on whose certificates it stands, by id */
  onCertificatesOf: string[]
}

// Input ------------------------------------------------------------------------------------------------------

const line = z.string().transform(tidyLine)
/** An empty field takes the name away: the certificate then uses the Russian one. */
const optionalName = line.pipe(z.string().max(PARTNER_NAME.max)).transform((v) => v || null)
/** The address as the browser reads it, without a name and password in front of the host */
const website = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (!v) return null
    const link = parseWorkLink(v)
    if (!link) ctx.addIssue({ code: 'custom', params: { key: 'volunteer.form.errors.url' } })
    return link?.url ?? null
  })
const digits = (v: unknown) => (typeof v === 'string' && /^\s*\d{1,3}\s*$/.test(v) ? Number(v) : v)

// In the order of the form, so the first problem is the topmost one
const fields = {
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{2,40}$/),
  nameRu: line.pipe(z.string().min(PARTNER_NAME.min).max(PARTNER_NAME.max)),
  nameKk: optionalName.optional(),
  nameEn: optionalName.optional(),
  kind: z.enum(PARTNER_KINDS),
  website: website.optional(),
  order: z.preprocess(digits, z.number().int().min(PARTNER_ORDER.min).max(PARTNER_ORDER.max)),
  isActive: z.boolean(),
}
export type PartnerField = keyof typeof fields
export const NewPartner = z.object(fields)
/** What is left out stays as it is, so the switch «Активен» sends `isActive` alone. */
export const PartnerChange = z.object({ partnerId: z.uuid(), ...z.object(fields).partial().shape })
export const PartnerPicture = z.object({
  partnerId: z.uuid(),
  asset: z.enum(['seal', 'logo']),
  path: z.string().max(200),
})
export const PartnerOfSchool = z.object({ partnerId: z.uuid(), schoolId: z.uuid(), on: z.boolean() })

// Pictures ---------------------------------------------------------------------------------------------------

export type PartnerAsset = z.output<typeof PartnerPicture>['asset']
/** The bucket `partner-assets` refuses anything else too, but it believes the type that the browser names. */
export const PARTNER_FILE = { bucket: 'partner-assets', maxBytes: 1024 * 1024, accept: 'image/png,image/jpeg' } as const
const MIME = { png: 'image/png', jpg: 'image/jpeg' } as const
type PictureType = keyof typeof MIME

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const JPEG = [0xff, 0xd8, 0xff]
/** By the first bytes: the name and the type of a file say only what somebody claims. */
export function pictureType(bytes: Uint8Array): PictureType | null {
  const begins = (signature: number[]) => signature.every((byte, i) => bytes[i] === byte)
  return begins(PNG) ? 'png' : begins(JPEG) ? 'jpg' : null
}

/** The name of the last part of a PNG, and the marker in front of the data of a JPEG */
const [IEND, SCAN] = [0x49454e44, 0xffda]
/**
 * A browser also draws what has arrived of a picture, so the end of the file has to be there. More may follow it: some
 * cameras write there too.
 */
function isWhole(bytes: Uint8Array, type: PictureType): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const size = view.byteLength
  if (type === 'png') {
    // Part after part: the length of the data, its name, the data, a sum
    let at = PNG.length
    while (at + 8 <= size && view.getUint32(at + 4) !== IEND) at += 12 + view.getUint32(at)
    return at + 8 <= size
  }
  // The end is looked for behind the header: the small picture that a photo carries in there has one of its own.
  let at = 2
  while (at + 4 <= size && view.getUint16(at) !== SCAN) {
    const isMarker = bytes[at] === 0xff && bytes[at + 1] !== 0xff && bytes[at + 1] !== 0
    at += isMarker ? 2 + view.getUint16(at + 2) : 1
  }
  return bytes.some((byte, i) => i > at && byte === 0xd9 && bytes[i - 1] === 0xff)
}

/** For the form before the upload, and for the action after it. null: «Нужен PNG или JPEG до 1 МБ.» */
export async function checkPicture(file: Blob): Promise<{ type: PictureType; mime: string } | null> {
  if (file.size > PARTNER_FILE.maxBytes) return null
  const bytes = new Uint8Array(await file.arrayBuffer())
  const type = pictureType(bytes)
  return type && isWhole(bytes, type) ? { type, mime: MIME[type] } : null
}

/**
 * Where a new picture goes: a name of its own every time. The certificates that exist remember only the path of the seal,
 * and «выданные грамоты не меняются» holds as long as nobody writes over that file.
 */
export const partnerAssetPath = (slug: string, asset: PartnerAsset, type: PictureType): string =>
  `${slug}/${asset}-${crypto.randomUUID()}.${type}`

/** The type of the picture when `partnerAssetPath` can have given this path to this partner */
export function typeOfAssetPath(path: string, slug: string, asset: PartnerAsset): PictureType | null {
  const [folder, name, ...more] = path.split('/')
  if (folder !== slug || name === undefined || more.length > 0) return null
  const [, id, type] = /^\w+-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.(png|jpg)$/.exec(name) ?? []
  return name === `${asset}-${id}.${type}` ? (type as PictureType) : null
}
