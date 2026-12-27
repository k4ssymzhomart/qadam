import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { QRCard } from '@/components/qr/qr-card'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedShell } from '@/components/shell/focused-shell'
import { MomentLayout } from '@/components/shell/moment-layout'
import { Tag } from '@/components/ui/tag'
import { brand } from '@/config/brand'
import { QrTelegram } from '@/features/telegram/components/qr-telegram'
import { getTelegramOffer } from '@/features/telegram/queries'
import { QrOfflineCache } from '@/features/volunteer/components/qr-offline-cache'
import { RotateQr } from '@/features/volunteer/components/rotate-qr'
import type { Locale } from '@/i18n/locales'
import { almatyDayStart } from '@/lib/almaty'
import { requireOnboarded } from '@/lib/auth/viewer'
import { formatTime } from '@/lib/dates'
import { formatGrade } from '@/lib/grade'
import { renderQrSvg } from '@/lib/qr'
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('volunteer.qr'))('title')} · ${brand.name}` }
}

const DAY_MS = 24 * 60 * 60 * 1000

/** The next action of today that the student signed up for and that is not over yet. */
async function getTodayEvent(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const now = new Date()
  const today = almatyDayStart(now)
  const { data, error } = await supabase
    .from('initiative_signups')
    .select('initiative:initiatives!initiative_signups_initiative_id_fkey!inner(title, starts_at)')
    .eq('user_id', userId)
    .eq('status', 'registered')
    .eq('initiative.status', 'published')
    .gte('initiative.starts_at', today.toISOString())
    .lt('initiative.starts_at', new Date(today.getTime() + DAY_MS).toISOString())
    .gt('initiative.ends_at', now.toISOString())
    .order('initiative(starts_at)')
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(`today's action: ${error.code}`)
  return data?.initiative ?? null
}

/** /me/qr (docs/02 §7.8): what a student shows at the entrance. `QrOfflineCache` keeps it for a hall without internet. */
export default async function MyQrPage() {
  const viewer = await requireOnboarded()
  if (viewer.role !== 'student') redirect('/me')
  const locale = (await getLocale()) as Locale
  const supabase = await createClient()
  const [t, token, event, telegram] = await Promise.all([
    getTranslations('volunteer.qr'),
    supabase.rpc('get_my_participant_token'),
    getTodayEvent(supabase, viewer.id),
    getTelegramOffer(viewer),
  ])
  if (token.error) throw new Error(`participant token: ${token.error.code}`)
  const svg = await renderQrSvg(token.data)
  const holder = [viewer.displayName, viewer.grade && formatGrade(viewer.grade, locale)].filter(Boolean).join(' · ')

  return (
    <FocusedShell header={null} inlineAction>
      <MomentLayout
        header={<AppHeader variant="focused" tone="violet" title={t('title')} back="/me" />}
        picture={<QRCard size={240} svg={svg} holder={holder} data-testid="participant-qr" />}
        title={t('title')}
        body={t('showOrganizer')}
        primary={
          <div className="flex flex-col items-center gap-3 text-body">
            {event && (
              <Tag
                tone="onViolet"
                glyph="calendar"
                label={t('todayEvent', { title: event.title, time: formatTime(event.starts_at, locale) })}
              />
            )}
            <p>{t('brightness')}</p>
            <p className="hidden lg:block">{t('openOnPhone')}</p>
          </div>
        }
        secondary={
          <>
            <QrTelegram offer={telegram} role={viewer.role} />
            <RotateQr />
          </>
        }
      />
      <QrOfflineCache payload={token.data} displayName={viewer.displayName} svg={svg} />
    </FocusedShell>
  )
}
