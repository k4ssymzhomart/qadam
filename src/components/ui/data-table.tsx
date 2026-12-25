import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type DataColumn<Row> = {
  key: string
  header: string
  /** Numbers: right-aligned, `tabular-nums` */
  numeric?: boolean
  /** The column that names the row (`<th scope="row">`); it holds the row's link, because a row is never a link. */
  rowHeader?: boolean
  /** Buttons column: its header is read by screen readers only */
  actions?: boolean
  cell: (row: Row) => ReactNode
}

type DataTableProps<Row> = {
  /** Read by screen readers only */
  caption: string
  columns: DataColumn<Row>[]
  rows: Row[]
  rowKey: (row: Row) => string
  rowTestId?: string
  /** `EmptyState size="section"` */
  empty: ReactNode
  /** Layout only */
  className?: string
  'data-testid'?: string
}

const EDGE = 'first:pl-6 last:pr-6'

/**
 * A native table on a white card (docs/02 §5.7.15), scrolling sideways inside the card when it does not fit.
 * P2 needs neither sorting, paging nor selection; the screens that do add them.
 */
export function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  rowTestId,
  empty,
  className,
  ...rest
}: DataTableProps<Row>) {
  if (rows.length === 0) return <div className={cn('rounded-card bg-white p-6', className)}>{empty}</div>
  return (
    // Focusable, so the keyboard can scroll it (WCAG 2.1.1)
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className={cn('overflow-x-auto rounded-card bg-white', className)}
      {...rest}
    >
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cn(
                  'sticky top-0 h-11 border-b border-line bg-white px-3 text-small-strong whitespace-nowrap text-muted',
                  c.numeric && 'text-right',
                  EDGE,
                )}
              >
                {c.actions ? <span className="sr-only">{c.header}</span> : c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              data-id={rowKey(row)}
              data-testid={rowTestId}
              className="group/tr transition-colors duration-(--dur-fast) hover:bg-mist"
            >
              {columns.map((c) => {
                const Cell = c.rowHeader ? 'th' : 'td'
                return (
                  <Cell
                    key={c.key}
                    scope={c.rowHeader ? 'row' : undefined}
                    className={cn(
                      'h-16 border-b border-line px-3 py-2 text-label font-normal group-last/tr:border-b-0',
                      c.rowHeader && 'text-body-strong',
                      c.numeric && 'text-right tabular-nums',
                      EDGE,
                    )}
                  >
                    {c.cell(row)}
                  </Cell>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
