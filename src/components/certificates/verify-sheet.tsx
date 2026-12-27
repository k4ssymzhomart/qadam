'use client'
import { unstable_rethrow } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { checkOf, rememberCheck } from '@/features/certificates/recent-checks'
import type { VerifyView } from '@/features/certificates/staff-types'
import type { ActionResult } from '@/lib/errors'
import { useRun } from '@/lib/use-run'
import { useSheet } from '@/lib/use-sheet'
import { VerifyResult } from './verify-result'

export type VerifyAction = (input: { code: string }) => Promise<ActionResult<VerifyView>>

type VerifySheetProps = {
  code: string
  /** Of the certificate: a portfolio has this button for each of them */
  title: string
  /** `verifyCode` itself */
  verify: VerifyAction
}

/**
 * «Проверить грамоту» in a portfolio (J-11, P7-S2) [F4.3]: what /verify/[code] says, without leaving the student. Every tap
 * asks the server, and the answer goes on the list of the last checks.
 */
export function VerifySheet({ code, title, verify }: VerifySheetProps) {
  const t = useTranslations('verify')
  const tUi = useTranslations('ui')
  const { value: opened, show, sheet } = useSheet<true>()
  const [view, setView] = useState<VerifyView | null>(null)
  const [pending, run] = useRun()
  const check = () =>
    run(async () => {
      let answer: VerifyView = { status: 'error' }
      try {
        const result = await verify({ code })
        if (result.ok) answer = result.data
      } catch (error) {
        unstable_rethrow(error) // the session is over: on to the login
      }
      const check = checkOf(code, answer, Date.now())
      if (check) rememberCheck(check)
      setView(answer)
    })
  return (
    <>
      <Button
        variant="soft"
        size="sm"
        aria-haspopup="dialog"
        onClick={() => {
          setView(null)
          if (navigator.onLine) show(true) // else the page says that there is no network
          void check()
        }}
        data-testid="committee-verify"
      >
        {t('check')} <VisuallyHidden>«{title}»</VisuallyHidden>
      </Button>
      {opened && (
        <Sheet {...sheet} size="tall" reading title={t('resultTitle')} data-testid="verify-sheet">
          {/* A section: after «Повторить» the keyboard goes on from its heading (`useRun`) */}
          <section aria-live="polite" className="pt-2">
            {view ? (
              <VerifyResult view={view} headingLevel="h3">
                {(view.status === 'rate_limited' || view.status === 'error') && (
                  <Button block loading={pending} onClick={() => void check()} data-testid="verify-again">
                    {tUi('retry')}
                  </Button>
                )}
              </VerifyResult>
            ) : (
              <div className="flex flex-col gap-6">
                <Skeleton variant="line" count={2} />
                <Skeleton variant="row" count={7} className="gap-0.5" />
              </div>
            )}
          </section>
        </Sheet>
      )}
    </>
  )
}
