'use client'
import { useTranslations } from 'next-intl'
import { createContext, useContext, type ReactNode } from 'react'
import { Art } from '@/components/ui/art'
import { SettingsSection } from '@/components/ui/settings-section'
import { Sheet } from '@/components/ui/sheet'
import { restoreFocus, whatWasPressed, type Pressed } from '@/lib/restore-focus'
import { useSheet } from '@/lib/use-sheet'
import type { InboxRow, InboxSection } from '../types'
import { StudentActions } from './student-actions'

const OpenSheet = createContext<() => void>(() => {})

function StudentRow({ id, title, meta }: InboxRow) {
  return (
    <li data-id={id} data-testid="inbox-row" className="group/row @container">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-b border-line py-3 group-last/row:border-b-0">
        <Art name="gradcap" size={40} />
        <div className="flex min-w-0 flex-[1_1_8rem] flex-col wrap-anywhere">
          <p className="text-body">{title}</p>
          <p className="text-small text-muted">{meta}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 @max-[36rem]:w-full @max-[36rem]:pl-13.5 @max-[16rem]:pl-0">
          <StudentActions id={id} name={title} />
        </div>
      </div>
    </li>
  )
}

/** «Ученики ждут подтверждения»: each row can be answered here. «Все» is a page of the school hub, or a sheet. */
export function InboxStudents({ section, className }: { section: InboxSection; className?: string }) {
  const t = useTranslations('teacher.inbox')
  const openSheet = useContext(OpenSheet)
  const { count, longest, rows, allHref } = section
  return (
    <SettingsSection
      card
      title={`${t('students')} · ${count}`}
      action={allHref ? { href: allHref } : count > rows.length ? { onClick: openSheet } : undefined}
      className={className}
      data-testid="inbox-section-students"
    >
      {longest && <p className="-mt-2 mb-1 text-small text-muted">{longest}</p>}
      <ul>
        {rows.map((row) => (
          <StudentRow key={row.id} {...row} />
        ))}
      </ul>
    </SettingsSection>
  )
}

type StudentsSheetProps = {
  students: InboxRow[]
  /** The database may know of more than the sheet lists: the next ones move up */
  count: number
  children: ReactNode
}

/**
 * All waiting students in one list, for teachers without the school hub (docs/02 §7.17). It stands around the inbox and not
 * in its section: that goes away with the last student, and the sheet has to stay under the hand of the person.
 */
export function StudentsSheet({ students, count, children }: StudentsSheetProps) {
  const t = useTranslations('teacher')
  const { value: opened, show, sheet } = useSheet<{ by: Pressed | null }>()
  const title = t('inbox.students')
  return (
    <OpenSheet value={() => show({ by: whatWasPressed() })}>
      {children}
      {opened && (
        <Sheet
          {...sheet}
          onAfterClose={() => {
            sheet.onAfterClose()
            // «Все», or the whole section, may have gone while the sheet was open
            requestAnimationFrame(() => restoreFocus(opened.by))
          }}
          size="tall"
          title={count > 0 ? `${title} · ${count}` : title}
          data-testid="inbox-students-sheet"
        >
          <section>
            {/* Where the keyboard goes on when a row has gone (`restoreFocus`) */}
            <h3 className="sr-only">{title}</h3>
            {students.length === 0 ? (
              <p className="text-label text-muted">{t('school.queueEmpty')}</p>
            ) : (
              <ul>
                {students.map((row) => (
                  <StudentRow key={row.id} {...row} />
                ))}
              </ul>
            )}
          </section>
        </Sheet>
      )}
    </OpenSheet>
  )
}
