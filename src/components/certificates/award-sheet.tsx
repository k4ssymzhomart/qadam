'use client'
import { useTranslations } from 'next-intl'
import { useId, useRef, useState, type FormEvent, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { Art } from '@/components/ui/art'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { FormSheet } from '@/components/ui/form-sheet'
import { Glyph } from '@/components/ui/glyph'
import { ListRow } from '@/components/ui/list-row'
import { SearchField } from '@/components/ui/search-field'
import { Sheet } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { TextField, type TextFieldProps } from '@/components/ui/text-field'
import { useToast } from '@/components/ui/toast'
import { isArtName } from '@/config/art'
import { issueAward, searchSchoolStudents } from '@/features/certificates/actions'
import { AWARD_TITLE, STUDENT_QUERY } from '@/features/certificates/staff-schemas'
import type { StaffCertificate, StudentOption } from '@/features/certificates/staff-types'
import { fits, tidyLine } from '@/features/works/text'
import { useAct } from '@/lib/use-act'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { StaffCertificateRow } from './certificate-menu'

// «Выдать» -------------------------------------------------------------------------------------------------

/** The title of the award, checked here first, and the call; `give` answers whether it has been sent. */
function useAward(onIssued: () => void) {
  const t = useTranslations('certificates.staff')
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [wrong, setWrong] = useState(false)
  const [pending, act] = useAct()

  const give = (userId: string | undefined) => {
    const fine = fits(tidyLine(title), AWARD_TITLE.min, AWARD_TITLE.max)
    setWrong(!fine)
    if (!fine || !userId) return
    return act(() => issueAward({ userId, title }), {
      onOk: ({ code }) => {
        onIssued()
        toast.show({ message: t('awardDone', { code }), tone: 'success' })
      },
      onError: ({ field }) => {
        if (field !== 'title') return false
        setWrong(true)
        return true
      },
    })
  }
  const field = {
    label: t('awardTitle'),
    hint: t('awardHelp'),
    error: wrong ? t('titleHint') : undefined,
    counter: AWARD_TITLE.max,
    value: title,
    onChange: (e) => {
      setTitle(e.target.value)
      setWrong(false)
    },
    'data-testid': 'award-title',
  } satisfies TextFieldProps & { 'data-testid': string }
  return { field, give, pending }
}

// The inbox ------------------------------------------------------------------------------------------------

/** The row «Выдать награду» (P7-S5) with its sheet. `awards`: the last ones of this person, newest first */
export function AwardRow({ awards }: { awards: StaffCertificate[] }) {
  const t = useTranslations('certificates.staff')
  const { value, show, sheet } = useSheet<true>()
  return (
    <>
      {/* Its own box: still the last row there, without a line under it, while the sheet stands beside */}
      <div>
        <ListRow
          onClick={() => show(true)}
          leading={<Art name="rosette" size={40} />}
          label={t('award')}
          data-testid="award-open"
        />
      </div>
      {value && <AwardSheet {...sheet} awards={awards} />}
    </>
  )
}

/** Who, and what for; below, what this person has given already and may take back. */
function AwardSheet({ awards, ...sheet }: SheetState & { awards: StaffCertificate[] }) {
  const t = useTranslations('certificates.staff')
  const id = useId()
  const body = useRef<HTMLDivElement>(null)
  const titleField = useRef<HTMLInputElement>(null)
  const searchField = useRef<HTMLInputElement>(null)
  const [student, setStudent] = useState<StudentOption | null>(null)
  const [missing, setMissing] = useState(false)
  const search = useStudentSearch()
  const { arm, disarm } = useFocusInvalid(body)
  const { field, give, pending } = useAward(() => {
    // The title stays: often several people get an award for the same thing
    setStudent(null)
    search.reset()
  })

  const choose = (one: StudentOption) => {
    flushSync(() => {
      setStudent(one)
      setMissing(false)
    })
    titleField.current?.focus()
  }
  /** What was found is there again: two people may have one name. */
  const chooseAgain = () => {
    flushSync(() => setStudent(null))
    searchField.current?.focus()
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (pending || !sheet.open) return // `open`: a second tap while the sheet slides out
    arm()
    setMissing(!student)
    void give(student?.id)
  }

  return (
    <Sheet
      {...sheet}
      size="tall"
      dismissible={!pending}
      title={t('award')}
      footer={
        <Button type="submit" form={id} block loading={pending} data-testid="award-submit">
          {t('awardSubmit')}
        </Button>
      }
      data-testid="award-sheet"
    >
      <div ref={body} onInput={disarm} className="flex flex-col gap-5">
        {student ? (
          // The button is beside the name, or under the whole row where the words are large
          <div
            className="flex flex-wrap items-center gap-x-3.5 gap-y-1"
            data-testid="award-chosen"
            data-id={student.id}
          >
            <div className="min-w-0 flex-[1_1_10rem]">
              <ListRow
                leading={<StudentAvatar student={student} />}
                label={student.name}
                sublabel={student.gradeLabel}
              />
            </div>
            <Button variant="soft" size="sm" disabled={pending} onClick={chooseAgain}>
              {t('changeStudent')}
            </Button>
          </div>
        ) : (
          // A form of its own, so not inside the other one
          <StudentSearch {...search} ref={searchField} missing={missing} onChoose={choose} />
        )}
        <form id={id} noValidate onSubmit={submit}>
          <TextField {...field} ref={titleField} />
        </form>
        <section className="border-t border-line pt-5" data-testid="award-mine">
          <h3 className="text-body-strong">{t('myAwards')}</h3>
          {awards.length === 0 ? (
            <p className="py-2 text-label text-muted">{t('noAwards')}</p>
          ) : (
            <ul>
              {awards.map((award) => (
                <StaffCertificateRow key={award.code} certificate={award} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </Sheet>
  )
}

const StudentAvatar = ({ student: { name, avatarPreset } }: { student: StudentOption }) => (
  <Avatar name={name} preset={isArtName(avatarPreset) ? avatarPreset : undefined} size={40} decorative />
)

/** `people` is null when no answer has come */
type Found = { q: string; people: StudentOption[] | null }

function useStudentSearch() {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Found | null>(null)
  const asked = useRef('')
  const [, act] = useAct()

  const ask = async (text: string) => {
    const q = tidyLine(text)
    asked.current = q
    setFound(null)
    if (q.length < STUDENT_QUERY.min) return
    let people: Found['people'] = null
    await act(() => searchSchoolStudents({ q }), {
      onOk: (answer) => {
        people = answer
      },
      onError: () => asked.current !== q,
    })
    if (asked.current === q) setFound({ q, people }) // else somebody has typed on, and another answer is on its way
  }
  const reset = () => {
    asked.current = ''
    setQuery('')
    setFound(null)
  }
  return { query, setQuery, found, ask, reset }
}

type StudentSearchProps = Omit<ReturnType<typeof useStudentSearch>, 'reset'> & {
  missing: boolean
  onChoose: (student: StudentOption) => void
  ref: Ref<HTMLInputElement>
}

/** Confirmed students of the school by name; the grade and the picture tell two with one name apart. */
function StudentSearch({ query, setQuery, found, ask, missing, onChoose, ref }: StudentSearchProps) {
  const t = useTranslations('certificates.staff')
  const tBoard = useTranslations('attendance.board')
  const tSchool = useTranslations('teacher.school')
  const tUi = useTranslations('ui')
  const noteId = useId()
  const q = tidyLine(query)
  const answer = found?.q === q ? found : null
  const people = answer?.people
  const short = q.length < STUDENT_QUERY.min

  let result = null
  if (!short) {
    if (!answer)
      result = (
        <div className="flex min-h-14 items-center">
          <Spinner />
        </div>
      )
    else if (!people)
      result = (
        <Button variant="soft" size="sm" className="self-start" onClick={() => void ask(query)}>
          {tUi('retry')}
        </Button>
      )
    else if (people.length === 0) result = <p className="py-2 text-body text-muted">{tSchool('nobodyFound')}</p>
    else
      result = (
        <ul>
          {people.map((one) => (
            <ListRow
              key={one.id}
              as="li"
              onClick={() => onChoose(one)}
              leading={<StudentAvatar student={one} />}
              label={one.name}
              sublabel={one.gradeLabel}
              trailing="none"
              data-testid="award-option"
              data-id={one.id}
            />
          ))}
        </ul>
      )
  }
  return (
    <div className="flex flex-col gap-2">
      <SearchField
        ref={ref}
        value={query}
        onChange={setQuery}
        onDebouncedChange={(text) => void ask(text)}
        resultCount={people?.length}
        maxLength={STUDENT_QUERY.max}
        placeholder={t('studentSearch')}
        aria-label={t('studentSearch')}
        aria-invalid={missing || undefined}
        aria-describedby={noteId}
        data-testid="award-student"
      />
      {missing ? (
        <p id={noteId} className="flex items-start gap-1.5 text-small text-danger-ink">
          <Glyph name="alert" size={16} className="mt-px shrink-0 text-danger" />
          {tBoard('chooseMissing')}
        </p>
      ) : (
        // Also where nobody is found: a student whom the school has not confirmed is not in the list
        (short || people?.length === 0) && (
          <p id={noteId} className="text-small text-muted">
            {t('searchHint')}
          </p>
        )
      )}
      {result}
    </div>
  )
}

// One student ----------------------------------------------------------------------------------------------

type AwardStudentProps = {
  student: Pick<StudentOption, 'id' | 'name'>
  /** The list this button belongs to is read again. */
  onIssued: () => void
}

/** «Выдать награду» in the sheet of a student: only the title is asked. */
export function AwardStudent({ student, onIssued }: AwardStudentProps) {
  const t = useTranslations('certificates.staff')
  const { value, show, sheet } = useSheet<true>()
  return (
    <>
      <Button variant="soft" className="self-start" onClick={() => show(true)} data-testid="award-open">
        {t('award')}
      </Button>
      {value && <AwardStudentSheet {...sheet} student={student} onIssued={onIssued} />}
    </>
  )
}

function AwardStudentSheet({ student, onIssued, ...sheet }: SheetState & AwardStudentProps) {
  const t = useTranslations('certificates.staff')
  const { field, give, pending } = useAward(() => {
    sheet.onClose()
    onIssued()
  })
  return (
    <FormSheet
      {...sheet}
      art="rosette"
      title={t('award')}
      description={student.name}
      submitLabel={t('awardSubmit')}
      submitTestId="award-submit"
      pending={pending}
      onSubmit={() => give(student.id)}
      data-testid="award-sheet"
    >
      <TextField {...field} />
    </FormSheet>
  )
}
