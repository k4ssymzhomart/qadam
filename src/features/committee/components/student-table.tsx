'use client'
import { useLocale, useTranslations } from 'next-intl'
import { ShortlistToggle, type ShortlistAction } from '@/components/committee/shortlist-toggle'
import { StudentLink } from '@/components/committee/student-link'
import { Avatar } from '@/components/ui/avatar'
import { DataTable, type DataColumn, type DataPaging } from '@/components/ui/data-table'
import { Tag } from '@/components/ui/tag'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { cn } from '@/lib/cn'
import { hoursText } from '@/lib/hours'
import type { StudentCardItem } from '../types'

const TAGS = 2
// Beside the filters, or beside the details of a student, there is no room for every column: first the tags go, then two of
// the counts. The rest is what the list is ordered by, and the star. The details and the card show everything.
const WIDE = '@max-[57.5rem]:hidden'
const MEDIUM = '@max-[43.75rem]:hidden'

type StudentTableProps = {
  students: StudentCardItem[]
  paging: DataPaging
  selected: string | null
  onSelect: (id: string | null) => void
  star: ShortlistAction
}

/** The search from 1200 px on (docs/02 §6.8): no way to sort, because the order is that of the database. */
export function StudentTable({ students, paging, selected, onSelect, star }: StudentTableProps) {
  const t = useTranslations('committee')
  const locale = useLocale()

  const columns: DataColumn<StudentCardItem>[] = [
    {
      key: 'student',
      header: t('col.student'),
      rowHeader: true,
      className: 'min-w-65',
      cell: ({ id, name, avatar, line }) => (
        <div className="flex items-center gap-3">
          <Avatar name={name} preset={avatar ?? undefined} size={40} decorative />
          <div className="flex min-w-0 flex-col">
            <StudentLink
              studentId={id}
              className={cn(
                'relative w-fit font-semibold wrap-anywhere underline-offset-4 hover:underline aria-busy:opacity-60',
                // 44 px to tap, also for a short name
                "before:absolute before:top-1/2 before:left-1/2 before:h-11 before:w-full before:min-w-11 before:-translate-1/2 before:content-['']",
              )}
            >
              {name}
            </StudentLink>
            <span className="text-small text-muted">{line}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'directions',
      header: t('col.directions'),
      className: `w-55 min-w-55 ${WIDE}`,
      cell: ({ tags }) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {tags.slice(0, TAGS).map((tag) => (
            <Tag key={tag} label={tag} />
          ))}
          {tags.length > TAGS && (
            <span className="text-small text-muted">
              <span aria-hidden="true">+{tags.length - TAGS}</span>
              <VisuallyHidden>{t('moreTags', { n: tags.length - TAGS })}</VisuallyHidden>
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'projects',
      header: t('sections.projects'),
      numeric: true,
      className: `w-24 ${MEDIUM}`,
      cell: ({ counts }) => counts.projects,
    },
    {
      key: 'research',
      header: t('sections.research'),
      numeric: true,
      className: `w-24 ${MEDIUM}`,
      cell: ({ counts }) => counts.research,
    },
    {
      key: 'hours',
      header: t('filter.hours'),
      numeric: true,
      className: 'w-24',
      cell: ({ counts }) => hoursText(counts.hours, locale),
    },
    {
      key: 'certificates',
      header: t('sections.certificates'),
      numeric: true,
      className: 'w-24',
      cell: ({ counts }) => counts.certificates,
    },
    {
      key: 'star',
      header: t('shortlistAdd'),
      actions: true,
      className: 'w-14 pl-0',
      cell: ({ id, name, saved }) => (
        <ShortlistToggle studentId={id} name={name} saved={saved} action={star} data-testid="student-row-shortlist" />
      ),
    },
  ]

  return (
    <DataTable
      caption={t('tableCaption')}
      columns={columns}
      rows={students}
      rowKey={({ id }) => id}
      rowTestId="student-row"
      empty={null}
      paging={paging}
      selectedKey={selected}
      onSelect={onSelect}
      className="@container"
      data-testid="committee-table"
    />
  )
}
