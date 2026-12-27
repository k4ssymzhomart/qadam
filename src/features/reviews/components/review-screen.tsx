'use client'
import { useTranslations } from 'next-intl'
import { useLayoutEffect, useRef, useState } from 'react'
import { ActionBar } from '@/components/shell/action-bar'
import { AppHeader } from '@/components/shell/app-header'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/notice'
import { useReviewDraft } from '@/components/works/review-draft'
import type { ReviewMode } from '@/components/works/review-fields'
import { ReviewPanel } from '@/components/works/review-panel'
import { RefreshOnReturn } from '@/features/volunteer/components/refresh-on-return'
import { whileSignedIn } from '@/features/works/while-signed-in'
import { cn } from '@/lib/cn'
import type { ActionResult } from '@/lib/errors'
import { useSheet } from '@/lib/use-sheet'
import { reviewWork } from '../actions'
import type { ReviewValues } from '../schemas'
import type { ReviewDecision, ReviewSaved, ReviewWork } from '../types'
import { ReviewHistory } from './review-history'
import { ReviewMaterials } from './review-materials'
import { ConflictNotice, conflictOf, HiddenNotice, type Conflict } from './review-notices'
import { ReviewQueueMenu, ReviewQueuePane, type QueueItem } from './review-queue'
import { ReviewWords } from './review-words'
import { reviewHref, useLeaving } from './use-leaving'
import { useReviewKeys } from './use-review-keys'

/** From here on it helps more to talk than to send it back once more (docs/01 §7.6) */
const LONG = 4

/** One column on phones and tablets */
const COLUMN = 'mx-auto w-full max-w-reading px-page max-[359px]:px-page-sm md:px-0 lg:mx-0 lg:max-w-none lg:px-6'
/** From 1200 px: what stands still beside the decision and scrolls on its own */
const STILL = 'lg:sticky lg:top-(--header-h) lg:h-[calc(100dvh-var(--header-h))] lg:self-start lg:overflow-y-auto'

/** Two buttons side by side: «Принять работу» fits on one line of a phone */
const NARROW = 'px-3'

type ReviewScreenProps = {
  work: ReviewWork
  /** Everything that waits, oldest first */
  queue: QueueItem[]
  viewerId: string
  /** The school_admin, who can show a hidden work again (G2) */
  canModerate: boolean
}

/**
 * One work to decide on (P5 §6.2.3, docs/02 §7.18) [F3.4, F4.1]. A phone and a tablet have the bar with two buttons and the
 * panel in a sheet; from 1200 px the file and the panel stand side by side, from 1440 px with the queue. What is filled in
 * lives here, so no refusal, no closed sheet and no turned tablet loses it.
 */
export function ReviewScreen({ work, queue, viewerId, canModerate }: ReviewScreenProps) {
  const t = useTranslations('teacher.review')
  const draft = useReviewDraft()
  const panel = useSheet<ReviewMode>()
  const [conflict, setConflict] = useState<Conflict | null>(null)
  /** What the last decision was about, and where to go on */
  const [saved, setSaved] = useState<{ work: ReviewWork; nextId: string | null } | null>(null)
  // The answer is here before the page with the new state, on a slow line long before: nothing old stays to be pressed
  const settling = saved?.work === work
  // A colleague was faster, or the work is gone: from now on there is only something to read
  const over = conflict !== null && conflict.kind !== 'changed'
  const dirty = draft.dirty && !over
  const { leave, settle, question } = useLeaving(dirty)

  const withdrawn = conflict?.kind === 'withdrawn'
  const waiting = withdrawn ? queue.filter(({ id }) => id !== work.id) : queue
  const at = waiting.findIndex(({ id }) => id === work.id)
  const goTo = (id: string | undefined) => {
    if (id && id !== work.id) leave(reviewHref(id))
  }
  // A decided work is not in the queue any more: on from there goes the oldest one
  useReviewKeys((by) => goTo(at < 0 && by < 0 ? undefined : waiting[at + by]?.id))

  // The pressed button leaves with the state it belonged to. The keyboard goes on from the next work, else from the title
  const answered = useRef<ReviewWork | null>(null)
  const nextBox = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    // Only once the new state is here and the sheet is gone: before that the button may still be there
    if (!answered.current || answered.current === work || panel.value) return
    answered.current = null
    if (document.activeElement !== document.body) return
    const next = nextBox.current?.querySelector('a') ?? title.current
    next?.focus({ preventScroll: true })
  }, [work, panel.value])

  const send = async (values: ReviewValues): Promise<ActionResult<ReviewSaved>> => {
    const answer = await whileSignedIn(viewerId, () =>
      reviewWork({ workId: work.id, version: work.version, ...values }),
    )
    if (answer.ok || answer.error.key !== 'projects.builder.signedOut') return answer
    return { ok: false, error: { key: 'teacher.review.signedOut' } }
  }
  const shared = {
    draft,
    action: send,
    onSaved: ({ nextWorkId }: ReviewSaved) => {
      answered.current = work
      setSaved({ work, nextId: nextWorkId })
      setConflict(null)
      settle()
    },
    onRefused: (error: Parameters<typeof conflictOf>[0]) => {
      const next = conflictOf(error)
      if (next) setConflict(next)
      return next !== null
    },
  }
  const open = (mode: ReviewMode, decision?: ReviewDecision) => () => {
    if (decision) draft.change('decision', decision)
    panel.show(mode)
  }

  const { status, defendedOn } = work
  const nextId = settling ? saved.nextId : work.nextId
  const waits = status === 'submitted' && !over && !settling
  const buttons = waits ? (
    <div className="grid grid-cols-2 gap-3 @max-[20rem]:grid-cols-1">
      <Button
        variant="soft"
        block
        className={NARROW}
        onClick={open('decide', 'needs_revision')}
        data-testid="review-return"
      >
        {t('return')}
      </Button>
      <Button block className={NARROW} onClick={open('decide', 'reviewed')} data-testid="review-accept">
        {t('accept')}
      </Button>
    </div>
  ) : status === 'reviewed' && !over && !settling ? (
    <div className={cn('grid gap-3', !defendedOn && 'grid-cols-2 @max-[20rem]:grid-cols-1')}>
      <Button variant="soft" block className={NARROW} onClick={open('reopen')} data-testid="review-reopen">
        {t('reopen')}
      </Button>
      {!defendedOn && (
        <Button block className={NARROW} onClick={open('defence')} data-testid="review-record-defence">
          {t('recordDefence')}
        </Button>
      )}
    </div>
  ) : null
  const next = (saved || over) && nextId && (
    <div ref={nextBox} className="flex">
      <Button
        variant="ghost"
        block
        iconRight="chevron-right"
        href={reviewHref(nextId)}
        onNavigate={(event) => {
          event.preventDefault()
          goTo(nextId)
        }}
        data-testid="review-next"
      >
        {t('next')}
      </Button>
    </div>
  )

  return (
    <div className="flex flex-1 flex-col" data-testid="review-page" data-id={work.id}>
      <AppHeader
        variant="pushed"
        title={t('title')}
        hideTitle
        titleInBar
        back={() => leave(null)}
        actions={
          <>
            {waiting.some(({ id }) => id !== work.id) && (
              <p className="hidden text-small text-muted lg:block" data-testid="review-keys">
                {t('keys')}
              </p>
            )}
            <ReviewQueueMenu
              rows={waiting}
              currentId={work.id}
              onGo={goTo}
              className="ml-2 hidden lg:inline-flex xl:hidden"
            />
          </>
        }
      />
      {/* On a phone the words, the files and the history follow each other; the grid only moves the files to the left */}
      <div
        className={cn(
          'flex flex-1 flex-col pt-2 lg:grid lg:border-t lg:border-line lg:pt-0',
          'lg:grid-cols-[minmax(0,1fr)_25rem] lg:grid-rows-[auto_1fr] xl:grid-cols-[20rem_minmax(0,1fr)_25rem]',
        )}
      >
        <ReviewQueuePane
          rows={waiting}
          currentId={work.id}
          onGo={goTo}
          className={cn(
            STILL,
            'hidden xl:col-start-1 xl:row-span-2 xl:row-start-1 xl:block xl:border-r xl:border-line',
          )}
        />
        <div
          className={cn(
            COLUMN,
            'flex flex-col gap-4 pb-8 lg:col-start-2 lg:row-start-1 lg:border-l lg:border-line lg:pt-6 lg:pb-0 xl:col-start-3',
          )}
        >
          {conflict && (
            <ConflictNotice conflict={conflict} comment={draft.value.comment.trim()} waiting={panel.value !== null} />
          )}
          <ReviewWords work={work} withdrawn={withdrawn} title={title} />
          <HiddenNotice work={work} canModerate={canModerate} title={title} />
          {waits && work.round >= LONG && (
            <Notice tone="info" data-testid="review-notice-discuss">
              {t('discuss')}
            </Notice>
          )}
        </div>
        <ReviewMaterials
          work={work}
          dirty={draft.dirty}
          className={cn(COLUMN, STILL, 'pb-8 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:py-6 xl:col-start-2')}
        />
        {/* `contents`: the bar sticks to the bottom of the whole page, not only of this part */}
        <div className="contents lg:col-start-2 lg:row-start-2 lg:block lg:border-l lg:border-line lg:px-6 lg:pt-6 lg:pb-4 xl:col-start-3">
          <ReviewHistory work={work} className={cn(COLUMN, 'pb-8 lg:px-0')} />
          {(buttons || next) && (
            <ActionBar
              primary={buttons || next}
              secondary={buttons && next}
              className={cn('mt-auto md:mx-auto md:w-full md:max-w-reading', waits && 'lg:hidden')}
            />
          )}
          {/* One form at a time: the sheet is open on a tablet that is turned meanwhile */}
          {waits && !panel.value && <ReviewPanel mode="decide" {...shared} />}
        </div>
      </div>
      {panel.value && <ReviewPanel mode={panel.value} {...shared} sheet={panel.sheet} />}
      {question}
      {!draft.dirty && !panel.value && <RefreshOnReturn />}
    </div>
  )
}
