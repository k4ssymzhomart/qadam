import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { LaunchMoment } from '@/components/launch/launch-moment'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedShell } from '@/components/shell/focused-shell'
import { couponTexts } from '@/i18n/client-namespaces'
import { MoreTexts } from '@/i18n/more-texts'

/** The violet page stays while the coupon is read, and when that fails. */
export default async function CouponLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations('launch.coupon')
  return (
    <MoreTexts names={couponTexts}>
      <FocusedShell header={null} inlineAction>
        {/* a sheet of paper would be a coupon that nobody can call back */}
        <div className="print:hidden">
          <LaunchMoment header={<AppHeader variant="focused" tone="violet" title={t('pageTitle')} back="/home" />}>
            {children}
          </LaunchMoment>
        </div>
      </FocusedShell>
    </MoreTexts>
  )
}
