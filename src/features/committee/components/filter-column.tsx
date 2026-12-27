'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { nothingTyped } from '../choices'
import type { CommitteeQuery } from '../types'
import { FilterFields, type SchoolOption } from './filter-fields'

type FilterColumnProps = {
  value: CommitteeQuery
  onChange: (next: CommitteeQuery) => void
  schools: SchoolOption[]
  /** Only while something is chosen */
  onReset?: () => void
}

/** The filters beside the table (docs/02 §6.8): every choice counts at once. */
export function FilterColumn({ value, onChange, schools, onReset }: FilterColumnProps) {
  const t = useTranslations('ui')
  const tFeed = useTranslations('volunteer.feed')
  const [typed, setTyped] = useState(nothingTyped)
  return (
    <section
      aria-label={t('filters')}
      className="flex max-h-[calc(100dvh-3rem)] flex-col gap-7 overflow-y-auto rounded-card bg-white p-6"
      data-testid="committee-filter-column"
    >
      <div className="-my-2 flex min-h-11 flex-wrap items-center justify-between gap-x-2">
        <h2 className="text-heading">{t('filters')}</h2>
        {onReset && (
          <Button variant="ghost" onClick={onReset} className="-mr-4" data-testid="committee-column-reset">
            {tFeed('reset')}
          </Button>
        )}
      </div>
      <FilterFields narrow value={value} onChange={onChange} typed={typed} onTyped={setTyped} schools={schools} />
    </section>
  )
}
