'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { FormSheet } from '@/components/ui/form-sheet'
import { TextArea } from '@/components/ui/text-area'
import { whileSignedIn } from '@/features/works/while-signed-in'
import { useAct } from '@/lib/use-act'
import type { SheetState } from '@/lib/use-sheet'
import { saveShortlistNote } from '../actions'
import { NOTE_MAX, type StudentCardItem } from '../types'

type NoteSheetProps = {
  sheet: SheetState
  viewerId: string
  student: StudentCardItem
  /** The server has it */
  onSaved: (note: string | null) => void
  /** The student has left the list in the meantime, and the note with them */
  onGone: () => void
}

/** «Заметка» about one student of the shortlist (P5-S11) [FLOW4]: only its writer sees it. */
export function NoteSheet({ sheet, viewerId, student, onSaved, onGone }: NoteSheetProps) {
  const t = useTranslations('committee')
  const tSettings = useTranslations('settings')
  const tUi = useTranslations('ui')
  const [text, setText] = useState(student.note ?? '')
  const [error, setError] = useState<string>()
  const [pending, act] = useAct()

  const save = () => {
    setError(undefined)
    void act(() => whileSignedIn(viewerId, () => saveShortlistNote({ studentId: student.id, note: text })), {
      done: tUi('saved'),
      onOk: ({ note }) => {
        onSaved(note)
        sheet.onClose()
      },
      onError: ({ key, field }, words) => {
        if (key === 'errors.student_not_found') {
          onGone()
          sheet.onClose()
          return false
        }
        const signedOut = key === 'projects.builder.signedOut' // those words speak to a student
        if (!signedOut && field !== 'note') return false
        setError(signedOut ? t('signedOut') : words)
        return true
      },
    })
  }

  return (
    <FormSheet
      {...sheet}
      title={student.name}
      description={student.line}
      submitLabel={tSettings('save')}
      submitTestId="shortlist-note-save"
      pending={pending}
      onSubmit={save}
      data-testid="shortlist-note-sheet"
    >
      <TextArea
        label={t('note')}
        hint={t('noteHelper')}
        counter={NOTE_MAX}
        name="note"
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          setError(undefined)
        }}
        error={error}
        data-testid="shortlist-note-input"
      />
    </FormSheet>
  )
}
