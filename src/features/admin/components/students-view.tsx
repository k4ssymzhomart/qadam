import { useTranslations } from 'next-intl'
import { SettingsSection } from '@/components/ui/settings-section'
import { decideStudent } from '@/features/reviews/decide-student'
import type { StudentQueue } from '../queries'
import type { StudentPage } from '../types'
import { ActionButton } from './action-button'
import { ConsentButton } from './consent'
import { JoinCodeCard } from './join-code-card'
import { PersonRow } from './person-row'
import { StudentDirectory } from './student-directory'
import { useStudentMeta } from './student-meta'

type StudentsViewProps = { waiting: StudentQueue; consent: StudentQueue; all: StudentPage }

/** «Ученики» (docs/02 §7.34): two queues, then everybody; the school code beside them from 1200 px. */
export function StudentsView({ waiting, consent, all }: StudentsViewProps) {
  const t = useTranslations('teacher.school')
  const tUi = useTranslations('ui')
  const meta = useStudentMeta()
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_22.5rem] lg:items-start lg:gap-6">
      <div className="flex min-w-0 flex-col lg:gap-6">
        <SettingsSection card title={`${t('group.pending')} · ${waiting.count}`} data-testid="school-waiting">
          {waiting.rows.length === 0 ? (
            <p className="text-label text-muted">{t('queueEmpty')}</p>
          ) : (
            <ul>
              {waiting.rows.map((s) => (
                <PersonRow
                  key={s.id}
                  id={s.id}
                  name={s.name}
                  preset={s.preset}
                  meta={meta(s)}
                  data-testid="school-student-row"
                  actions={
                    <>
                      <ActionButton
                        variant="soft"
                        label={t('confirm')}
                        action={decideStudent.bind(null, { userId: s.id, verified: true })}
                        done={t('studentConfirmed')}
                        data-testid="school-student-confirm"
                      />
                      <ActionButton
                        label={t('notOurs')}
                        action={decideStudent.bind(null, { userId: s.id, verified: false })}
                        done={tUi('done')}
                        confirm={{ art: 'search-speech', title: t('notOursTitle'), body: t('notOursBody') }}
                        data-testid="school-student-not-ours"
                      />
                    </>
                  }
                />
              ))}
            </ul>
          )}
        </SettingsSection>
        {consent.count > 0 && (
          <SettingsSection card title={`${t('askingConsent')} · ${consent.count}`} data-testid="school-consent-queue">
            <ul>
              {consent.rows.map((s) => (
                <PersonRow
                  key={s.id}
                  id={s.id}
                  name={s.name}
                  preset={s.preset}
                  meta={meta(s)}
                  data-testid="school-consent-row"
                  actions={<ConsentButton student={{ id: s.id, name: s.name }} />}
                />
              ))}
            </ul>
          </SettingsSection>
        )}
        <SettingsSection card title={t('allStudents')} data-testid="school-directory">
          <StudentDirectory initial={all} />
        </SettingsSection>
      </div>
      <JoinCodeCard className="mt-8 lg:sticky lg:top-6 lg:mt-0" />
    </div>
  )
}
