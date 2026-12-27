import { getTranslations } from 'next-intl/server'
import { QRCard } from '@/components/qr/qr-card'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedShell } from '@/components/shell/focused-shell'
import { MomentLayout } from '@/components/shell/moment-layout'
import { Button } from '@/components/ui/button'
import { telegramBot } from '@/features/telegram/config'

/** The page without what is still being read. The rest stands in its place already, so nothing moves when the QR arrives. */
export default async function MyQrLoading() {
  const t = await getTranslations('volunteer.qr')
  return (
    <FocusedShell header={null} inlineAction>
      <MomentLayout
        header={<AppHeader variant="focused" tone="violet" title={t('title')} back="/me" />}
        // The space keeps the holder's line
        picture={<QRCard state="loading" size={240} holder={'\u00a0'} />}
        title={t('title')}
        body={t('showOrganizer')}
        primary={
          <div className="flex flex-col items-center gap-3 text-body">
            <p>{t('brightness')}</p>
            <p className="hidden lg:block">{t('openOnPhone')}</p>
          </div>
        }
        secondary={
          <>
            {telegramBot() && (
              <Button variant="white" block disabled>
                {t('openTelegram')}
              </Button>
            )}
            <Button variant="ghost" tone="onViolet" block disabled>
              {t('renew')}
            </Button>
          </>
        }
      />
    </FocusedShell>
  )
}
