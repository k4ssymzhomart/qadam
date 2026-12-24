'use client'
// The questions of onboarding (docs/02 §7.3), each a controlled field group without its own state machine.
import { useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'
import { LanguageSwitcher } from '@/components/shell/language-switcher'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ChoiceTile } from '@/components/ui/choice-tile'
import { Notice } from '@/components/ui/notice'
import { NumberTile } from '@/components/ui/number-tile'
import { OptionRow } from '@/components/ui/option-row'
import { Sheet } from '@/components/ui/sheet'
import { TextField } from '@/components/ui/text-field'
import { brand } from '@/config/brand'
import { categories, type Category } from '@/config/categories'
import type { School } from './types'

export const PROBLEM_ID = 'onb-problem'
/** Links a group to the step's error, which is shown above the button. */
const describe = (problem: boolean) => (problem ? PROBLEM_ID : undefined)

type NameProps = {
  first: string
  last: string
  onChange: (patch: { firstName?: string; lastName?: string }) => void
  invalid: boolean
  /** «Фамилия, Имя, Отчество» for staff, «Имя, Фамилия» for students. */
  staff?: boolean
  lastHint?: ReactNode
}
export function NameFields({ first, last, onChange, invalid, staff, lastHint }: NameProps) {
  const t = useTranslations('onboarding')
  const common = { size: 'xl', maxLength: 60, 'aria-describedby': describe(invalid) } as const
  const firstField = (
    <TextField
      key="first"
      {...common}
      label={t('firstName')}
      name="given-name"
      autoComplete="given-name"
      value={first}
      onChange={(e) => onChange({ firstName: e.target.value })}
      aria-invalid={(invalid && !first.trim()) || undefined}
      data-testid="onb-first-name"
    />
  )
  const lastField = (
    <TextField
      key="last"
      {...common}
      label={t('lastName')}
      name="family-name"
      autoComplete="family-name"
      value={last}
      hint={lastHint}
      onChange={(e) => onChange({ lastName: e.target.value })}
      aria-invalid={(invalid && !last.trim()) || undefined}
      data-testid="onb-last-name"
    />
  )
  return <div className="flex flex-col gap-4">{staff ? [lastField, firstField] : [firstField, lastField]}</div>
}

type ConsentProps = {
  checked: boolean
  onChange: (checked: boolean) => void
  invalid: boolean
  /** The documents, rendered on the server; they open in a sheet so nothing typed is lost. */
  terms: ReactNode
  privacy: ReactNode
}
export function ConsentField({ checked, onChange, invalid, terms, privacy }: ConsentProps) {
  const t = useTranslations('onboarding')
  const [doc, setDoc] = useState<'terms' | 'privacy'>('terms')
  const [open, setOpen] = useState(false)
  const link = (target: 'terms' | 'privacy') =>
    function DocumentLink(chunks: ReactNode) {
      return (
        <button
          type="button"
          className="font-semibold text-violet underline-offset-4 hover:underline focus-visible:underline"
          onClick={() => {
            setDoc(target)
            setOpen(true)
          }}
        >
          {chunks}
        </button>
      )
    }
  return (
    <>
      <Checkbox
        label={t.rich('consent', { terms: link('terms'), privacy: link('privacy') })}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-invalid={invalid || undefined}
        aria-describedby={describe(invalid)}
        data-testid="onb-consent"
      />
      <LanguageSwitcher variant="inline" />
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        size="tall"
        width={640}
        title={t(doc === 'terms' ? 'termsTitle' : 'privacyTitle')}
      >
        {doc === 'terms' ? terms : privacy}
      </Sheet>
    </>
  )
}

const SEARCH_FROM = 9

type SchoolProps = {
  schools: School[]
  value?: string
  onChange: (id: string) => void
  legend: string
  invalid: boolean
}
export function SchoolPicker({ schools, value, onChange, legend, invalid }: SchoolProps) {
  const t = useTranslations('onboarding')
  const [query, setQuery] = useState('')
  const [missing, setMissing] = useState(false)
  const words = query.trim().toLocaleLowerCase()
  const shown = words ? schools.filter((s) => `${s.name} ${s.city ?? ''}`.toLocaleLowerCase().includes(words)) : schools
  return (
    <div className="flex flex-col items-start gap-3">
      {schools.length >= SEARCH_FROM && (
        <TextField
          label={t('searchSchool')}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full"
          data-testid="onb-school-search"
        />
      )}
      <fieldset className="flex w-full flex-col gap-3" aria-describedby={describe(invalid)}>
        <legend className="sr-only">{legend}</legend>
        {shown.map((school) => (
          <OptionRow
            key={school.id}
            type="radio"
            name="school"
            inputValue={school.id}
            label={school.name}
            description={school.city ?? undefined}
            checked={value === school.id}
            onChange={() => onChange(school.id)}
            data-testid={`onb-school-${school.slug}`}
          />
        ))}
      </fieldset>
      {missing ? (
        <Notice tone="info" className="w-full" data-testid="onb-no-school">
          {t('noSchoolBody', { brand: brand.name })}
        </Notice>
      ) : (
        <Button variant="ghost" className="-ml-4" onClick={() => setMissing(true)}>
          {t('noSchool')}
        </Button>
      )}
    </div>
  )
}

const GRADES = [5, 6, 7, 8, 9, 10, 11]

type GradeProps = { value?: number; onChange: (grade: number) => void; invalid: boolean }
export function GradePicker({ value, onChange, invalid }: GradeProps) {
  const t = useTranslations('onboarding')
  const tCommon = useTranslations('common')
  return (
    <fieldset className="flex flex-col gap-3" role="radiogroup" aria-describedby={describe(invalid)}>
      <legend className="sr-only">{t('grade')}</legend>
      <div className="grid grid-cols-7 gap-1.5">
        {GRADES.map((grade) => (
          <NumberTile
            key={grade}
            size="sm"
            name="grade"
            value={grade}
            ariaLabel={tCommon('gradeLabel', { grade })}
            selected={value === grade}
            onChange={() => onChange(grade)}
            data-testid={`onb-grade-${grade}`}
          />
        ))}
      </div>
      <p className="text-small text-muted">{t('gradeHelper')}</p>
    </fieldset>
  )
}

export const MAX_INTERESTS = 5

type InterestsProps = { value: Category[]; onChange: (value: Category[]) => void }
export function InterestsPicker({ value, onChange }: InterestsProps) {
  const t = useTranslations('onboarding')
  const tCategories = useTranslations('categories')
  return (
    <fieldset>
      <legend className="sr-only">{t('interests')}</legend>
      <div className="grid grid-cols-2 gap-3">
        {categories.map(({ key, art }) => {
          const selected = value.includes(key)
          return (
            <ChoiceTile
              key={key}
              variant="row"
              multi
              art={art}
              label={tCategories(key)}
              selected={selected}
              disabled={!selected && value.length >= MAX_INTERESTS}
              onChange={() => onChange(selected ? value.filter((k) => k !== key) : [...value, key])}
              data-testid={`onb-interest-${key}`}
            />
          )
        })}
      </div>
    </fieldset>
  )
}

export type Signature = 'pseudonym' | 'name' | 'anonymous'

type SignatureProps = {
  value: Signature
  onChange: (value: Signature) => void
  pseudonym: string
  onPseudonym: (value: string) => void
  pseudonymError?: string
  name: string
  /** Grades 5–8 are told what the public showcase does with their choice. */
  junior: boolean
}
export function SignaturePicker(props: SignatureProps) {
  const t = useTranslations('onboarding')
  const tSignature = useTranslations('privacy.signature')
  const row = (value: Signature, label: string) => (
    <OptionRow
      type="radio"
      name="signature"
      inputValue={value}
      label={label}
      checked={props.value === value}
      onChange={() => props.onChange(value)}
      data-testid={`onb-signature-${value}`}
    />
  )
  return (
    <>
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">{t('signature')}</legend>
        {row('pseudonym', tSignature('pseudonym'))}
        {props.value === 'pseudonym' && (
          <TextField
            label={tSignature('pseudonym')}
            name="pseudonym"
            autoComplete="off"
            maxLength={20}
            value={props.pseudonym}
            onChange={(e) => props.onPseudonym(e.target.value)}
            hint={tSignature('pseudonymHint')}
            error={props.pseudonymError}
            data-testid="onb-pseudonym"
          />
        )}
        {row('name', props.name)}
        {row('anonymous', tSignature('anonymous'))}
      </fieldset>
      <div className="flex flex-col gap-2 text-small text-muted">
        <p>{tSignature('perWork')}</p>
        {props.junior && <p data-testid="onb-junior-note">{tSignature('juniorNote')}</p>}
      </div>
    </>
  )
}

type VisibilityProps = { committees: boolean; onChange: (committees: boolean) => void }
export function VisibilityPicker({ committees, onChange }: VisibilityProps) {
  const t = useTranslations('onboarding')
  const tVisibility = useTranslations('privacy.visibility')
  return (
    <>
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">{t('privacy')}</legend>
        <OptionRow
          type="radio"
          name="visibility"
          inputValue="school"
          label={tVisibility('schoolOnly')}
          tag={tVisibility('recommended')}
          checked={!committees}
          onChange={() => onChange(false)}
          data-testid="onb-visibility-school"
        />
        <OptionRow
          type="radio"
          name="visibility"
          inputValue="committees"
          label={tVisibility('committees')}
          description={tVisibility('committeesSub')}
          checked={committees}
          onChange={() => onChange(true)}
          data-testid="onb-visibility-committees"
        />
      </fieldset>
      <p className="text-small text-muted">{tVisibility('guestsNever')}</p>
    </>
  )
}
