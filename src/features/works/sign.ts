// Signed links to the private bucket `work-files` (P4 §5.4). They are made with the viewer's own client, so Storage asks the
// database whether this person may read the work (`can_view_work`); guests use the anonymous client. Never the secret key.
import 'server-only'
import { SIGNED_URL_COVER_S, SIGNED_URL_FILE_S } from '@/config/limits'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>
export const WORK_BUCKET = 'work-files'

/** A file as `get_work` and `showcase_work` return it. `file_name` is null when this viewer may not see it (N5). */
export type StoredFile = {
  id: string
  position: number
  file_name: string | null
  mime_type: string
  size_bytes: number
  storage_path: string
}

/**
 * Covers and thumbnails of a whole page in one call, by their path. What is missing or not readable is absent, and so is
 * everything when Storage does not answer: a page without its pictures still works.
 */
export async function signPaths(
  supabase: Client,
  paths: (string | null)[],
  seconds: number = SIGNED_URL_COVER_S,
): Promise<Map<string, string>> {
  const wanted = [...new Set(paths.filter((path) => path !== null))]
  if (wanted.length === 0) return new Map()
  const { data, error } = await supabase.storage.from(WORK_BUCKET).createSignedUrls(wanted, seconds)
  if (error) {
    console.error({ scope: 'works.sign', code: error.name })
    return new Map()
  }
  return new Map(data.flatMap(({ path, signedUrl }) => (path && signedUrl ? [[path, signedUrl] as const] : [])))
}

/** One file for ten minutes: to look at, or saved under the name `download`. null when it is gone or not readable. */
export async function signFile(supabase: Client, path: string, download?: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(WORK_BUCKET).createSignedUrl(path, SIGNED_URL_FILE_S)
  if (error) {
    console.error({ scope: 'works.sign', code: error.name })
    return null
  }
  // The `download` option of storage-js 2.120 encodes the name twice, and «Отчёт.pdf» would be saved as «%D0%9E…».
  return download === undefined ? data.signedUrl : `${data.signedUrl}&download=${encodeURIComponent(download)}`
}
