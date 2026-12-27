'use client'
import { useTranslations } from 'next-intl'
import { useId, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Glyph } from '@/components/ui/glyph'
import { ListRow } from '@/components/ui/list-row'
import { NumberTile } from '@/components/ui/number-tile'
import { TextField } from '@/components/ui/text-field'
import { GRADES } from '../go-fields'
import type { LaunchField, LaunchFormValues } from '../types'
import { useLegalSheet } from './legal-sheet'

type LaunchFieldsProps = {
  /** The school of the campaign, which is the school of the account; '' when it has no name to show */
  school: string
  values: LaunchFormValues
  wrong: readonly LaunchField[]
}

/** One sentence asks for all three, so it stands once: under the topmost that is still missing. */
const REQUIRED: readonly LaunchField[] = ['first_name', 'last_name', 'grade']
const NAME = { autoCapitalize: 'words', autoCorrect: 'off', spellCheck: false, maxLength: 60 } as const

/** Name, surname, grade, school and consent (docs/04 §4.4). Native inputs: they work before the scripts are there. */
export function LaunchFields({ school, values, wrong }: LaunchFieldsProps) {
  const t = useTranslations('launch.profile')
  const go = useTranslations('launch.go')
  const common = useTranslations('common')
  const id = useId()
  const legal = useLegalSheet()
  const speaks = REQUIRED.find((field) => wrong.includes(field))
  /** `autoFocus`: a page that came back without scripts begins where something is wrong */
  const field = (name: LaunchField) => ({
    name,
    autoFocus: name === wrong[0],
    'aria-invalid': wrong.includes(name) || undefined,
  })
  const required = (name: LaunchField) => (name === speaks ? t('errRequired') : undefined)
  const link = (doc: 'terms' | 'privacy') =>
    function LegalLink(words: ReactNode) {
      return (
        <a
          href={`/${doc}`}
          target="_blank"
          rel="noopener"
          onClick={legal.open(doc)}
          className="font-semibold wrap-break-word text-violet underline-offset-4 hover:underline focus-visible:underline"
        >
          {words}
        </a>
      )
    }

  return (
    <div className="flex flex-col gap-6">
      <TextField
        {...field('first_name')}
        {...NAME}
        label={t('firstName')}
        defaultValue={values.first_name}
        error={required('first_name')}
        autoComplete="given-name"
        data-testid="go-first-name"
      />
      <TextField
        {...field('last_name')}
        {...NAME}
        label={t('lastName')}
        hint={t('lastNameHint')}
        defaultValue={values.last_name}
        error={required('last_name')}
        autoComplete="family-name"
        data-testid="go-last-name"
      />
      <fieldset role="radiogroup" aria-describedby={speaks === 'grade' ? `${id}-grade` : undefined}>
        <legend className="mb-2 text-small text-muted">{t('grade')}</legend>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(2rem,1fr))] gap-1">
          {GRADES.map((grade, i) => (
            <NumberTile
              key={grade}
              name="grade"
              value={grade}
              size="sm"
              defaultChecked={values.grade === String(grade)}
              autoFocus={i === 0 && wrong[0] === 'grade'}
              data-invalid={(i === 0 && wrong.includes('grade')) || undefined}
              ariaLabel={common('gradeLabel', { grade })}
              data-testid={`go-grade-${grade}`}
            />
          ))}
        </div>
        {speaks === 'grade' && <Wrong id={`${id}-grade`}>{t('errRequired')}</Wrong>}
      </fieldset>
      <div className="flex flex-col items-start">
        {school && <ListRow label={t('school')} value={school} className="self-stretch" />}
        <Button variant="ghost" size="md" href="/signup" prefetch={false} className="-ml-4">
          {t('notMySchool')}
        </Button>
      </div>
      <div>
        <Checkbox
          {...field('accept_terms')}
          label={t.rich('consent', {
            terms: go('terms'),
            privacy: go('privacy'),
            termsLink: link('terms'),
            privacyLink: link('privacy'),
          })}
          defaultChecked={values.accept_terms}
          aria-describedby={wrong.includes('accept_terms') ? `${id}-consent` : undefined}
          data-testid="go-consent"
        />
        {wrong.includes('accept_terms') && <Wrong id={`${id}-consent`}>{t('errConsent')}</Wrong>}
      </div>
      {legal.sheet}
    </div>
  )
}

/** Looks as the message of a `TextField` */
const Wrong = ({ id, children }: { id: string; children: ReactNode }) => (
  <p id={id} className="mt-1.5 flex items-start gap-1.5 text-small text-danger-ink">
    <Glyph name="alert" size={16} className="mt-px shrink-0 text-danger" />
    <span>{children}</span>
  </p>
)
