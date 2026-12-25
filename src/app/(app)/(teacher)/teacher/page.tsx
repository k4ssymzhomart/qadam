import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { PicturePage } from '@/components/shell/picture-page'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { StatusPill } from '@/components/ui/status-pill'
import { brand } from '@/config/brand'
import { getWaitingCounts } from '@/features/admin/queries'
import { ReapplyForm } from '@/features/onboarding/components/reapply-form'
import { getActiveSchools } from '@/features/onboarding/queries'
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

/** A teacher who has not organised anything yet sees where to start (docs/01 §5.3). */
async function hasNoInitiatives(viewer: Viewer): Promise<boolean> {
  const supabase = await createClient()
  const { count, error } = await supabase
    .from('initiatives')
    .select('id', { count: 'exact', head: true })
    .eq('created_by', viewer.id)
  if (error) throw new Error(`initiatives: ${error.code}`)
  return count === 0
}

export default async function TeacherPage() {
  const viewer = await requireOnboarded({ roleHint: 'teacher' })
  const [t, tNav] = await Promise.all([getTranslations('teacher'), getTranslations('nav')])

  if (viewer.isStaff) {
    const [waiting, firstRun] = await Promise.all([
      viewer.isSchoolAdmin && viewer.schoolId ? getWaitingCounts(viewer.schoolId) : null,
      hasNoInitiatives(viewer),
    ])
    const cards = [
      { view: 'students', art: 'gradcap', title: t('inbox.students'), count: waiting?.students },
      { view: 'students', art: 'scales', title: t('school.askingConsent'), count: waiting?.consent },
      { view: 'teachers', art: 'clipboard', title: t('inbox.newTeachers'), count: waiting?.teachers },
    ] as const
    const queues = cards.filter((c) => c.count)
    return (
      <div
        className="flex min-h-[calc(100dvh-var(--tabbar-h))] flex-col md:min-h-dvh lg:bg-mist"
        data-testid="teacher-inbox"
      >
        <AppHeader variant="root" title={tNav('inbox')} />
        {queues.length === 0 && !firstRun ? (
          <EmptyState art="party" title={t('inboxEmpty')} body={t('inboxEmptyBody')} className="flex-1" />
        ) : (
          <div className="grid grid-cols-1 gap-4 px-page pt-4 pb-10 md:grid-cols-2 lg:max-w-app lg:grid-cols-3 lg:gap-6 lg:px-page-lg">
            {queues.map((c) => (
              <Card
                key={c.title}
                interactive
                padding={24}
                titleAs="h2"
                title={`${c.title} · ${c.count}`}
                href={`/teacher/school?view=${c.view}`}
                className="lg:bg-white"
                data-testid={`inbox-${c.art}`}
              >
                <Art name={c.art} size={64} className="order-first" />
              </Card>
            ))}
            {firstRun && (
              <Card tone="lilac" padding={24} titleAs="h2" title={t('firstRunTitle')} data-testid="teacher-first-run">
                <Art name="megaphone" size={64} className="order-first" />
                <p className="text-label text-muted">{t('firstRunBody')}</p>
              </Card>
            )}
          </div>
        )}
      </div>
    )
  }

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
