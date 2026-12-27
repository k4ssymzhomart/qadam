'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { ShortlistAction } from '@/components/committee/shortlist-toggle'
import { keepStar } from '@/components/committee/stars'
import { StudentCard } from '@/components/committee/student-card'
import { ActionBar } from '@/components/shell/action-bar'
import { AppHeader } from '@/components/shell/app-header'
import { BentoCard } from '@/components/shell/bento-grid'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useToast } from '@/components/ui/toast'
import { ExportSheet } from '@/features/export/components/export-sheet'
import { cn } from '@/lib/cn'
import type { ActionResult } from '@/lib/errors'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { saveShortlistNote } from '../actions'
import type { StudentCardItem } from '../types'
import { NoteSheet } from './note-sheet'
import { useShortlist } from './use-shortlist'

/** As many as one file holds (P5 §8, rate limits) */
const EXPORT_MAX = 50

type ShortlistScreenProps = {
  viewerId: string
  students: StudentCardItem[]
  /** `toggleShortlist` itself */
  star: ShortlistAction
}

/**
 * My shortlist [FLOW4] (docs/02 §7.22, §6.6): cards with a private note, and the export. From 1200 px on the title and
 * «Экспорт» stand on a violet strip; it is the same button everywhere.
 */
export function ShortlistScreen({ viewerId, students, star }: ShortlistScreenProps) {
  const t = useTranslations('committee')
  const tNav = useTranslations('nav')
  const tVolunteer = useTranslations('volunteer')
  const toast = useToast()
  const [, act] = useAct()
  const { items, remove, putBack, change } = useShortlist(students)
  const note = useSheet<StudentCardItem>()
  const about = note.value
  const [exporting, setExporting] = useState(false)
  const n = items.length

  /** The card goes at once. The note would go with it, so the toast can bring both back. */
  const takeOff = async (student: StudentCardItem) => {
    const place = items.indexOf(student)
    let agreed = false
    remove(student.id)
    await act(() => star({ studentId: student.id, on: false }), {
      onOk: () => {
        agreed = true
        keepStar(student.id, false)
        toast.show({
          message: t('removed'),
          action: { label: tVolunteer('undo'), onClick: () => undo(student, place) },
        })
      },
    })
    if (!agreed) putBack(student, place) // refused, lost on the way, or there is no connection
  }
  const undo = (student: StudentCardItem, place: number) =>
    void act(async () => {
      const starred: ActionResult<unknown> = await star({ studentId: student.id, on: true })
      if (!starred.ok) return starred
      keepStar(student.id, true)
      putBack({ ...student, note: null }, place)
      if (!student.note) return starred
      const noted = await saveShortlistNote({ studentId: student.id, note: student.note })
      if (noted.ok) change(student.id, noted.data.note)
      return noted
    })

  if (n === 0)
    return (
      <div className="flex min-h-[calc(100dvh-var(--tabbar-h))] flex-col md:min-h-dvh" data-testid="shortlist">
        <AppHeader variant="root" title={tNav('shortlist')} />
        <EmptyState
          art="target"
          title={t('shortlistEmpty')}
          body={t('shortlistEmptyBody')}
          action={{ href: '/committee', children: t('findStudents') }}
          headingLevel="h2"
          className="flex-1 px-page max-[359px]:px-page-sm md:px-0"
          data-testid="shortlist-empty"
        />
      </div>
    )

  return (
    <div className="lg:min-h-dvh lg:bg-mist lg:px-page-lg lg:py-12" data-testid="shortlist">
      <div
        className={cn(
          'flex flex-col md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-end',
          'lg:mx-auto lg:max-w-app lg:grid-cols-12 lg:items-center',
        )}
      >
        {/* On a phone the bar stands last and sticks to the bottom; in the DOM it follows the title, as on wide screens */}
        <div className="contents max-md:*:-order-2 lg:hidden">
          <AppHeader variant="root" title={tNav('shortlist')} />
        </div>
        <BentoCard
          hero
          span={12}
          className="hidden min-h-30 justify-center lg:col-start-1 lg:row-start-1 lg:flex lg:pr-72"
        >
          <h1 className="text-title-l">{t('shortlistStrip', { n })}</h1>
        </BentoCard>
        <ActionBar
          primary={
            <Button
              block
              onClick={() => setExporting(true)}
              className="lg:bg-white lg:text-ink lg:hover:bg-lilac lg:active:bg-lilac"
              data-testid="shortlist-export"
            >
              {t('export')}
            </Button>
          }
          className={cn(
            // On a phone it reaches down behind the tab bar
            'max-md:-mb-(--tabbar-h) max-md:pb-[calc(1rem+var(--tabbar-h))] max-[359px]:px-page-sm',
            'md:mr-page md:w-48 md:min-h-0 md:py-0 md:pb-2',
            'lg:relative lg:z-(--z-sticky) lg:col-span-4 lg:col-start-9 lg:row-start-1 lg:mr-8 lg:w-48 lg:justify-self-end lg:bg-transparent lg:p-0 lg:[--focus:var(--color-white)]',
          )}
        />
        <section
          aria-label={tNav('shortlist')}
          className="px-page pb-10 max-md:-order-1 max-[359px]:px-page-sm md:col-span-full lg:mt-6 lg:p-0"
        >
          <p className="pb-3 text-label font-normal text-muted lg:hidden" data-testid="shortlist-count">
            {t('count', { n })}
          </p>
          <ul className="grid content-start gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {items.map((student) => (
              <StudentCard
                key={student.id}
                as="li"
                titleAs="h2"
                student={student}
                actions={
                  <>
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() => note.show(student)}
                      aria-label={t('noteFor', { name: student.name })}
                      data-testid="shortlist-note"
                    >
                      {t('note')}
                    </Button>
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() => void takeOff(student)}
                      aria-label={t('removeNamed', { name: student.name })}
                      data-testid="shortlist-remove"
                    >
                      {t('remove')}
                    </Button>
                  </>
                }
              />
            ))}
          </ul>
        </section>
      </div>
      {about && (
        <NoteSheet
          key={about.id}
          sheet={note.sheet}
          viewerId={viewerId}
          student={about}
          onSaved={(saved) => change(about.id, saved)}
          onGone={() => remove(about.id)}
        />
      )}
      <ShortlistExport n={n} open={exporting} onClose={() => setExporting(false)} />
    </div>
  )
}

/** «Экспорт» with the list as its scope: a spreadsheet or CSV (P5-S13) [F5.4] */
function ShortlistExport({ n, open, onClose }: { n: number; open: boolean; onClose: () => void }) {
  const t = useTranslations('export')
  return (
    <ExportSheet
      open={open}
      onClose={onClose}
      footnote
      scope={n > EXPORT_MAX ? t('shortlistLimit', { n: EXPORT_MAX }) : t('scope.shortlist', { n })}
      formats={[
        { value: 'xlsx', url: '/api/export/shortlist?format=xlsx' },
        { value: 'csv', url: '/api/export/shortlist?format=csv' },
      ]}
    />
  )
}
