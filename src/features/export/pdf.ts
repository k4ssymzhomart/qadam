import 'server-only'
import { PdfFontsMissing, readPdfFonts } from '@/lib/pdf/fonts'
import { ExportRefused } from './http'

/**
 * Comes before a student's portfolio is opened: that is counted (300 an hour), and the student reads about it, so it must
 * not happen for a file that cannot be made. Without the fonts (`scripts/make-pdf-fonts.mjs`) the answer is 503.
 */
export async function needPdfFonts(): Promise<void> {
  try {
    await readPdfFonts()
  } catch (error) {
    if (!(error instanceof PdfFontsMissing)) throw error
    console.error({ scope: 'export.pdf', code: 'fonts_missing' })
    throw new ExportRefused(503, 'pdf_unavailable')
  }
}
