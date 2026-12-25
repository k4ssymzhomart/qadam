'use client'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { PromoCard } from '@/components/ui/promo-card'
import { Sheet } from '@/components/ui/sheet'
import { brand } from '@/config/brand'
import { cn } from '@/lib/cn'
import { useInFocusedFlow } from './install-provider'
import { dismissInstall, promptInstall, useInstallState } from './install-store'

const HIDDEN_ON = ['/go', '/scan', '/me/coupon']
const hiddenOn = (path: string) => HIDDEN_ON.some((p) => path === p || path.startsWith(`${p}/`))

type InstallPromptProps = {
  /** /dev/ui only: force a platform so the gallery shows both states on any device */
  preview?: 'chromium' | 'ios'
  className?: string
}

/** «Поставь Qadam на главный экран» (docs/02 §5.4.8, docs/03 §11.5). P2 places it on /me. */
export function InstallPrompt({ preview, className }: InstallPromptProps) {
  const t = useTranslations('pwa')
  const pathname = usePathname()
  const inFocusedFlow = useInFocusedFlow()
  const state = useInstallState()
  const [sheetOpen, setSheetOpen] = useState(false)

  const platform = preview ?? (state?.canPrompt ? 'chromium' : state?.ios ? 'ios' : null)
  const hidden =
    !preview &&
    (!state || state.standalone || state.dismissed || inFocusedFlow || hiddenOn(pathname) || platform === null)
  if (hidden || !platform) return null
  const id = preview ? `install-prompt-preview-${preview}` : 'install-prompt'

  return (
    <>
      <PromoCard
        art="phone"
        title={t('promptTitle', { brand: brand.name })}
        body={t('promptBody')}
        data-testid={id}
        className={cn('standalone:hidden', className)}
        action={{
          label: platform === 'chromium' ? t('installAction') : t('howTo'),
          testId: preview ? `${id}-action` : 'install-action',
          onClick: () => (platform === 'chromium' ? void promptInstall() : setSheetOpen(true)),
        }}
        onDismiss={preview ? undefined : dismissInstall}
      />
      {platform === 'ios' && (
        <Sheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          title={t('howTo')}
          art="phone"
          data-testid={preview ? `${id}-sheet` : 'install-ios-sheet'}
        >
          <ol className="flex list-decimal flex-col gap-3 pl-5 text-body">
            <li>{t('iosStepShare')}</li>
            <li>{t('iosStepAdd')}</li>
          </ol>
          <p className="text-small text-muted">{t('iosSignInAgain')}</p>
        </Sheet>
      )}
    </>
  )
}
