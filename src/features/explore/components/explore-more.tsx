'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PAGES_MAX } from '@/features/works/feed-state'
import { useExplore } from './explore-controls'

/** «Показать ещё» (P4-S17). The page stays where it is, and the keyboard goes on at the first new card. */
export function ShowMore({ shown, more }: { shown: number; more: boolean }) {
  const tUi = useTranslations('ui')
  const { state, go, pending } = useExplore()
  const root = useRef<HTMLDivElement>(null)
  const before = useRef<number | null>(null)
  useEffect(() => {
    const first = before.current
    before.current = null
    if (first === null || shown <= first) return
    const cards = root.current?.closest('section')?.querySelectorAll<HTMLElement>('article h3 :is(a, button)')
    cards?.[first]?.focus({ preventScroll: true })
  }, [shown])

  return (
    <div ref={root} className="mt-6 flex justify-center">
      {!more ? (
        <p className="text-small text-muted">{tUi('end')}</p>
      ) : (
        state.page < PAGES_MAX && (
          <Button
            variant="soft"
            size="md"
            loading={pending}
            onClick={() => {
              before.current = shown
              go({ ...state, page: state.page + 1 }, { replace: true })
            }}
            data-testid="explore-more"
          >
            {tUi('showMore')}
          </Button>
        )
      )}
    </div>
  )
}

/** Nothing fits the search (docs/02 §7.33 row 3). The word may well be found under another chip. */
export function NothingFound() {
  const t = useTranslations('explore')
  const tUi = useTranslations('ui')
  const tVolunteer = useTranslations('volunteer')
  const { linkTo } = useExplore()
  const reset = {
    ...linkTo({ chip: 'all', q: '', page: 1 }),
    children: tVolunteer('resetFilters'),
    'data-testid': 'explore-reset',
  }
  return (
    <EmptyState
      size="section"
      art="search-speech"
      title={tUi('nothingFound')}
      body={t('nothingBody')}
      action={reset}
      className="pt-8"
      data-testid="explore-nothing-found"
    />
  )
}
