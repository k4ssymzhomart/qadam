'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, type MouseEvent } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { FEED_MAX, FEED_PAGE } from '../feed-filters'
import { clearSheet } from '../sheet-filters'
import { useFeed } from './feed-controls'

/** «Показать ещё» [F2.1]. The keyboard goes on at the first new card, not behind the last one. */
export function ShowMore({ shown, total }: { shown: number; total: number }) {
  const t = useTranslations('volunteer')
  const tUi = useTranslations('ui')
  const { filters, go, pending } = useFeed()
  const root = useRef<HTMLDivElement>(null)
  const before = useRef<number | null>(null)
  useEffect(() => {
    const first = before.current
    before.current = null
    if (first === null || shown <= first) return
    const cards = root.current?.closest('[role="tabpanel"]')?.querySelectorAll<HTMLElement>('article h3 a')
    cards?.[first]?.focus({ preventScroll: true })
  }, [shown])

  const more = shown < total && filters.n < FEED_MAX
  return (
    <div ref={root} className="mt-6 flex justify-center">
      {more ? (
        <Button
          variant="soft"
          size="md"
          loading={pending}
          onClick={() => {
            before.current = shown
            go({ ...filters, n: filters.n + FEED_PAGE }, { replace: true, stay: true })
          }}
          className="lg:bg-white lg:hover:bg-lilac lg:active:bg-lilac"
          data-testid="volunteer-more"
        >
          {tUi('showMore')}
        </Button>
      ) : (
        shown === total && <p className="text-small text-muted">{t('feedEnd')}</p>
      )}
    </div>
  )
}

/** Nothing fits the search and the filters (docs/02 §7.33 row 3). */
export function NothingFound() {
  const t = useTranslations('volunteer')
  const { filters, go } = useFeed()
  const reset = {
    children: t('resetFilters'),
    onClick: ({ currentTarget }: MouseEvent<HTMLElement>) => {
      currentTarget.closest<HTMLElement>('[role="tabpanel"]')?.focus({ preventScroll: true }) // this button is about to go
      go({ ...clearSheet(filters), q: '' })
    },
    className: 'lg:bg-white lg:hover:bg-lilac lg:active:bg-lilac',
    'data-testid': 'volunteer-reset',
  }
  return (
    <EmptyState
      size="section"
      art="search-speech"
      title={t('emptyFiltered')}
      body={t('emptyFilteredBody')}
      action={reset}
      className="pt-6"
      data-testid="volunteer-nothing-found"
    />
  )
}
