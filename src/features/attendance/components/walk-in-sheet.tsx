'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { FormSheet } from '@/components/ui/form-sheet'
import { SelectField } from '@/components/ui/select-field'
import type { PersonOption } from '@/features/volunteer/types'
import type { SheetState } from '@/lib/use-sheet'

type WalkInSheetProps = SheetState & {
  /** Verified students of the school who are not on the list */
  students: readonly PersonOption[]
  pending: boolean
  onAdd: (student: PersonOption) => unknown
}

/** «Добавить без записи» (P3-S14): somebody who came without signing up is on the list and marked at once. */
export function WalkInSheet({ students, pending, onAdd, ...sheet }: WalkInSheetProps) {
  const t = useTranslations('attendance')
  const tSchool = useTranslations('teacher.school')
  const [chosen, setChosen] = useState<string>()
  const [missing, setMissing] = useState(false)
  const student = students.find((s) => s.id === chosen)
  return (
    <FormSheet
      {...sheet}
      title={t('board.addWalkIn')}
      description={t('board.addBody')}
      submitLabel={t('add')}
      submitTestId="attendance-walkin-submit"
      pending={pending}
      onSubmit={() => (student ? onAdd(student) : setMissing(true))}
      data-testid="attendance-walkin-sheet"
    >
      <SelectField
        label={t('board.student')}
        placeholder={t('board.chooseStudent')}
        options={students.map((s) => ({ value: s.id, label: s.name, description: s.meta ?? undefined }))}
        value={student?.id}
        onChange={(id) => {
          setChosen(id)
          setMissing(false)
        }}
        error={missing ? t('board.chooseMissing') : undefined}
        hint={students.length === 0 ? tSchool('noTargets') : undefined}
        disabled={students.length === 0}
        data-testid="attendance-walkin-student"
      />
    </FormSheet>
  )
}
