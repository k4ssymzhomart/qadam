// GET /api/export/portfolio?format=pdf|xlsx — my own portfolio to take along (P5-S17) [F5.4, F1.2]. No watermark, and
// nobody reads about it: it is made from my own rows.
import { getOwnDetail } from '@/features/committee/own-portfolio'
import { exportRoute, readWords } from '@/features/export/handler'
import { readFormat } from '@/features/export/http'
import { portfolioDocument, portfolioSheets, readStudent } from '@/features/export/model'
import { needPdfFonts } from '@/features/export/pdf'
import { renderPortfolioPdf } from '@/lib/pdf/portfolio'
import { toXlsx } from '@/lib/xlsx'

export const maxDuration = 60

export const GET = exportRoute(
  'portfolio',
  (viewer) => viewer.role === 'student',
  async (request, viewer) => {
    const format = readFormat(request, ['pdf', 'xlsx'])
    if (format === 'pdf') await needPdfFonts()
    const now = new Date()
    const [words, { detail, schoolYear }] = await Promise.all([readWords(), getOwnDetail(viewer, now)])
    const student = readStudent(detail)
    return {
      format,
      label: words.t('export.filename.portfolio'),
      bytes:
        format === 'pdf'
          ? await renderPortfolioPdf(portfolioDocument(student, words, { now, schoolYear }))
          : await toXlsx(portfolioSheets(student, words, schoolYear)),
    }
  },
)
