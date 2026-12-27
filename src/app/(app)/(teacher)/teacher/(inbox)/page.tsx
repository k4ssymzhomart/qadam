import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { PicturePage } from '@/components/shell/picture-page'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { StatusPill } from '@/components/ui/status-pill'
import { brand } from '@/config/brand'
import { getWaitingCounts } from '@/features/admin/queries'
import { getMyAwards } from '@/features/certificates/awards'
import { ReapplyForm } from '@/features/onboarding/components/reapply-form'
import { getActiveSchools } from '@/features/onboarding/queries'
import { Inbox } from '@/features/reviews/components/inbox'
import { DotInStep } from '@/features/reviews/components/inbox-dot'
import { getTeacherInbox } from '@/features/reviews/queries'
import { TelegramLinkButton } from '@/features/telegram/components/telegram-link-button'
import { getTelegramOffer } from '@/features/telegram/queries'
import { RefreshOnReturn } from '@/features/volunteer/components/refresh-on-return'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded, type Viewer } from '@/lib/auth/viewer'
import { cn } from '@/lib/cn'
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('inbox')} · ${brand.name}` }
}

/** The school's own words from the notification it sent with the decision; its text is optional. */
async function decisionReason(viewer: Viewer): Promise<string | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('notifications')
    .select('payload')
    .eq('user_id', viewer.id)
    .eq('kind', 'teacher.status_changed')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(`teacher status: ${error.code}`)
  const payload = data?.payload
  const reason = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload.reason : null
  return typeof reason === 'string' && reason.trim() ? reason.trim() : null
}

/** What waits for the confirmed staff of a school (docs/02 §7.17) [FLOW3, F3.4, F2.3, ROLE3]. */
async function StaffInbox({ viewer }: { viewer: Viewer }) {
  const locale = (await getLocale()) as Locale
  const [inbox, waiting, awards] = await Promise.all([
    getTeacherInbox(viewer, locale),
    viewer.isSchoolAdmin && viewer.schoolId ? getWaitingCounts(viewer.schoolId) : null,
    getMyAwards(viewer, locale),
  ])
  return (
    <>
      <Inbox inbox={inbox} consent={waiting?.consent ?? 0} isSchoolAdmin={viewer.isSchoolAdmin} awards={awards} />
      <RefreshOnReturn />
      <DotInStep waiting={inbox.sections.length > 0} />
    </>
  )
}

/** /teacher: the inbox, or where the confirmation by the school stands (P2-S9). */
export default async function TeacherPage() {
  const viewer = await requireOnboarded({ roleHint: 'teacher' })
  if (viewer.isStaff) return <StaffInbox viewer={viewer} />

  const [t, tNav] = await Promise.all([getTranslations('teacher'), getTranslations('nav')])
  if (viewer.teacherStatus === 'rejected' || viewer.teacherStatus === 'revoked') {
    const rejected = viewer.teacherStatus === 'rejected'
    const [reason, schools] = await Promise.all([
      decisionReason(viewer),
      rejected ? getLocale().then((locale) => getActiveSchools(locale as Locale)) : [],
    ])
    const text = rejected
      ? reason
        ? t('rejected', { reason })
        : t('rejectedNoReason')
      : reason
        ? t('revokedBody', { reason })
        : t('revokedNoReason')
    return (
      <PicturePage art="lock" title={tNav('inbox')} data-testid={`teacher-${viewer.teacherStatus}`}>
        <div className="flex flex-col items-start gap-3">
          <StatusPill
            kind="teacher_status"
            status={viewer.teacherStatus}
            label={t(rejected ? 'status.rejected' : 'status.revoked')}
          />
          <h1 className={cn('wrap-anywhere', reason ? 'text-heading' : 'text-title')}>{text}</h1>
        </div>
        {rejected && <ReapplyForm schools={schools} schoolId={viewer.schoolId} />}
      </PicturePage>
    )
  }

  const offerTelegram = (await getTelegramOffer(viewer))?.linked === false
  return (
    <PicturePage art="hourglass" title={tNav('inbox')} data-testid="teacher-pending">
      <div className="flex flex-col gap-3">
        <h1 className="text-title">{t('pendingTitle')}</h1>
        <p className="text-body text-muted">{t('pendingBody')}</p>
      </div>
      <Card tone="lilac">{t('pendingAccess')}</Card>
      {/* One ink button: the decision of the school reaches them soonest in Telegram */}
      <div className="flex flex-col gap-2">
        {offerTelegram && <TelegramLinkButton role={viewer.role} />}
        <Button href="/explore" variant={offerTelegram ? 'ghost' : 'ink'} block data-testid="teacher-browse">
          {t('browseShowcase')}
        </Button>
      </div>
    </PicturePage>
  )
}
