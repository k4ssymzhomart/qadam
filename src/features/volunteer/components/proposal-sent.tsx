'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useRef } from 'react'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedPage } from '@/components/shell/focused-page'
import { MomentLayout } from '@/components/shell/moment-layout'
import { Button } from '@/components/ui/button'

const MINE = '/volunteer?seg=mine'

/** After «Отправить учителю» (P3-S8), in place of the form. */
export function ProposalSent() {
  const t = useTranslations('volunteer.form')
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    const heading = root.current?.querySelector<HTMLElement>('h1')
    if (!heading) return
    heading.tabIndex = -1
    heading.focus({ preventScroll: true })
  }, [])
  return (
    <FocusedPage>
      {/* On a small phone or with large text the headline is hyphenated: its last word is wider than the line */}
      <div ref={root} className="@container">
        <div className="@max-[22rem]:hyphens-auto [&_h1]:focus:outline-hidden">
          <MomentLayout
            header={<AppHeader variant="focused" tone="violet" title={t('sent')} close={MINE} />}
            art="hourglass"
            title={t('sent')}
            body={t('sentBody')}
            primary={
              <Button variant="white" block href={MINE} replace>
                {t('sentAction')}
              </Button>
            }
            data-testid="proposal-sent"
          />
        </div>
      </div>
    </FocusedPage>
  )
}
