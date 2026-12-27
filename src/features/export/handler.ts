// The frame of every export route (P5 §5.7) [F5.4]: who asks, may they, one event for each file, and a refusal in words
// instead of a page of HTML. A route says who may and makes the file.
import 'server-only'
import { getLocale, getTranslations } from 'next-intl/server'
import { track } from '@/features/analytics/track'
import type { Locale } from '@/i18n/locales'
import { getViewer, type Viewer } from '@/lib/auth/viewer'
import { toCsv } from '@/lib/csv'
import { toXlsx } from '@/lib/xlsx'
import { exportError, ExportRefused, exportResponse, fileInfo, type ExportFile } from './http'
import type { ExportTable, Words } from './model'
import type { ExportFormat } from './types'

type Made = {
  format: ExportFormat
  /** «Портфолио», for the file name */
  label: string
  bytes: Uint8Array | string
}

export const exportRoute =
  <Context>(
    file: ExportFile,
    /** Who may ask at all: 403 for the others, before anything is read */
    may: (viewer: Viewer) => boolean,
    make: (request: Request, viewer: Viewer, context: Context) => Promise<Made>,
  ) =>
  async (request: Request, context: Context): Promise<Response> => {
    try {
      const viewer = await getViewer()
      if (!viewer) throw new ExportRefused(401, 'not_authenticated')
      if (!may(viewer)) throw new ExportRefused(403, 'forbidden')
      const { format, label, bytes } = await make(request, viewer, context)
      const { id: userId, role, schoolId, grade, locale } = viewer
      const userAgent = request.headers.get('user-agent')
      await track('export_created', { format, scope: file }, { userId, role, schoolId, grade, locale, userAgent })
      return exportResponse(bytes, fileInfo(file, label, format))
    } catch (error) {
      if (error instanceof ExportRefused) return exportError(error.status, error.key)
      // The place, not the message: that may hold a name or a title.
      const { name, stack } = error instanceof Error ? error : { name: typeof error, stack: undefined }
      console.error({ scope: `export.${file}`, code: name, at: /^\s+at .*$/m.exec(stack ?? '')?.[0].trim() })
      return exportError(500, 'generic')
    }
  }

/** In the language of the page the reader comes from */
export async function readWords(): Promise<Words> {
  const locale = (await getLocale()) as Locale
  return { locale, t: await getTranslations({ locale }) }
}

/** The same cells either way: XLSX for people, CSV for programs (docs/03 §16.2) */
export const writeTable = async (
  { columns, rows }: ExportTable,
  name: string,
  format: 'xlsx' | 'csv',
): Promise<Uint8Array | string> =>
  format === 'csv' ? toCsv([columns.map(({ header }) => header), ...rows]) : toXlsx([{ name, columns, rows }])
