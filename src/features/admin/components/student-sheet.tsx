'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useEffectEvent, useState } from 'react'
import { AwardStudent } from '@/components/certificates/award-sheet'
import { StaffCertificateRow } from '@/components/certificates/certificate-menu'
import { FormSheet } from '@/components/ui/form-sheet'
import { ListRow } from '@/components/ui/list-row'
import { NumberTile } from '@/components/ui/number-tile'
import { Sheet } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { openStudent, recordGuardianConsent, setStudentGrade, verifyStudent } from '../actions'
import type { StudentDetails, StudentRow } from '../types'
import { ActionButton } from './action-button'
import { ConsentButton } from './consent'
import { GrantItem } from './grants'
import { useStudentMeta } from './student-meta'

type StudentSheetProps = { student: StudentRow; sheet: SheetState }

/** Everything the school decides about one student: membership, consent, grade, live statuses (docs/02 §7.34). */
export function StudentSheet({ student, sheet }: StudentSheetProps) {
  const t = useTranslations('teacher.school')
  const tPrivacy = useTranslations('privacy')
  const tCertificates = useTranslations('certificates')
  const tUi = useTranslations('ui')
  const meta = useStudentMeta()
  const [details, setDetails] = useState<StudentDetails>()
  const [, act] = useAct()
  /** Again after every decision here; `student` itself comes from the list, which follows the server on its own. */
  const load = () => void act(() => openStudent({ userId: student.id }), { onOk: setDetails })
  const loadOnce = useEffectEvent(load)
  useEffect(() => loadOnce(), [])
  const { consent } = student
  // The form asks for no parent when the student is an adult, but the database keeps the one of an earlier consent
  const parent = consent?.method === 'adult_self' ? undefined : details
  const method = { school_form: t('consentPaper'), adult_self: t('consentAdult'), parent_online: t('consentRecorded') }

  return (
    <Sheet {...sheet} size="tall" title={student.name} description={meta(student)} data-testid="student-sheet">
      <section className="flex flex-col gap-2 border-b border-line pb-5">
        <h3 className="text-body-strong">{t('membership')}</h3>
        <p className="text-label text-muted" data-testid="student-membership">
          {student.via
            ? t(`verifiedVia.${student.via}`)
            : student.declined
              ? t('declinedTag', { date: student.declined })
              : t('waitingTag')}
        </p>
        {/* Two keys: with one, React would keep the button and drop its open question, and the focus with it */}
        {student.via ? (
          <ActionButton
            key="revoke"
            variant="soft"
            className="self-start"
            label={t('revokeMembership')}
            action={verifyStudent.bind(null, { userId: student.id, verified: false })}
            done={tUi('done')}
            confirm={{ art: 'gradcap', title: t('revokeMembershipTitle'), body: t('revokeMembershipBody') }}
            onDone={load}
            data-testid="student-revoke"
          />
        ) : (
          <ActionButton
            key="confirm"
            variant="soft"
            className="self-start"
            label={t('confirm')}
            action={verifyStudent.bind(null, { userId: student.id, verified: true })}
            done={t('studentConfirmed')}
            onDone={load}
            data-testid="student-confirm"
          />
        )}
      </section>

      <section className="flex flex-col gap-2 border-b border-line py-5" data-testid="student-consent">
        <h3 className="text-body-strong">{tPrivacy('guardianConsent')}</h3>
        {consent ? (
          <>
            <p className="text-label text-muted">{`${method[consent.method]} · ${consent.date}`}</p>
            {details?.recordedBy && (
              <p className="text-label wrap-anywhere text-muted">{`${t('recordedBy')}: ${details.recordedBy}`}</p>
            )}
            {parent?.guardianName && (
              <p className="text-label wrap-anywhere text-muted">{`${t('parentName')}: ${parent.guardianName}`}</p>
            )}
            {parent?.guardianContact && (
              <p className="text-label wrap-anywhere text-muted">{`${t('parentContact')}: ${parent.guardianContact}`}</p>
            )}
            <ActionButton
              className="-ml-4 self-start"
              label={t('consentWithdraw')}
              action={recordGuardianConsent.bind(null, { userId: student.id, granted: false })}
              done={tUi('done')}
              confirm={{ art: 'scales', title: t('consentWithdrawTitle'), body: t('consentWithdrawBody') }}
              onDone={load}
              data-testid="student-consent-withdraw"
            />
          </>
        ) : (
          <>
            <p className="text-label text-muted">{tPrivacy('consentMissing')}</p>
            <ConsentButton student={student} onDone={load} />
          </>
        )}
      </section>

      <GradeRow student={student} onDone={load} />

      <section className="pt-5" data-testid="student-grants">
        <h3 className="text-body-strong">{t('grantTitle')}</h3>
        {!details ? (
          <div className="flex min-h-14 items-center">
            <Spinner />
          </div>
        ) : details.grants.length === 0 ? (
          <p className="py-2 text-label text-muted">{t('noGrant')}</p>
        ) : (
          <ul>
            {details.grants.map((g) => (
              <GrantItem key={g.id} grant={g} hideStudent onDone={load} />
            ))}
          </ul>
        )}
      </section>

      {details && (
        <section className="mt-5 flex flex-col gap-2 border-t border-line pt-5" data-testid="school-student-certs">
          <h3 className="text-body-strong">{tCertificates('title')}</h3>
          {details.certificates.length === 0 ? (
            <p className="text-label text-muted">{tCertificates('staff.empty')}</p>
          ) : (
            <ul>
              {details.certificates.map((one) => (
                <StaffCertificateRow key={one.code} certificate={one} ofOne onChanged={load} />
              ))}
            </ul>
          )}
          {/* An award is for a student of the school: `issueAward` refuses anybody else */}
          {student.via && <AwardStudent student={student} onIssued={load} />}
        </section>
      )}
    </Sheet>
  )
}

const GRADES = [5, 6, 7, 8, 9, 10, 11]

function GradeRow({ student, onDone }: { student: StudentRow; onDone: () => void }) {
  const t = useTranslations('teacher.school')
  const tCommon = useTranslations('common')
  const { value, show, sheet } = useSheet<number>()
  return (
    <>
      <ListRow
        label={t('changeGrade')}
        value={student.grade ? tCommon('gradeLabel', { grade: student.grade }) : undefined}
        onClick={() => show(student.grade ?? 0)}
        data-testid="student-grade"
      />
      {value !== null && <GradeSheet student={student} start={value} sheet={sheet} onDone={onDone} />}
    </>
  )
}

type GradeSheetProps = { student: StudentRow; start: number; sheet: SheetState; onDone: () => void }

function GradeSheet({ student, start, sheet, onDone }: GradeSheetProps) {
  const t = useTranslations('teacher.school')
  const tCommon = useTranslations('common')
  const tSettings = useTranslations('settings')
  const [grade, setGrade] = useState(start)
  const [pending, act] = useAct()
  return (
    <FormSheet
      {...sheet}
      art="gradcap"
      title={t('changeGrade')}
      description={student.name}
      submitLabel={tSettings('save')}
      submitTestId="grade-save"
      pending={pending}
      onSubmit={() =>
        act(() => setStudentGrade({ userId: student.id, grade }), {
          done: t('gradeChanged'),
          onOk: () => {
            sheet.onClose()
            onDone()
          },
        })
      }
    >
      <fieldset role="radiogroup">
        <legend className="sr-only">{t('changeGrade')}</legend>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(2rem,1fr))] gap-1 max-[359px]:grid-cols-4">
          {GRADES.map((g) => (
            <NumberTile
              key={g}
              size="sm"
              name="grade"
              value={g}
              selected={grade === g}
              ariaLabel={tCommon('gradeLabel', { grade: g })}
              onChange={() => setGrade(g)}
              data-testid={`grade-${g}`}
            />
          ))}
        </div>
      </fieldset>
    </FormSheet>
  )
}
