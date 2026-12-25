'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { useRun } from '@/lib/use-run'
import { PAST_PAGE } from '../past-list'

/** «Показать ещё» under «Прошедшие». The keyboard goes on at the first new row, not behind the last one. */
export function MorePast({ shown, total }: { shown: number; total: number }) {
  const t = useTranslations('ui')
  const router = useRouter()
  const [pending, run] = useRun()
  const root = useRef<HTMLDivElement>(null)
  const before = useRef<number | null>(null)
  useEffect(() => {
    const first = before.current
    if (first === null || shown <= first) return
    before.current = null
    const rows = root.current?.closest('section')?.querySelectorAll<HTMLElement>('li a[id]')
    rows?.[first]?.focus({ preventScroll: true })
  }, [shown])

  const more = () => {
    before.current = shown
    const params = new URLSearchParams(window.location.search)
    params.set('n', String(shown + PAST_PAGE))
    void run(async () => router.replace(`?${params}`, { scroll: false }))
  }
  return (
    <div ref={root}>
      {shown < total && (
        <Button variant="soft" size="md" loading={pending} onClick={more} className="mt-4" data-testid="past-more">
          {t('showMore')}
        </Button>
      )}
    </div>
  )
}
