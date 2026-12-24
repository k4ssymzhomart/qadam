'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ListRow } from '@/components/ui/list-row'
import { SearchField } from '@/components/ui/search-field'
import { Tag } from '@/components/ui/tag'
import { isArtName } from '@/config/art'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { searchStudents } from '../actions'
import type { StudentPage, StudentRow } from '../types'
import { useStudentMeta } from './student-meta'
import { StudentSheet } from './student-sheet'

/**
 * «Все ученики»: the first page comes with the page itself; a search or «Показать ещё» asks a Server Action, so a
 * child's name never reaches a URL or a server log [N6].
 */
export function StudentDirectory({ initial }: { initial: StudentPage }) {
  const t = useTranslations('teacher.school')
  const tUi = useTranslations('ui')
  const meta = useStudentMeta()
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<StudentPage>() // undefined: the untouched first page, fresh after every action
  const [pending, act] = useAct()
  const { value: openedId, show, sheet } = useSheet<string>()
  const page = found ?? initial
  const opened = page.rows.find((s) => s.id === openedId)

  const search = (next: string) => {
    if (!next.trim()) return setFound(undefined)
    void act(() => searchStudents({ query: next, offset: 0 }), { onOk: setFound })
  }
  const more = () =>
    act(() => searchStudents({ query, offset: page.rows.length }), {
      onOk: (next) => setFound({ rows: merge(page.rows, next.rows), more: next.more }),
    })
  /** A decision in the sheet: read the rows on screen again. */
  const reload = async () => {
    if (!found) return
    const rows: StudentRow[] = []
    let last: StudentPage = { rows: [], more: true }
    while (last.more && rows.length < found.rows.length) {
      const result = await searchStudents({ query, offset: rows.length })
      if (!result.ok) return
      last = result.data
      rows.push(...last.rows)
    }
    setFound({ rows, more: last.more })
  }

  return (
    <>
      <SearchField
        value={query}
        onChange={setQuery}
        onDebouncedChange={search}
        placeholder={t('searchStudents')}
        aria-label={t('searchStudents')}
        maxLength={80}
        resultCount={found && query ? page.rows.length : undefined}
        className="mb-2"
        data-testid="school-search"
      />
      {page.rows.length === 0 ? (
        <p className="py-3 text-label text-muted">{t(query ? 'nobodyFound' : 'noStudents')}</p>
      ) : (
        <ul aria-busy={pending || undefined}>
          {page.rows.map((s) => (
            <ListRow
              as="li"
              key={s.id}
              data-id={s.id}
              data-testid="school-directory-row"
              leading={
                <Avatar name={s.name} preset={isArtName(s.preset) ? s.preset : undefined} size={40} decorative />
              }
              label={s.name}
              sublabel={meta(s)}
              trailing={s.via ? 'chevron' : 'tag'}
              trailingContent={
                s.via ? undefined : (
                  <Tag tone="quiet" label={s.declined ? t('declinedTag', { date: s.declined }) : t('waitingTag')} />
                )
              }
              onClick={() => show(s.id)}
            />
          ))}
        </ul>
      )}
      {page.more && (
        <Button
          variant="soft"
          size="md"
          loading={pending}
          onClick={() => void more()}
          className="mt-4"
          data-testid="school-more"
        >
          {tUi('showMore')}
        </Button>
      )}
      {opened && <StudentSheet student={opened} sheet={sheet} onChanged={() => void reload()} />}
    </>
  )
}

/** Somebody may have joined between two pages: nobody appears twice. */
const merge = (a: StudentRow[], b: StudentRow[]) => [...a, ...b.filter((s) => !a.some((x) => x.id === s.id))]
