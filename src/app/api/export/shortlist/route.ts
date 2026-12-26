// GET /api/export/shortlist?format=xlsx|csv — my shortlist as a table (P5-S13) [F5.4]. Each student on it reads that their
// portfolio was opened, and each counts among the 300 an hour.
import { exportRoute, readWords, writeTable } from '@/features/export/handler'
import { readFormat } from '@/features/export/http'
import { shortlistTable } from '@/features/export/model'
import { getExportedShortlist } from '@/features/export/queries'

export const maxDuration = 60

export const GET = exportRoute(
  'shortlist',
  (viewer) => viewer.isCommittee,
  async (request, viewer) => {
    const format = readFormat(request, ['xlsx', 'csv'])
    const [words, rows] = await Promise.all([readWords(), getExportedShortlist(viewer)])
    const label = words.t('export.filename.shortlist')
    return { format, label, bytes: await writeTable(shortlistTable(rows, words), label, format) }
  },
)
