'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ListRow } from '@/components/ui/list-row'
import { SearchField } from '@/components/ui/search-field'
import { Tag } from '@/components/ui/tag'
import { isArtName } from '@/config/art'
import type { ActionResult } from '@/lib/errors'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { searchStudents } from '../actions'
import type { StudentPage, StudentRow } from '../types'
import { useStudentMeta } from './student-meta'
import { StudentSheet } from './student-sheet'

type Found = StudentPage & { query: string }
/** What the list should show: a search, or more rows than the first page. */
type Question = { query: string; rows: number }
const FIRST_PAGE: Question = { query: '', rows: 0 }

/** An answer holds one page, so it asks until there are enough rows. */
async function read({ query, rows: wanted }: Question, rows: StudentRow[] = []): Promise<ActionResult<Found>> {
  let offset = rows.length
  let more = true
  do {
    const result = await searchStudents({ query, offset })
    if (!result.ok) return result
    offset += result.data.rows.length
    rows = merge(rows, result.data.rows)
    more = result.data.more
  } while (more && rows.length < wanted)
  return { ok: true, data: { query, rows, more } }
}

/**
 * «Все ученики»: the first page comes with the page itself; a search or «Показать ещё» asks a Server Action, so a
 * child's name never reaches a URL or a server log [N6].
 */
export function StudentDirectory({ initial }: { initial: StudentPage }) {
  const t = useTranslations('teacher.school')
  const tUi = useTranslations('ui')
  const meta = useStudentMeta()
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Found>() // undefined: the untouched first page
  const newest = useRef(FIRST_PAGE)
  const unanswered = useRef<string>(null)
  const [pending, act] = useAct()
  const { value: openedId, show, sheet } = useSheet<string>()
  const page = found ?? initial
  const opened = page.rows.find((s) => s.id === openedId)

  /** On a slow network answers arrive late: only the one to the newest question is shown. */
  const ask = async (question: Question, shown?: StudentRow[]) => {
    newest.current = question
    const result = await read(question, shown)
    if (result.ok && newest.current === question) setFound(result.data)
    return result
  }
  const search = (next: string) => {
    unanswered.current = null
    if (!next.trim()) {
      newest.current = FIRST_PAGE
      return setFound(undefined)
    }
    let answered = false
    const settled = act(() => ask({ query: next, rows: 1 }), { onOk: () => void (answered = true) })
    void settled.then(() => {
      if (!answered) unanswered.current = next
    })
  }
  const more = () => act(() => ask({ query: found?.query ?? '', rows: page.rows.length + 1 }, page.rows))

  // Every decision, in a sheet here or in the queues above, brings a new first page: read the rows on screen again.
  const follow = useEffectEvent(() => {
    if (newest.current !== FIRST_PAGE) ask({ ...newest.current }).catch(() => {}) // no network: the rows stay
  })
  useEffect(() => follow(), [initial])

  return (
    <>
      <SearchField
        value={query}
        onChange={setQuery}
        onDebouncedChange={search}
        onSubmit={(next) => next === unanswered.current && search(next)} // Enter repeats a search that failed
        placeholder={t('searchStudents')}
        aria-label={t('searchStudents')}
        maxLength={80}
        resultCount={found?.query ? page.rows.length : undefined}
        className="mb-2"
        data-testid="school-search"
      />
      {page.rows.length === 0 ? (
        <p className="py-3 text-label text-muted">{t(found?.query ? 'nobodyFound' : 'noStudents')}</p>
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
      {opened && <StudentSheet student={opened} sheet={sheet} />}
    </>
  )
}

/** Somebody may have joined between two pages: nobody appears twice. */
const merge = (a: StudentRow[], b: StudentRow[]) => [...a, ...b.filter((s) => !a.some((x) => x.id === s.id))]
