'use client'
import { useTranslations } from 'next-intl'
import { useLayoutEffect, useRef, useState } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Notice } from '@/components/ui/notice'
import { Sheet } from '@/components/ui/sheet'
import { Tag } from '@/components/ui/tag'
import { cn } from '@/lib/cn'
import { useAct } from '@/lib/use-act'
import type { SheetState } from '@/lib/use-sheet'
import { decideApplication } from '../actions'
import { roleLabel } from '../roles'
import type { TeamApplication } from '../types'

type ApplicationsSheetProps = SheetState & {
  /** Those that wait, oldest first; one that is decided or withdrawn leaves with the refresh of the page */
  applications: readonly TeamApplication[]
  frozen: boolean
  /** Somebody can still apply */
  accepts: boolean
}

/** «Заявки ({n})» (P4-S11): the leads answer one after another. The answer reaches the applicant alone. */
export function ApplicationsSheet({ applications, frozen, accepts, ...sheet }: ApplicationsSheetProps) {
  const t = useTranslations('teams')
  const tUi = useTranslations('ui')
  const body = useRef<HTMLDivElement>(null)
  const buttons = [frozen, ...applications.flatMap(({ id, blocked }) => [id, blocked])].join()

  // A decision takes its button away: the keyboard goes on from the title, which says how many are left
  useLayoutEffect(() => {
    const dialog = body.current?.closest('dialog')
    if (!dialog?.open || (document.activeElement !== document.body && document.activeElement !== dialog)) return
    const title = dialog.querySelector('h2')
    if (!title) return
    title.tabIndex = -1
    title.focus({ preventScroll: true })
  }, [buttons])

  return (
    <Sheet
      {...sheet}
      size="tall"
      title={t('applications', { n: applications.length })}
      footer={
        <Button variant="ghost" block onClick={sheet.onClose}>
          {tUi('close')}
        </Button>
      }
      data-testid="applications-sheet"
    >
      <div ref={body}>
        {applications.length === 0 ? (
          <EmptyState
            size="section"
            headingLevel="h3"
            art="envelope"
            title={t('applicationsEmpty')}
            body={accepts ? t('applicationsEmptyBody') : undefined}
          />
        ) : (
          <>
            {frozen && <Notice className="mb-2">{t('frozen')}</Notice>}
            <ul>
              {applications.map((application) => (
                <ApplicationRow key={application.id} application={application} frozen={frozen} />
              ))}
            </ul>
          </>
        )}
      </div>
    </Sheet>
  )
}

function ApplicationRow({ application, frozen }: { application: TeamApplication; frozen: boolean }) {
  const t = useTranslations('teams')
  const tErrors = useTranslations('errors')
  const [pending, act] = useAct()
  const [accepting, setAccepting] = useState(false)
  const { id, avatar, grade, roleTitle, blocked, message, sentAt } = application
  const name = application.name ?? t('member')
  const open = !frozen && !blocked

  const decide = (accept: boolean) => {
    if (pending) return
    setAccepting(accept)
    void act(() => decideApplication({ applicationId: id, accept }), {
      done: accept ? t('acceptedToast', { name }) : t('declinedToast'),
    })
  }

  return (
    <li
      data-testid="application-row"
      data-id={id}
      className="flex flex-wrap items-start gap-x-3.5 gap-y-3 border-b border-line py-4 last:border-b-0"
    >
      <Avatar name={name} preset={avatar ?? undefined} size={40} decorative />
      <div className="flex min-w-0 flex-[1_1_10rem] flex-col items-start gap-2">
        <div className="wrap-anywhere">
          <p className="text-body-strong">{name}</p>
          <p className="text-small text-muted">{[grade, sentAt].filter(Boolean).join(' · ')}</p>
        </div>
        {/* «любая роль» stands inside a sentence elsewhere */}
        <Tag label={roleLabel(roleTitle ?? '', t)} className="[&>span]:first-letter:uppercase" />
        {message && <p className="text-body whitespace-pre-line wrap-anywhere">{message}</p>}
        {blocked && !frozen && <p className="text-small text-muted">{tErrors(blocked)}</p>}
        {/* «Отклонить» alone stands in line with the words above */}
        <div className={cn('flex flex-wrap items-center gap-2', !open && '-ml-4')}>
          {open && (
            <Button
              variant="soft"
              size="sm"
              loading={pending && accepting}
              aria-label={t('acceptNamed', { name })}
              onClick={() => decide(true)}
              data-testid="application-accept"
            >
              {t('accept')}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            loading={pending && !accepting}
            aria-label={t('declineNamed', { name })}
            onClick={() => decide(false)}
            data-testid="application-decline"
          >
            {t('decline')}
          </Button>
        </div>
      </div>
    </li>
  )
}
