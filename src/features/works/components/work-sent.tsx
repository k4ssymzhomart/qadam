'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useRef } from 'react'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedPage } from '@/components/shell/focused-page'
import { MomentLayout } from '@/components/shell/moment-layout'
import { Button } from '@/components/ui/button'
import { CelebrationScreen } from '@/components/ui/celebration-screen'
import { REVIEW_TURNAROUND_FALLBACK_DAYS } from '@/config/limits'

export const MY_WORKS = '/projects?seg=works&chip=mine'

/** «Работа на проверке.» in place of the form (P4-S5). The first work ever sent gets its celebration on top. */
export function WorkSent({ first, onAnother }: { first: boolean; onAnother: () => void }) {
  const t = useTranslations('projects.sent')
  const body = t('body', { n: REVIEW_TURNAROUND_FALLBACK_DAYS })
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    const heading = root.current?.querySelector<HTMLElement>('h1')
    if (!heading || document.querySelector('dialog[open]')) return
    heading.tabIndex = -1
    heading.focus({ preventScroll: true })
  }, [])
  return (
    <FocusedPage>
      {/* As in `ProposalSent`: on a small phone or with large text the last word is wider than the line */}
      <div ref={root} className="@container">
        <div className="@max-[22rem]:hyphens-auto [&_h1]:focus:outline-hidden">
          <MomentLayout
            header={<AppHeader variant="focused" tone="violet" title={t('title')} close={MY_WORKS} />}
            art="hourglass"
            title={t('title')}
            body={body}
            primary={
              <Button variant="white" block href={MY_WORKS} replace data-testid="work-sent-mine">
                {t('toMine')}
              </Button>
            }
            secondary={
              <Button variant="ghost" tone="onViolet" block onClick={onAnother} data-testid="work-sent-another">
                {t('another')}
              </Button>
            }
            data-testid="work-sent"
          />
        </div>
      </div>
      {first && (
        <CelebrationScreen
          art="document"
          title={t('firstTitle')}
          body={body}
          primary={{ children: t('toMine'), href: MY_WORKS, replace: true }}
          secondary={{ children: t('another'), onClick: onAnother }}
        />
      )}
    </FocusedPage>
  )
}
