// GET /api/export/students/[id]?format=pdf — the portfolio of a student who is open to committees (P5-S12) [F5.4]. Every
// page says who has downloaded it, and the student reads about it in «Кто смотрел мой профиль».
import { brand } from '@/config/brand'
import { exportRoute, readWords } from '@/features/export/handler'
import { ExportRefused, readFormat, readId } from '@/features/export/http'
import { portfolioDocument } from '@/features/export/model'
import { needPdfFonts } from '@/features/export/pdf'
import { getExportedStudent } from '@/features/export/queries'
import { formatShortDateWithYear } from '@/lib/dates'
import { renderPortfolioPdf } from '@/lib/pdf/portfolio'

export const maxDuration = 60

export const GET = exportRoute(
  'portfolio',
  (viewer) => viewer.isCommittee || viewer.isAdmin,
  async (request, viewer, { params }: { params: Promise<{ id: string }> }) => {
    const id = readId((await params).id)
    const format = readFormat(request, ['pdf'])
    await needPdfFonts()
    const [words, student] = await Promise.all([readWords(), getExportedStudent(id)])
    if (!student) throw new ExportRefused(404, 'student_not_found')
    const now = new Date()
    const watermark = words.t('committee.watermark', {
      // The admin has no institution, not even the one of an earlier seat.
      institution: (viewer.isCommittee && viewer.institution) || brand.name,
      date: formatShortDateWithYear(now, words.locale),
    })
    return {
      format,
      label: words.t('export.filename.portfolio'),
      bytes: await renderPortfolioPdf(portfolioDocument(student, words, { now, watermark })),
    }
  },
)
