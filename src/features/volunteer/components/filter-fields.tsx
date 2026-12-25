'use client'
import { useTranslations } from 'next-intl'
import { useId, useState, type ChangeEvent } from 'react'
import { Chip } from '@/components/ui/chip'
import { ChoiceTile } from '@/components/ui/choice-tile'
import { DateTimeField } from '@/components/ui/date-time-field'
import { FilterGroup } from '@/components/ui/filter-sheet'
import { categories, type Category } from '@/config/categories'
import { FEED_PAGE, type FeedFilters } from '../feed-filters'
import { normalizeFilters } from '../sheet-filters'

const ORGANISERS = [
  { key: 'teachers', label: 'feed.teachers' },
  { key: 'school', label: 'feed.school' },
  { key: 'students', label: 'feed.students' },
] as const

type FilterFieldsProps = {
  value: FeedFilters
  onChange: (next: FeedFilters) => void
  /** The 280 px column of the desktop page: categories as chips, dates under each other */
  narrow?: boolean
}
type Days = { from: string; to: string }
const daysOf = ({ from = '', to = '' }: Pick<FeedFilters, 'from' | 'to'>): Days => ({ from, to })

/** All filters of the feed [F2.1]: in the sheet of phones and tablets, and in the column beside the desktop list. */
export function FilterFields({ value, onChange, narrow = false }: FilterFieldsProps) {
  const t = useTranslations('volunteer')
  const tCategory = useTranslations('categories')
  const name = useId() // the sheet and the column may be on the page together
  const set = (patch: Partial<FeedFilters>) => onChange({ ...value, n: FEED_PAGE, ...patch })

  // A range has no address before its first day, and a year is typed digit by digit: both live here until they count
  const [picking, setPicking] = useState(value.when === 'range')
  const [days, setDays] = useState(daysOf(value))
  const outside = `${value.when}:${value.from ?? ''}:${value.to ?? ''}`
  const [seen, setSeen] = useState(outside)
  if (seen !== outside) {
    setSeen(outside)
    const typed = normalizeFilters({ ...value, when: 'range', ...days })
    const elsewhere = typed.from !== value.from || typed.to !== value.to // changed by Back, a chip or the reset
    if (elsewhere) setDays(daysOf(value))
    if (elsewhere || value.when !== null) setPicking(value.when === 'range')
  }
  const when = value.when ?? (picking ? 'range' : null)
  const pickDays = (next: Days) => {
    setDays(next)
    set({ when: 'range', from: next.from || undefined, to: next.to || undefined })
  }

  /** A second tap on the chosen option takes it off: there is no chip for «any». */
  const option = <T extends string>(
    group: string,
    key: T,
    label: string,
    chosen: boolean,
    choose: (key: T | null) => void,
  ) => ({
    as: 'radio' as const,
    name: `${name}-${group}`,
    value: key,
    label,
    selected: chosen,
    onChange: () => choose(key),
    onClick: () => chosen && choose(null),
    'data-testid': `volunteer-filter-${group}-${key}`,
  })

  const day = (end: keyof Days, label: string) => ({
    type: 'date' as const,
    label,
    value: days[end],
    onChange: (e: ChangeEvent<HTMLInputElement>) => pickDays({ ...days, [end]: e.target.value }),
    'data-testid': `volunteer-filter-${end}`,
  })

  const chooseWhen = (key: 'today' | 'week' | 'month' | 'range' | null) => {
    setPicking(key === 'range')
    if (key === 'range') return pickDays(days)
    set({ when: key, from: undefined, to: undefined })
  }
  const toggleCategory = (key: Category) => {
    const chosen = value.categories.includes(key)
    set({ categories: chosen ? value.categories.filter((c) => c !== key) : [...value.categories, key] })
  }

  return (
    <>
      <FilterGroup legend={t('feed.date')} selection="single">
        <Chip {...option('when', 'today', t('feed.today'), when === 'today', chooseWhen)} />
        <Chip {...option('when', 'week', t('thisWeek'), when === 'week', chooseWhen)} />
        <Chip {...option('when', 'month', t('feed.thisMonth'), when === 'month', chooseWhen)} />
        <Chip {...option('when', 'range', t('feed.pickDates'), when === 'range', chooseWhen)} />
        {when === 'range' && (
          <DateTimeField
            legend={t('feed.pickDates')}
            className={narrow ? 'mt-2 w-full grid-cols-1' : 'mt-2 w-full'}
            start={day('from', t('feed.from'))}
            end={day('to', t('feed.to'))}
          />
        )}
      </FilterGroup>
      <FilterGroup legend={t('feed.format')} selection="single">
        {(['offline', 'online', 'hybrid'] as const).map((key) => (
          <Chip
            key={key}
            {...option('format', key, t(`format.${key}`), value.format === key, (format) => set({ format }))}
          />
        ))}
      </FilterGroup>
      <FilterGroup legend={t('feed.spots')} selection="single">
        <Chip
          {...option('spots', 'any', t('feed.spotsAny'), value.spots === null, () => set({ spots: null }))}
          onClick={undefined}
        />
        <Chip {...option('spots', 'free', t('feed.spotsFree'), value.spots === 'free', (spots) => set({ spots }))} />
        <Chip {...option('spots', '10', t('feed.spots10'), value.spots === '10', (spots) => set({ spots }))} />
      </FilterGroup>
      <FilterGroup legend={t('feed.organiser')} selection="single">
        {ORGANISERS.map(({ key, label }) => (
          <Chip
            key={key}
            {...option('organiser', key, t(label), value.organiser === key, (organiser) => set({ organiser }))}
          />
        ))}
      </FilterGroup>
      <FilterGroup legend={t('feed.category')} selection="multi" layout={narrow ? 'chips' : 'tiles'}>
        {categories.map(({ key, art }) =>
          narrow ? (
            <Chip
              key={key}
              label={tCategory(key)}
              selected={value.categories.includes(key)}
              onClick={() => toggleCategory(key)}
              data-testid={`volunteer-filter-category-${key}`}
            />
          ) : (
            <ChoiceTile
              key={key}
              variant="row"
              multi
              art={art}
              label={tCategory(key)}
              selected={value.categories.includes(key)}
              onChange={() => toggleCategory(key)}
              data-testid={`volunteer-filter-category-${key}`}
            />
          ),
        )}
      </FilterGroup>
    </>
  )
}
