// What the export routes answer with (P5 §5.7, docs/03 §16). A file and a refusal carry the same headers: no cache keeps
// them, no search engine lists them. A file name says what kind of file it is and the day, never whose it is.
import 'server-only'
import { z } from 'zod'
import { brand } from '@/config/brand'
import { almatyToday } from '@/lib/almaty'
import { dbError } from '@/lib/errors'
import type { ExportFormat } from './types'

const PRIVATE = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }

const CONTENT_TYPE: Record<ExportFormat, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv; charset=utf-8',
}

export type FileInfo = { contentType: string; asciiName: string; utf8Name: string }

/** RFC 8187 allows less than `encodeURIComponent` leaves alone. */
const encodeName = (name: string) =>
  encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

export function exportResponse(bytes: Uint8Array | string, { contentType, asciiName, utf8Name }: FileInfo): Response {
  return new Response(typeof bytes === 'string' ? bytes : Buffer.from(bytes), {
    headers: {
      ...PRIVATE,
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeName(utf8Name)}`,
    },
  })
}

/** `exportError(403, 'forbidden')` → `{ "error": "errors.forbidden" }`, which the page shows in the reader's language */
export const exportError = (status: number, key: string): Response =>
  Response.json({ error: `errors.${key}` }, { status, headers: PRIVATE })

/** What a file is about; the analytics know it as the `scope` */
export type ExportFile = 'portfolio' | 'shortlist' | 'participants'

/** `label` «Портфолио» → «Портфолио-2026-12-14.pdf»; what reads ASCII only gets `qadam-portfolio-2026-12-14.pdf`. */
export function fileInfo(file: ExportFile, label: string, format: ExportFormat): FileInfo {
  const day = almatyToday()
  return {
    contentType: CONTENT_TYPE[format],
    asciiName: `${brand.name.toLowerCase()}-${file}-${day}.${format}`,
    utf8Name: `${label}-${day}.${format}`,
  }
}

/** Thrown anywhere below a route: the answer is no, with this status and these words */
export class ExportRefused extends Error {
  constructor(
    readonly status: number,
    /** Without `errors.` */
    readonly key: string,
  ) {
    super(key)
  }
}

const STATUS: Record<string, number> = {
  not_authenticated: 401,
  forbidden: 403,
  student_not_found: 404,
  rate_limited: 429,
}

/** Passes on what the database says. A refusal that we know keeps its words; the code of anything else goes to the log. */
export function check(scope: string, error: { code: string; message: string } | null): void {
  if (!error) return
  const key = dbError(error).key.replace('errors.', '')
  if (STATUS[key]) throw new ExportRefused(STATUS[key], key)
  console.error({ scope: `export.${scope}`, code: error.code })
  throw new ExportRefused(500, 'load')
}

function asked<T>(schema: z.ZodType<T>, value: unknown): T {
  const { success, data } = schema.safeParse(value)
  if (!success) throw new ExportRefused(400, 'invalid_input')
  return data
}
/** One of the formats this route offers; anything else, or none, is a 400 */
export const readFormat = <const F extends ExportFormat>(request: Request, formats: readonly F[]): F =>
  asked(z.enum(formats), new URL(request.url).searchParams.get('format'))
/** An id from the path: what is no UUID never reaches the database */
export const readId = (id: string): string => asked(z.uuid(), id)
