'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useRef } from 'react'
import type { ShortlistAction } from '@/components/committee/shortlist-toggle'
import { StudentCard } from '@/components/committee/student-card'
import { Button } from '@/components/ui/button'
import type { StudentCardItem } from '../types'

export const ON_MIST = 'lg:bg-white lg:hover:bg-lilac lg:active:bg-lilac'

type StudentCardsProps = {
  students: StudentCardItem[]
  star: ShortlistAction
  loading: boolean
  /** null after the last student */
  onMore: (() => void) | null
  /** The address may name a later page: the table has pages, and links to them are passed on. */
  onBefore: (() => void) | null
}

/** The search as cards: below 1200 px, and beside the filters for whoever prefers them */
export function StudentCards({ students, star, loading, onMore, onBefore }: StudentCardsProps) {
  const t = useTranslations('ui')
  const list = useRef<HTMLUListElement>(null)
  // The keyboard goes on at the first new card, not behind the last one.
  const before = useRef<number | null>(null)
  const count = students.length
  useEffect(() => {
    const first = before.current
    if (first === null || count <= first) return
    before.current = null
    list.current?.querySelectorAll<HTMLElement>('article h2 a')[first]?.focus({ preventScroll: true })
  }, [count])

  return (
    <>
      {onBefore && (
        <div className="mb-4 flex justify-center">
          <Button variant="soft" size="md" onClick={onBefore} className={ON_MIST} data-testid="committee-show-before">
            {t('prevPage')}
          </Button>
        </div>
      )}
      <ul ref={list} className="grid content-start gap-3 md:grid-cols-2 lg:gap-6 xl:grid-cols-3">
        {students.map((student) => (
          <StudentCard key={student.id} as="li" titleAs="h2" student={student} star={star} />
        ))}
      </ul>
      {onMore && (
        <div className="mt-6 flex justify-center">
          <Button
            variant="soft"
            size="md"
            loading={loading}
            onClick={() => {
              before.current = count
              onMore()
            }}
            className={ON_MIST}
            data-testid="committee-show-more"
          >
            {t('showMore')}
          </Button>
        </div>
      )}
    </>
  )
}
