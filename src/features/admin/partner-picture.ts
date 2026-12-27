'use client'
// The seal and the logo of a partner on their way into the bucket (P7-S3) [F4.2]: from the browser straight to Storage.
import { canvasTellsTheTruth } from '@/features/works/compress'
import { createClient } from '@/lib/supabase/client'
import { checkPicture, PARTNER_FILE, partnerAssetPath, type PartnerAsset } from './partner-rules'

/** Tried from the top until the file is light. 56 pt on a certificate are 280 px at 360 dpi. */
const HEIGHTS = [400, 320, 240]
/** A seal stands in every certificate, so its weight is the weight of each of them. */
const LIGHT = 60 * 1024
/** The place of a seal on a certificate is 90 pt wide and 56 high. */
const WIDE = 90 / 56
const QUALITY = 0.85
/** So long for a file of this size means that the connection is gone; the form cannot be closed while it waits. */
const PATIENCE_MS = 30_000

export type Picture = NonNullable<Awaited<ReturnType<typeof checkPicture>>> & {
  blob: Blob
  /** For the form, before the file has an address */
  preview: string
}

/** What the admin has picked, made small. null: no PNG or JPEG by its first bytes, above 1 MB, cut off, or broken inside. */
export async function readPicture(file: Blob): Promise<Picture | null> {
  if (!(await checkPicture(file))) return null
  const blob = await shrink(file)
  const picture = blob && (await checkPicture(blob)) // it may be another type now
  return picture && { ...picture, blob, preview: await asDataUrl(blob) }
}

/** The path for `setPartnerAsset`, or null when the file has not arrived. */
export async function uploadPicture(slug: string, asset: PartnerAsset, picture: Picture): Promise<string | null> {
  const { blob, type, mime } = picture
  const path = partnerAssetPath(slug, asset, type)
  const sent = createClient()
    .storage.from(PARTNER_FILE.bucket)
    .upload(path, blob, { contentType: mime, cacheControl: '300', upsert: false })
    .then(({ error }) => !error)
    .catch(() => false)
  const late = new Promise<false>((resolve) => setTimeout(resolve, PATIENCE_MS, false))
  return (await Promise.race([sent, late])) ? path : null
}

/**
 * A new picture: turned the right way up (a PDF ignores what a phone notes about that), without the place and the phone of
 * a photo. What has transparent parts stays a PNG; anything else is a JPEG, which is lighter, and `PartnerSeals` does not
 * paint its ground white on violet.
 */
async function shrink(file: Blob): Promise<Blob | null> {
  if (!canvasTellsTheTruth()) return null
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    let small: Blob | null = null
    for (const height of HEIGHTS) {
      small = await draw(image, height)
      if (!small || small.size <= LIGHT) break
    }
    return small
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

function draw(image: HTMLImageElement, height: number): Promise<Blob | null> {
  const { naturalWidth, naturalHeight } = image
  const scale = Math.min(1, height / naturalHeight, (height * WIDE) / naturalWidth)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(naturalHeight * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
  const seeThrough = data.some((value, i) => i % 4 === 3 && value < 250)
  return new Promise((done) => canvas.toBlob(done, seeThrough ? 'image/png' : 'image/jpeg', QUALITY))
}

const asDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
