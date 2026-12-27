import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { SplitLayout } from '@/components/shell/split-layout'
import { HeroBlock } from '@/components/ui/hero-block'
import { brand } from '@/config/brand'
import { normalizeCertificateCode } from '@/features/certificates/code'
import { RecentChecks } from '@/features/certificates/components/recent-checks'
import { VerifyForm } from '@/features/certificates/components/verify-form'
import { VerifyHow } from '@/features/certificates/components/verify-how'
import { committeeOnVerify } from '@/features/committee/verify-viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('verify'))('title')} · ${brand.name}` }
}

/** `/verify` (docs/02 §7.16): the code of a certificate leads to `/verify/[code]`, also as `?code=` [F4.3]. */
export default async function VerifyPage({ searchParams }: PageProps<'/verify'>) {
  const typed = [(await searchParams).code ?? ''].flat()[0]!
  const code = normalizeCertificateCode(typed)
  if (code) redirect(`/verify/${code}`)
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
        <div className="@container flex flex-col gap-3">
          <h1 className="text-title wrap-break-word @max-[16rem]:hyphens-auto lg:text-title-l">{t('title')}</h1>
          <p className="text-body text-muted">{t('lead')}</p>
        </div>
        <VerifyForm typed={typed} problem={typed && t('wrongFormat')} />
        <VerifyHow />
        {committee && <RecentChecks />}
      </div>
    </SplitLayout>
  )
}
