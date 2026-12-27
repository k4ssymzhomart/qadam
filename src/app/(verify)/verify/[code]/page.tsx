import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense, type ReactNode } from 'react'
import { VERIFY_ART, VerifyResult } from '@/components/certificates/verify-result'
import { AppHeader } from '@/components/shell/app-header'
import { SplitLayout } from '@/components/shell/split-layout'
import { Button } from '@/components/ui/button'
import { HeroBlock } from '@/components/ui/hero-block'
import { Skeleton } from '@/components/ui/skeleton'
import { TextLink } from '@/components/ui/text-link'
import type { ArtName } from '@/config/art'
import { brand } from '@/config/brand'
import { normalizeCertificateCode } from '@/features/certificates/code'
import { CheckAgain } from '@/features/certificates/components/check-again'
import { RememberCheck } from '@/features/certificates/components/recent-checks'
import { VerifyForm } from '@/features/certificates/components/verify-form'
import { checkOf } from '@/features/certificates/recent-checks'
import { getVerifyView, trackCheck } from '@/features/certificates/verify'
import { committeeOnVerify, viewerOnVerify } from '@/features/committee/verify-viewer'
import type { Locale } from '@/i18n/locales'

/** Never the code, the title or the name: this text goes into histories, previews and shared links (P7-S2). */
export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('verify'))('resultTitle')} · ${brand.name}` }
}

/**
 * `/verify/[code]` (docs/02 §7.16): where the QR of a printed certificate leads [F4.3]. Every way to write a code has one
 * address. There is no `loading.tsx`: behind one the answer would have begun already, and could no longer redirect.
 */
export default async function VerifyCodePage({ params }: PageProps<'/verify/[code]'>) {
  const { code: part } = await params
  const typed = decodeURIComponent(part) // Next has encoded it, so this cannot fail
  const code = normalizeCertificateCode(typed)
  if (code && code !== part) redirect(`/verify/${code}`)
  const committee = (await committeeOnVerify()) !== null
  return (
    <Suspense
      key={part}
      fallback={
        <Screen committee={committee} loading>
          <div className="flex min-h-dvh flex-col gap-6">
            <Skeleton variant="line" count={2} />
            <Skeleton variant="row" count={7} className="gap-0.5" />
          </div>
        </Screen>
      }
    >
      <Answer typed={typed} code={code} committee={committee} />
    </Suspense>
  )
}

async function Answer({ typed, code, committee }: { typed: string; code: string | null; committee: boolean }) {
  const now = new Date()
  const [t, locale, viewer] = await Promise.all([getTranslations('verify'), getLocale(), viewerOnVerify()])
  const view = await getVerifyView(typed, locale as Locale, now)
  await trackCheck(view, viewer)
  const check = committee && code ? checkOf(code, view, now.getTime()) : null
  // Half a code, or one with a letter that no code has, comes back into the field; any other word does not.
  const wrong = code ?? (/^QDM/i.test(typed) ? typed : '')
  return (
    <Screen committee={committee} art={VERIFY_ART[view.status]}>
      {check && <RememberCheck check={check} />}
      <VerifyResult view={view}>
        {(view.status === 'valid' || view.status === 'revoked') && (
          <Button href="/verify" block>
            {t('another')}
          </Button>
        )}
        {view.status === 'not_found' && <VerifyForm typed={wrong} problem={wrong && t('notFound')} />}
        {(view.status === 'rate_limited' || view.status === 'error') && <CheckAgain />}
        {!viewer && (
          <TextLink href="/" className="self-start">
            {t('whatIsQadam', { brand: brand.name })}
          </TextLink>
        )}
      </VerifyResult>
    </Screen>
  )
}

/** The picture beside or above the words, as on /verify */
async function Screen({
  committee,
  art = 'medal-check',
  loading,
  children,
}: {
  committee: boolean
  art?: ArtName
  loading?: boolean
  children: ReactNode
}) {
  const t = await getTranslations('verify')
  return (
    <SplitLayout
      art={art}
      loading={loading}
      panel={committee ? 'fixed' : 'half'}
      belowTopBar={!committee}
      hero={
        <div className="md:px-page md:pt-6">
          <HeroBlock
            art={art}
            size="compact"
            loading={loading}
            // In the public shell the bar stands above the picture
            header={
              committee ? (
                <AppHeader variant="pushed" tone="violet" title={t('resultTitle')} hideTitle back="/verify" />
              ) : (
                <></>
              )
            }
            className="md:mx-auto md:max-w-column"
          />
        </div>
      }
    >
      {children}
    </SplitLayout>
  )
}
