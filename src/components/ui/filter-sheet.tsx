'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Button } from './button'
import { Sheet, type SheetProps } from './sheet'
import { VisuallyHidden } from './visually-hidden'

type FilterSheetProps = Omit<
  SheetProps,
  'title' | 'art' | 'description' | 'footer' | 'size' | 'reading' | 'dismissible'
> & {
  /** Defaults to `ui.filters` */
  title?: string
  /** One `FilterGroup` per filter */
  children: ReactNode
  /** How many results the choice gives; null while they are being counted */
  count: number | null
  /** `show` gets the count, or «…» while it is not known. `found` says it aloud: «Найдено: {n}», unless it is no total. */
  labels: { reset: string; show: (n: number | '…') => string; found?: (n: number) => string }
  onReset: () => void
  /** Applies the choice; the caller closes the sheet */
  onShow: () => void
  resetTestId?: string
  showTestId?: string
}

/**
 * The full set of filters (docs/02 §5.7.14): a tall sheet with a footer that says how much there is to see. The choice
 * and the count belong to the caller; nobody has to wait for the count to go on.
 */
export function FilterSheet({
  title,
  children,
  count,
  labels,
  onReset,
  onShow,
  resetTestId,
  showTestId,
  ...sheet
}: FilterSheetProps) {
  const t = useTranslations('ui')
  return (
    <Sheet
      {...sheet}
      size="tall"
      title={title ?? t('filters')}
      footer={
        <>
          <Button block onClick={onShow} aria-busy={count === null || undefined} data-testid={showTestId}>
            <span className="tabular-nums">{labels.show(count ?? '…')}</span>
          </Button>
          <Button variant="ghost" block onClick={onReset} data-testid={resetTestId}>
            {labels.reset}
          </Button>
          <VisuallyHidden role="status">
            {count !== null && sheet.open && (labels.found?.(count) ?? t('found', { n: count }))}
          </VisuallyHidden>
        </>
      }
    >
      <div className="flex flex-col gap-7 pt-1 pb-2">{children}</div>
    </Sheet>
  )
}

type FilterGroupProps = {
  /** The filter's name, above its options */
  legend: string
  /** single: `Chip as="radio"` · multi: toggle chips or `ChoiceTile multi` */
  selection: 'single' | 'multi'
  /** chips wrap in rows · tiles stand in two columns */
  layout?: 'chips' | 'tiles'
  children: ReactNode
  className?: string
  'data-testid'?: string
}

/** One filter with its options, in a `FilterSheet` or in the filter column of a desktop page. */
export function FilterGroup({ legend, selection, layout = 'chips', children, className, ...rest }: FilterGroupProps) {
  return (
    <fieldset
      role={selection === 'single' ? 'radiogroup' : undefined}
      // container: with large text the tiles go under each other
      className={cn('@container min-w-0', className)}
      {...rest}
    >
      <legend className="pb-2.5 text-body-strong">{legend}</legend>
      <div className={layout === 'chips' ? 'flex flex-wrap gap-2' : 'grid grid-cols-2 gap-2 @max-[16rem]:grid-cols-1'}>
        {children}
      </div>
    </fieldset>
  )
}
