import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { SelectableRow } from './data-table-row'
import { IconButton } from './icon-button'
import { VisuallyHidden } from './visually-hidden'

export type DataColumn<Row> = {
  key: string
  header: string
  /** Numbers: right-aligned, `tabular-nums` */
  numeric?: boolean
  /** The column that names the row (`<th scope="row">`); it holds the row's link, because a row is never a link. */
  rowHeader?: boolean
  /** Buttons column: its header is read by screen readers only */
  actions?: boolean
  /** Layout only, on the header and every cell: `w-24`, `min-w-65` */
  className?: string
  cell: (row: Row) => ReactNode
}

/** The way to another page: a link, a handler (client callers), or null where there is none */
type PageStep = string | (() => void) | null
export type DataPaging = {
  from: number
  to: number
  /** Only when it is known: «1–50 из 248», else «1–20» */
  total?: number
  prev: PageStep
  next: PageStep
}

export type DataTableProps<Row> = {
  /** Read by screen readers only */
  caption: string
  columns: DataColumn<Row>[]
  rows: Row[]
  rowKey: (row: Row) => string
  rowTestId?: string
  /** `EmptyState size="section"` */
  empty: ReactNode
  /** Above the table: the count, a button. It wraps by itself. */
  toolbar?: ReactNode
  paging?: DataPaging
  /** The row whose details stand beside the table */
  selectedKey?: string | null
  /** Client callers only: a click, Enter or Space on a row gives its key, Esc gives null. */
  onSelect?: (key: string | null) => void
  /** Eight empty rows instead of `rows` */
  loading?: boolean
  /** In a card that has its own white ground and padding (a dashboard) */
  flush?: boolean
  /** Layout only */
  className?: string
  'data-testid'?: string
}

const SKELETON_ROWS = 8
const EDGE = 'first:pl-6 last:pr-6'
/** The first cell of the selected row: 2 px of violet instead of 2 px of padding, so that nothing shifts */
const SELECTED = 'first:border-l-2 first:border-l-violet'

/**
 * A native table on a white card (docs/02 §5.7.15), scrolling inside the card when it does not fit: sideways, and from
 * 1200 px, where it is taller than the window, also down, under its header. It works in server components; `onSelect` and
 * paging with handlers need a client one. Links in a row that can be selected are ink or `violet-press` (it turns lilac).
 */
export function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  rowTestId,
  empty,
  toolbar,
  paging,
  selectedKey = null,
  onSelect,
  loading = false,
  flush = false,
  className,
  ...rest
}: DataTableProps<Row>) {
  const t = useTranslations('ui')
  const card = cn('min-w-0', !flush && 'rounded-card bg-white', className)
  const bar = toolbar != null && (
    <div className={cn('flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2', !flush && 'px-6')}>
      {toolbar}
    </div>
  )
  if (rows.length === 0 && !loading) {
    return (
      <div className={card} {...rest}>
        {bar}
        <div className={cn(!flush && (bar ? 'px-6 pb-6' : 'p-6'))}>{empty}</div>
      </div>
    )
  }

  const cellClass = (c: DataColumn<Row>, selected = false) =>
    cn(
      'h-16 border-b border-line px-3 py-2 text-label font-normal group-last/tr:border-b-0',
      c.rowHeader && 'text-body-strong',
      c.numeric && 'text-right tabular-nums',
      !flush && EDGE,
      selected && [SELECTED, flush ? 'first:pl-2.5' : 'first:pl-5.5'],
      c.className,
    )
  const chosen = rows.some((row) => rowKey(row) === selectedKey)

  return (
    <div className={card} {...rest}>
      {bar}
      {/* Focusable, so the keyboard can scroll it (WCAG 2.1.1) */}
      <div
        role="region"
        aria-label={caption}
        aria-busy={loading || undefined}
        tabIndex={0}
        className={cn(
          // isolate: its header must not slide over a sticky bar of the page
          'isolate overflow-x-auto focus-visible:-outline-offset-2 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto',
          flush ? '-mx-3 rounded-field' : [!bar && 'rounded-t-card', !paging && 'rounded-b-card'],
        )}
      >
        {/* separate: a header that stays in place would leave collapsed borders behind */}
        <table className="w-full border-separate border-spacing-0 text-left">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn(
                    'sticky top-0 z-(--z-sticky) h-11 border-b border-line bg-white px-3 text-small-strong whitespace-nowrap text-muted',
                    c.numeric && 'text-right',
                    !flush && EDGE,
                    c.className,
                  )}
                >
                  {c.actions ? <span className="sr-only">{c.header}</span> : c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: SKELETON_ROWS }, (_, i) => (
                  <tr key={i} aria-hidden="true" data-testid="skeleton-row" className="group/tr">
                    {columns.map((c) => (
                      <td key={c.key} className={cellClass(c)}>
                        {/* The rows keep their place at once; the bars come after 300 ms, so they never flash. */}
                        <span className="block animate-fade-in [animation-delay:300ms]">
                          <span
                            className={cn(
                              'block h-3.5 rounded-full bg-mist motion-safe:animate-pulse-soft',
                              c.numeric || c.actions ? 'ml-auto w-8' : i % 2 ? 'w-2/5' : 'w-3/5',
                            )}
                          />
                        </span>
                      </td>
                    ))}
                  </tr>
                ))
              : rows.map((row, i) => {
                  const key = rowKey(row)
                  const selected = key === selectedKey
                  const look = cn(
                    'group/tr transition-colors duration-(--dur-fast)',
                    selected ? 'bg-lilac' : 'hover:bg-mist',
                  )
                  const cells = columns.map((c) => {
                    const Cell = c.rowHeader ? 'th' : 'td'
                    return (
                      <Cell key={c.key} scope={c.rowHeader ? 'row' : undefined} className={cellClass(c, selected)}>
                        {c.cell(row)}
                      </Cell>
                    )
                  })
                  return onSelect ? (
                    <SelectableRow
                      key={key}
                      id={key}
                      selected={selected}
                      tabStop={selected || (!chosen && i === 0)}
                      onSelect={onSelect}
                      data-testid={rowTestId}
                      className={look}
                    >
                      {cells}
                    </SelectableRow>
                  ) : (
                    <tr
                      key={key}
                      data-id={key}
                      data-testid={rowTestId}
                      aria-current={selected || undefined}
                      className={look}
                    >
                      {cells}
                    </tr>
                  )
                })}
          </tbody>
        </table>
        {loading && <VisuallyHidden>{t('loading')}</VisuallyHidden>}
      </div>
      {paging && <Pages paging={paging} flush={flush} />}
    </div>
  )
}

function Pages({ paging: { from, to, total, prev, next }, flush }: { paging: DataPaging; flush: boolean }) {
  const t = useTranslations('ui')
  return (
    <nav
      aria-label={t('pages')}
      className={cn(
        'flex min-h-16 flex-wrap items-center justify-end border-t border-line py-2',
        !flush && 'pr-4 pl-6',
      )}
    >
      <p className="mr-2 text-label text-muted tabular-nums" aria-live="polite" data-testid="page-range">
        {total === undefined ? t('pageRange', { from, to }) : t('pageRangeOf', { from, to, total })}
      </p>
      <div className="flex">
        <Step to={prev} glyph="back" label={t('prevPage')} data-testid="page-prev" />
        <Step to={next} glyph="chevron-right" label={t('nextPage')} data-testid="page-next" />
      </div>
    </nav>
  )
}

type StepProps = { to: PageStep; glyph: 'back' | 'chevron-right'; label: string; 'data-testid': string }

function Step({ to, ...button }: StepProps) {
  if (typeof to === 'string') return <IconButton href={to} {...button} />
  if (to) return <IconButton onClick={to} {...button} />
  // Not `disabled`: on the last page the focus stays on the button that led there
  return <IconButton aria-disabled="true" className="opacity-40" {...button} />
}
