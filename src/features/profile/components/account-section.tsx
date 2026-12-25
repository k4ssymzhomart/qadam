'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Art } from '@/components/ui/art'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { FormSheet } from '@/components/ui/form-sheet'
import { ListRow } from '@/components/ui/list-row'
import { SettingsSection } from '@/components/ui/settings-section'
import { TextField } from '@/components/ui/text-field'
import type { ArtName } from '@/config/art'
import { subjects as allSubjects, type Subject } from '@/config/subjects'
import { updatePassword } from '@/features/auth/actions'
import { shortName } from '@/features/onboarding/format'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { updateLegalName, updateTeacherCard } from '../actions'

type AccountSectionProps = {
  kind: 'student' | 'teacher' | 'other'
  /** Before onboarding there is no profile to edit yet: only the address and the password */
  onboarded: boolean
  displayName: string
  name: { firstName: string; lastName: string; patronymic: string }
  staffTitle: string
  subjects: string[]
  /** A student whose full name admissions committees see */
  committeeVisible: boolean
  /** `a•••@gmail.com`; null for an account without an address */
  email: string | null
  /** «BINOM School, 9 класс» */
  place: string | null
  /** `?section=password`, where the reset letter leads */
  passwordOpen: boolean
}

const icon = (art: ArtName) => <Art name={art} size={28} />

export function AccountSection(props: AccountSectionProps) {
  const t = useTranslations('settings')
  const { value, show, sheet } = useSheet<'name' | 'card' | 'password'>(props.passwordOpen ? 'password' : null)
  return (
    <SettingsSection card title={t('account')} id="account">
      {props.onboarded && (
        <ListRow
          leading={icon('nametag')}
          label={t('name')}
          value={shortName(props.name.firstName, props.name.lastName) || props.displayName}
          onClick={() => show('name')}
          data-testid="settings-name"
        />
      )}
      {props.email && (
        <ListRow leading={icon('envelope')} label={t('email')} value={props.email} data-testid="settings-email" />
      )}
      {props.place && (
        <ListRow
          leading={icon('gradcap')}
          label={t('schoolGrade')}
          sublabel={props.kind === 'student' ? t('gradeReadOnly') : undefined}
          value={props.place}
          data-testid="settings-grade"
        />
      )}
      {props.kind === 'teacher' && (
        <ListRow
          leading={icon('clipboard')}
          label={t('teacherCard')}
          sublabel={props.displayName}
          onClick={() => show('card')}
          data-testid="settings-teacher-card"
        />
      )}
      <ListRow
        leading={icon('lock')}
        label={t('password')}
        value={t('changePassword')}
        onClick={() => show('password')}
        data-testid="settings-password"
      />
      {/* Mounted per opening, so each one starts from the saved values */}
      {value === 'name' && <NameSheet {...props} sheet={sheet} />}
      {value === 'card' && <TeacherCardSheet {...props} sheet={sheet} />}
      {value === 'password' && <PasswordSheet sheet={sheet} />}
    </SettingsSection>
  )
}

function NameSheet({ name, kind, committeeVisible, sheet }: AccountSectionProps & { sheet: SheetState }) {
  const t = useTranslations('settings')
  const tOnb = useTranslations('onboarding')
  const tErrors = useTranslations('errors')
  const tUi = useTranslations('ui')
  const [draft, setDraft] = useState(name)
  const [error, setError] = useState<{ field?: string; text: string }>()
  const [pending, act] = useAct()
  const field = (key: keyof typeof name, label: string, autoComplete: string) => (
    <TextField
      label={label}
      name={autoComplete}
      autoComplete={autoComplete}
      maxLength={60}
      value={draft[key]}
      error={error?.field === key ? error.text : undefined}
      onChange={(e) => {
        setDraft({ ...draft, [key]: e.target.value })
        setError(undefined)
      }}
      data-testid={`settings-${autoComplete}`}
    />
  )
  // Who reads the surname: a committee member or an admin signs with it, and a student may have opened it to committees
  const hint = kind === 'other' ? 'nameHintOthers' : committeeVisible ? 'nameHintCommittees' : 'nameHint'
  return (
    <FormSheet
      {...sheet}
      art="nametag"
      title={t('name')}
      submitLabel={t('save')}
      submitTestId="settings-name-save"
      pending={pending}
      onSubmit={() =>
        act(() => updateLegalName(draft), {
          done: tUi('saved'),
          onOk: sheet.onClose,
          onError: ({ field }, text) => {
            if (!field) return false
            const empty = (field === 'firstName' || field === 'lastName') && !draft[field].trim()
            setError({ field, text: empty ? tErrors('name_required') : text })
            return true
          },
        })
      }
    >
      {field('firstName', tOnb('firstName'), 'given-name')}
      {field('lastName', tOnb('lastName'), 'family-name')}
      {field('patronymic', tOnb('teacher.patronymic'), 'additional-name')}
      <p className="text-small text-muted">{t(hint)}</p>
    </FormSheet>
  )
}

function TeacherCardSheet({ displayName, staffTitle, subjects, sheet }: AccountSectionProps & { sheet: SheetState }) {
  const t = useTranslations('settings')
  const tOnb = useTranslations('onboarding.teacher')
  const tCommon = useTranslations('common')
  const tUi = useTranslations('ui')
  const [address, setAddress] = useState(displayName)
  const [title, setTitle] = useState(staffTitle)
  const [chosen, setChosen] = useState<Subject[]>(allSubjects.filter((s) => subjects.includes(s)))
  const [error, setError] = useState<string>()
  const [pending, act] = useAct()
  return (
    <FormSheet
      {...sheet}
      size="tall"
      title={t('teacherCard')}
      submitLabel={t('save')}
      submitTestId="settings-card-save"
      pending={pending}
      onSubmit={() =>
        act(() => updateTeacherCard({ displayName: address, staffTitle: title, subjects: chosen }), {
          done: tUi('saved'),
          onOk: sheet.onClose,
          onError: (e, text) => {
            if (e.field !== 'displayName') return false
            setError(address.trim() ? text : tOnb('addressRequired'))
            return true
          },
        })
      }
    >
      <TextField
        label={tOnb('address')}
        maxLength={60}
        value={address}
        error={error}
        onChange={(e) => {
          setAddress(e.target.value)
          setError(undefined)
        }}
        data-testid="settings-address"
      />
      <TextField
        label={t('staffTitle')}
        optional
        maxLength={80}
        autoComplete="organization-title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        data-testid="settings-staff-title"
      />
      <div className="flex flex-col gap-2">
        <p aria-hidden="true" className="text-small text-muted">
          {tOnb('subjects')}
        </p>
        <ChipGroup selection="multi" legend={tOnb('subjects')}>
          {allSubjects.map((s) => {
            const on = chosen.includes(s)
            return (
              <Chip
                key={s}
                label={tCommon(`subjects.${s}`)}
                selected={on}
                onClick={() => setChosen(on ? chosen.filter((x) => x !== s) : [...chosen, s])}
              />
            )
          })}
        </ChipGroup>
      </div>
    </FormSheet>
  )
}

function PasswordSheet({ sheet }: { sheet: SheetState }) {
  const t = useTranslations('settings')
  const tAuth = useTranslations('auth')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string>()
  const [pending, act] = useAct()
  return (
    <FormSheet
      {...sheet}
      art="lock"
      title={t('changePassword')}
      submitLabel={tAuth('savePassword')}
      submitTestId="settings-password-save"
      pending={pending}
      onSubmit={() =>
        act(() => updatePassword({ password }), {
          done: tAuth('passwordUpdated'),
          onOk: sheet.onClose,
          onError: (_, text) => {
            setError(text)
            return true
          },
        })
      }
    >
      <TextField
        label={tAuth('newPassword')}
        type="password"
        name="new-password"
        autoComplete="new-password"
        hint={tAuth('passwordHint')}
        error={error}
        value={password}
        onChange={(e) => {
          setPassword(e.target.value)
          setError(undefined)
        }}
        data-testid="settings-new-password"
      />
    </FormSheet>
  )
}
