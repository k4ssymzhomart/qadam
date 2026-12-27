// The PDFs of certificates that have been drawn already (P7 §5.8): private bucket `certificates`, one file per language in
// `<recipient_id>/<code>/`. It saves work and decides nothing: whether somebody may read a certificate, and whether it is
// still valid, is settled before it is asked. Storage that fails or does not answer costs a moment, never the download.
import 'server-only'
import type { Locale } from '@/i18n/locales'
import type { createAdminClient } from '@/lib/supabase/admin'

type Admin = ReturnType<typeof createAdminClient>
export type KeptCertificate = { id: string; code: string; recipient_id: string }

const BUCKET = 'certificates'
const WITHIN_MS = 3_000

/** What `certificates.pdf_path` holds as soon as there is a file */
const folderOf = ({ recipient_id, code }: KeptCertificate) => `${recipient_id}/${code}/`

type Answer<T> = { data: T | null; error: unknown }
type Failure = { name?: string; code?: string; status?: number }

/** One step of the cache; null when it fails or takes too long. The log names the step and never the path. */
async function attempt<T>(step: string, work: PromiseLike<Answer<T>>): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<Answer<T>>((resolve) => {
    timer = setTimeout(() => resolve({ data: null, error: { code: 'timeout' } }), WITHIN_MS)
  })
  const { data, error } = await Promise.race([work, late]).catch((thrown: unknown) => ({ data: null, error: thrown }))
  clearTimeout(timer)
  if (!error) return data
  const { name, code, status } = error as Failure
  // The first download in another language finds no file yet.
  if (code !== 'NoSuchKey') console.error({ scope: `certificates.cache.${step}`, code: code ?? name, status })
  return null
}

/** Null when there is no such file, or none that is a PDF */
export async function readCertificatePdf(
  admin: Admin,
  certificate: KeptCertificate,
  lang: Locale,
): Promise<Uint8Array | null> {
  const file = await attempt('read', admin.storage.from(BUCKET).download(`${folderOf(certificate)}${lang}.pdf`))
  if (!file) return null
  const bytes = new Uint8Array(await file.arrayBuffer())
  return new TextDecoder().decode(bytes.subarray(0, 5)) === '%PDF-' ? bytes : null
}

/** Two people at once draw the same file, and the later one replaces it. */
export async function keepCertificatePdf(
  admin: Admin,
  certificate: KeptCertificate,
  lang: Locale,
  bytes: Uint8Array,
): Promise<void> {
  const bucket = admin.storage.from(BUCKET)
  const folder = folderOf(certificate)
  const path = `${folder}${lang}.pdf`
  const kept = await attempt('keep', bucket.upload(path, bytes, { upsert: true, contentType: 'application/pdf' }))
  if (!kept) return
  const valid = await attempt(
    'mark',
    admin
      .from('certificates')
      .update({ pdf_path: folder })
      .eq('id', certificate.id)
      .eq('status', 'issued')
      .eq('recipient_id', certificate.recipient_id)
      .select('id'),
  )
  // Revoked while it was being drawn: whoever did that has emptied the folder before this file came.
  if (valid?.length === 0) await attempt('drop', bucket.remove([path]))
}
