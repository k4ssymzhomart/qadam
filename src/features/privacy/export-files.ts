// The files in «Скачать мои данные» (P7-S15): the export names them, and these links open them for ten minutes.
import 'server-only'
import { z } from 'zod'
import { SIGNED_URL_FILE_S } from '@/config/limits'
import { signPaths } from '@/features/works/sign'
import type { createClient } from '@/lib/supabase/server'

const MyFiles = z.object({
  work_files: z.array(
    z.object({ id: z.string(), work_id: z.string(), file_name: z.string(), storage_path: z.string() }),
  ),
})
/** What Storage takes in one request */
const AT_ONCE = 1000

/** One entry of `files_signed` in the exported file */
export type SignedFile = { file_id: string; work_id: string; file_name: string; url: string; expires_at: string }

/**
 * `data`: what `export_my_data()` returned, so only files of works the caller wrote. The links are made with the caller's
 * own client, and Storage asks the database about each one. A file without a link is left out: the export has used one of
 * the five a day and is worth saving without it.
 */
export async function signMyFiles(
  supabase: Awaited<ReturnType<typeof createClient>>,
  data: unknown,
): Promise<SignedFile[]> {
  const files = MyFiles.safeParse(data).data?.work_files ?? []
  const expires_at = new Date(Date.now() + SIGNED_URL_FILE_S * 1000).toISOString()
  const signed: SignedFile[] = []
  for (let from = 0; from < files.length; from += AT_ONCE) {
    const part = files.slice(from, from + AT_ONCE)
    const links = await signPaths(
      supabase,
      part.map((file) => file.storage_path),
      SIGNED_URL_FILE_S,
    )
    for (const { id, work_id, file_name, storage_path } of part) {
      const link = links.get(storage_path)
      // `download` saves it under its own name, see signFile
      if (link) {
        const url = `${link}&download=${encodeURIComponent(file_name)}`
        signed.push({ file_id: id, work_id, file_name, url, expires_at })
      }
    }
  }
  return signed
}
