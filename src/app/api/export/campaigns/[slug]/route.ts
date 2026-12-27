// GET /api/export/campaigns/[slug]?format=csv — every coupon of a launch, for the report after the event (prompt P6 §5.7,
// docs/04 §12.3). The database writes the audit; the analytics know no such file.
import { readWords } from '@/features/export/handler'
import { ExportRefused, exportError, exportResponse, readFormat } from '@/features/export/http'
import { logFailure } from '@/features/launch/log'
import { getCampaignExport } from '@/features/launch/queries'
import { printedCode } from '@/features/launch/texts'
import { formatClockSeconds } from '@/features/launch/time'
import { almatyToday } from '@/lib/almaty'
import { getViewer } from '@/lib/auth/viewer'
import { toCsv } from '@/lib/csv'

export const maxDuration = 60

const STATUS = {
  active: 'launch.coupon.active',
  redeemed: 'launch.shift.tagRedeemed',
  void: 'launch.shift.tagVoid',
} as const
const SOURCE = {
  screen: 'launch.stats.sourceScreen',
  poster: 'launch.stats.sourcePoster',
  link: 'launch.stats.sourceLink',
  inapp: 'launch.stats.sourceInapp',
} as const
const isSource = (source: string | null): source is keyof typeof SOURCE =>
  source !== null && Object.hasOwn(SOURCE, source)

/** «2026-12-28 11:02:31» in Almaty: a program can sort it, a person can read it */
const moment = (time: string | null) => time && `${almatyToday(new Date(time))} ${formatClockSeconds(time)}`

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  try {
    const viewer = await getViewer()
    if (!viewer) throw new ExportRefused(401, 'not_authenticated')
    if (!viewer.isAdmin && !viewer.isSchoolAdmin) throw new ExportRefused(403, 'forbidden')
    const format = readFormat(request, ['csv'])
    const { slug } = await params
    const [{ t }, coupons] = await Promise.all([readWords(), getCampaignExport(viewer, slug)])
    if (coupons === null) throw new ExportRefused(404, 'campaign_not_found')
    if (coupons === 'forbidden') throw new ExportRefused(403, 'forbidden')

    const headers = [
      t('export.columns.code'),
      t('export.columns.status'),
      t('launch.csv.mode'),
      t('launch.csv.issued'),
      t('launch.shift.tagRedeemed'),
      t('common.role.coordinator'),
      t('export.columns.grade'),
      t('launch.stats.source'),
      t('launch.csv.ttc'),
    ]
    const rows = coupons.map((coupon) => [
      printedCode(coupon.short_code),
      t(STATUS[coupon.status]),
      t(coupon.is_test ? 'launch.admin.modeTest' : 'launch.admin.modeLive'),
      moment(coupon.issued_at),
      moment(coupon.redeemed_at),
      coupon.coordinator,
      coupon.holder_grade,
      t(isSource(coupon.entry_source) ? SOURCE[coupon.entry_source] : 'launch.stats.sourceUnknown'),
      coupon.time_to_coupon_ms === null ? null : Math.round(coupon.time_to_coupon_ms / 1000),
    ])
    const name = `campaign-${slug}.${format}`
    return exportResponse(toCsv([headers, ...rows]), {
      contentType: 'text/csv; charset=utf-8',
      asciiName: name,
      utf8Name: name,
    })
  } catch (error) {
    if (error instanceof ExportRefused) return exportError(error.status, error.key)
    const { code, name } = Object(error) as { code?: string; name?: string }
    logFailure('export', { code: code ?? name })
    return exportError(500, 'generic')
  }
}
