import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { SplitLayout } from '@/components/shell/split-layout'
import { HeroBlock } from '@/components/ui/hero-block'
import { brand } from '@/config/brand'
import { VerifyForm } from '@/features/certificates/components/verify-form'
import { committeeOnVerify } from '@/features/committee/verify-viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('verify'))('title')} · ${brand.name}` }
}

/** `/verify` (docs/02 §7.16): the code of a certificate leads to `/verify/[code]`, which P7 builds [F4.3]. */
export default async function VerifyPage() {
  const [t, committee] = await Promise.all([getTranslations('verify'), committeeOnVerify()])
  return (
    <SplitLayout
      art="medal-check"
      panel={committee ? 'fixed' : 'half'}
      belowTopBar={!committee}
      hero={
        <div className="md:px-page md:pt-6">
          <HeroBlock
            art="medal-check"
            size="compact"
            // In the public shell the bar stands above the picture
            header={committee ? <AppHeader variant="root" tone="violet" title={t('title')} hideTitle /> : <></>}
            className="md:mx-auto md:max-w-column"
          />
        </div>
      }
    >
      <div className="flex flex-col gap-6" data-testid="verify">
        <div className="flex flex-col gap-3">
          <h1 className="text-title lg:text-title-l">{t('title')}</h1>
          <p className="text-body text-muted">{t('lead')}</p>
        </div>
        <VerifyForm />
      </div>
    </SplitLayout>
  )
}
