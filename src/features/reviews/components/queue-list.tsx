import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { DataTable, type DataColumn } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { ListRow } from '@/components/ui/list-row'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { cn } from '@/lib/cn'
import { isNarrowed } from '../queue-filters'
import type { ReviewQueue, ReviewQueueState, ReviewRow } from '../types'
import { NothingFound } from './queue-controls'
import { Words } from './words'

type QueueListProps = Pick<ReviewQueue, 'rows'> & { state: ReviewQueueState }

/** The works of one segment: a list on phones and tablets, a table from 1200 px (P5 §6.2.2) [F3.4]. */
export function QueueList({ rows, state }: QueueListProps) {
  if (rows.length === 0)
    return (
      <div className="lg:rounded-card lg:bg-white lg:p-6">
        {isNarrowed(state) ? <NothingFound /> : <NothingHere seg={state.seg} />}
      </div>
    )
  return (
    <>
      <ul className="lg:hidden">
        {rows.map((row) => (
          <QueueRow key={row.key} row={row} seg={state.seg} />
        ))}
      </ul>
      <QueueTable rows={rows} seg={state.seg} />
    </>
  )
}

const reviewHref = (id: string) => `/teacher/reviews/${id}`
type RowProps = { row: ReviewRow; seg: ReviewQueueState['seg'] }

/** «Ждут»: everything there waits. The other two hold works in different states. */
function Pill({ row, seg }: RowProps) {
  const t = useTranslations('projects')
  if (seg === 'waiting') return null
  const status = row.decision ?? row.status
  return <StatusPill kind="work_status" status={status} label={t(`status.${status}`)} />
}

function QueueRow({ row, seg }: RowProps) {
  const t = useTranslations('projects')
  return (
    <ListRow
      as="li"
      href={reviewHref(row.id)}
      label={row.title}
      sublabel={
        <>
          <Words text={[row.who, row.subjectLabel, row.when].filter(Boolean).join(' · ')} />
          {(seg !== 'waiting' || row.round > 1) && (
            <span className="mt-1.5 flex flex-wrap gap-1.5">
              <Pill row={row} seg={seg} />
              {row.round > 1 && <Tag tone="quiet" label={t('round', { n: String(row.round) })} />}
            </span>
          )}
        </>
      }
      data-testid="review-queue-row"
      data-id={row.id}
    />
  )
}

function QueueTable({ rows, seg }: { rows: ReviewRow[]; seg: ReviewQueueState['seg'] }) {
  const t = useTranslations('teacher.review')
  const tProjects = useTranslations('projects')
  const columns: DataColumn<ReviewRow>[] = [
    {
      key: 'work',
      header: t('col.work'),
      rowHeader: true,
      className: 'min-w-50',
      cell: (row) => (
        <>
          <Link
            href={reviewHref(row.id)}
            className={cn(
              'relative inline-block min-w-11 wrap-anywhere underline-offset-4 hover:underline',
              // 44 px to tap, also for a title of one word
              "before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']",
            )}
          >
            {row.title}
          </Link>
          <span className="block text-small font-normal text-muted">
            <Words
              text={[row.type === 'project' ? tProjects('type.project') : tProjects('type.research'), row.subjectLabel]
                .filter(Boolean)
                .join(' · ')}
            />
          </span>
        </>
      ),
    },
    {
      key: 'author',
      header: t('col.author'),
      className: 'min-w-36 xl:min-w-44',
      cell: ({ who }) => <Words text={who} />,
    },
    { key: 'round', header: t('filter.round'), numeric: true, cell: ({ round }) => round },
  ]
  if (seg !== 'waiting')
    columns.push({
      key: 'decision',
      header: t('decision'),
      className: 'xl:whitespace-nowrap',
      cell: (row) => <Pill row={row} seg={seg} />,
    })
  columns.push({
    key: 'when',
    header: seg === 'waiting' ? t('col.waiting') : t('col.date'),
    className: seg === 'done' ? 'whitespace-nowrap' : 'min-w-38 xl:whitespace-nowrap', // «ждёт с сегодняшнего дня»
    cell: ({ when }) => when,
  })
  return (
    <DataTable
      caption={t('caption')}
      columns={columns}
      rows={rows}
      rowKey={({ key }) => key}
      rowTestId="review-queue-row"
      empty={null}
      className="hidden lg:block"
      data-testid="review-queue-table"
    />
  )
}

function NothingHere({ seg }: { seg: ReviewQueueState['seg'] }) {
  const t = useTranslations('teacher.review')
  const { art, title, body } = {
    waiting: { art: 'party', title: t('empty'), body: t('emptyBody') } as const,
    mine: { art: 'envelope', title: t('emptyMine'), body: t('emptyMineBody') } as const,
    done: { art: 'clipboard', title: t('emptyDone'), body: t('emptyDoneBody') } as const,
  }[seg]
  return <EmptyState art={art} title={title} body={body} data-testid="review-queue-empty" />
}
