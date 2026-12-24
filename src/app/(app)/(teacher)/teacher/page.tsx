import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { PicturePage } from '@/components/shell/picture-page'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { StatusPill } from '@/components/ui/status-pill'
import { brand } from '@/config/brand'
import { ReapplyForm } from '@/features/onboarding/components/reapply-form'
import { getActiveSchools } from '@/features/onboarding/queries'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded, type Viewer } from '@/lib/auth/viewer'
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

export default async function TeacherPage() {
  const viewer = await requireOnboarded({ roleHint: 'teacher' })
  const [t, tNav] = await Promise.all([getTranslations('teacher'), getTranslations('nav')])

  if (viewer.isStaff)
    return (
      <div className="flex min-h-[calc(100dvh-var(--tabbar-h))] flex-col md:min-h-dvh" data-testid="teacher-inbox">
        <AppHeader variant="root" title={tNav('inbox')} />
        <EmptyState art="party" title={t('inboxEmpty')} body={t('inboxEmptyBody')} className="flex-1" />
      </div>
    )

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
          <h1 className={reason ? 'text-heading' : 'text-title'}>{text}</h1>
        </div>
        {rejected && <ReapplyForm schools={schools} schoolId={viewer.schoolId} />}
      </PicturePage>
    )
  }

  return (
    <PicturePage art="hourglass" title={tNav('inbox')} data-testid="teacher-pending">
      <div className="flex flex-col gap-3">
        <h1 className="text-title">{t('pendingTitle')}</h1>
        <p className="text-body text-muted">{t('pendingBody')}</p>
      </div>
      <Card tone="lilac">{t('pendingAccess')}</Card>
      <Button href="/explore" block data-testid="teacher-browse">
        {t('browseShowcase')}
      </Button>
    </PicturePage>
  )
}
