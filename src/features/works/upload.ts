'use client'
// Files go from the browser straight to the private bucket (P4 §5.4). Storage asks the database whether this person may
// edit the work. Guests can read what a request leaves behind, so nothing in it names the file or the person.
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'

const BUCKET = 'work-files'
/** So long without a sign of life means that the connection is gone, whatever the phone says. */
const STALLED_MS = 60_000

type Refusal = 'aborted' | 'network' | 'signed_out' | 'forbidden' | 'too_big' | 'failed'
export type UploadResult = { ok: true } | { ok: false; reason: Refusal }

type Upload = {
  /** From `buildStoragePath`; a new one for every attempt */
  path: string
  blob: Blob
  mime: string
  /** 0–100; null while nobody can tell */
  onProgress?: (percent: number | null) => void
  signal?: AbortSignal
}

const no = (reason: Refusal): UploadResult => ({ ok: false, reason })
const isAborted = (signal: AbortSignal | undefined) => signal?.aborted === true

export async function uploadToWork(upload: Upload): Promise<UploadResult> {
  const { path, blob, mime, onProgress, signal } = upload
  // Asked for right before every upload: an hour-old token is exchanged for a fresh one here
  const { data, error } = await createClient().auth.getSession()
  if (isAborted(signal)) return no('aborted')
  if (!data.session) return no(isAuthRetryableFetchError(error) ? 'network' : 'signed_out')

  const status = await send(upload, data.session.access_token)
  if (isAborted(signal)) return no('aborted')
  if (status === null) return no('network')
  if (status > 0 && status < 500) return resultOf(status)
  if (!navigator.onLine) return no('network')

  // Something between the page and Storage does not like the request: once more the way the library sends it
  onProgress?.(null)
  const sent = createClient()
    .storage.from(BUCKET)
    // a nameless Blob: from a `File` the library would also send its name
    .upload(path, new Blob([blob], { type: mime }), { contentType: mime, upsert: false })
  const answer = await Promise.race([sent, whenAborted(signal)])
  if (answer === 'aborted') {
    // This one cannot be stopped, so what still arrives is taken away again
    void sent.then(() => removeFromWork([path]))
    return no('aborted')
  }
  return answer.error ? resultOf(Number(answer.error.statusCode ?? 0)) : { ok: true }
}

function resultOf(status: number): UploadResult {
  // Taken: nobody else draws the same random path, so our own first attempt has arrived
  if ((status >= 200 && status < 300) || status === 409) return { ok: true }
  if (status === 0) return no('network')
  if (status === 401 || status === 403) return no('forbidden')
  return no(status === 413 ? 'too_big' : 'failed')
}

/**
 * One POST with progress, which `storage.upload()` does not report. Answers the status: 0 when the request failed, null
 * when it stood still for so long that it was given up.
 */
function send({ path, blob, mime, onProgress, signal }: Upload, token: string): Promise<number | null> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest()
    const stop = () => xhr.abort()
    let gaveUp = false
    const giveUp = () => {
      gaveUp = true
      stop()
    }
    let stalled = setTimeout(giveUp, STALLED_MS)
    xhr.open('POST', `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`)
    xhr.setRequestHeader('authorization', `Bearer ${token}`)
    xhr.setRequestHeader('apikey', process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!)
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.setRequestHeader('content-type', mime)
    xhr.setRequestHeader('cache-control', 'max-age=3600')
    xhr.upload.onprogress = (event) => {
      clearTimeout(stalled)
      stalled = setTimeout(giveUp, STALLED_MS)
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100))
    }
    // after every end: an answer, no connection, `abort()`
    xhr.onloadend = () => {
      clearTimeout(stalled)
      signal?.removeEventListener('abort', stop)
      resolve(gaveUp ? null : statusOf(xhr))
    }
    signal?.addEventListener('abort', stop)
    xhr.send(blob)
  })
}

/** Storage says 400 to nearly everything and writes what it means into the body. */
function statusOf(xhr: XMLHttpRequest): number {
  if (xhr.status !== 400) return xhr.status
  try {
    return Number((JSON.parse(xhr.responseText) as { statusCode?: string }).statusCode) || 400
  } catch {
    return 400
  }
}

const whenAborted = (signal: AbortSignal | undefined) =>
  new Promise<'aborted'>((resolve) => signal?.addEventListener('abort', () => resolve('aborted'), { once: true }))

/** Objects that no row of the work names. Never fails: what stays behind is for the nightly clean-up (P7). */
export async function removeFromWork(paths: string[]): Promise<void> {
  if (paths.length === 0) return
  await createClient()
    .storage.from(BUCKET)
    .remove(paths)
    .catch(() => {})
}

/**
 * Whether a file was registered although the answer got lost: the id of its row, null when there is none, `undefined`
 * when the database does not answer either.
 */
export async function findUploaded(path: string): Promise<string | null | undefined> {
  const { data, error } = await createClient().from('work_files').select('id').eq('storage_path', path).maybeSingle()
  return error ? undefined : (data?.id ?? null)
}
