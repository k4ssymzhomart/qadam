'use client'
// The two questions of «Кто увидит работу» (P4-S3, P4-S4), asked in the builder, in the editor and in `PrivacySheet`.
import { useTranslations } from 'next-intl'
import { useId } from 'react'
import { Notice } from '@/components/ui/notice'
import { OptionRow } from '@/components/ui/option-row'
import { FieldGroup } from '@/features/volunteer/components/form-fields'
import type { AuthorDisplay, WorkForm, WorkVisibility } from '../types'

type VisibilityFieldProps = {
  value: WorkVisibility
  onChange: (value: WorkVisibility) => void
  /** Until a teacher has reviewed the work, «Открытая витрина» only says where it will go */
  reviewed: boolean
}

export function VisibilityField({ value, onChange, reviewed }: VisibilityFieldProps) {
  const t = useTranslations('projects')
  const name = useId()
  const option = (one: WorkVisibility, label: string, description?: string) => (
    <OptionRow
      type="radio"
      name={name}
      inputValue={one}
      label={label}
      description={description}
      checked={value === one}
      onChange={() => onChange(one)}
      data-testid={`builder-visibility-${one}`}
    />
  )
  return (
    // The question itself is the title of the sheet or of the step
    <fieldset role="radiogroup" className="flex min-w-0 flex-col gap-2">
      <legend className="sr-only">{t('whoSees')}</legend>
      {option('private', t('visibility.private'))}
      {option('school', t('visibility.school'))}
      {option('public', t('visibility.public'), reviewed ? undefined : t('showcaseAfterReview'))}
    </fieldset>
  )
}

type SignatureFieldProps = {
  value: AuthorDisplay
  onChange: (value: AuthorDisplay) => void
  /** What the options read. A teammate has none: only the author signs, so do not show them the field. */
  signature: NonNullable<WorkForm['signature']>
  /** People join a team knowing whose it is: such a work cannot be anonymous */
  hasTeam: boolean
  /** Where the work goes: on the open showcase the database hides the name of a student in grades 5–8 */
  visibility: WorkVisibility
}

export function SignatureField({ value, onChange, signature, hasTeam, visibility }: SignatureFieldProps) {
  const t = useTranslations('projects')
  const tSignature = useTranslations('privacy.signature')
  const name = useId()
  const { pseudonym, young } = signature
  const option = (one: AuthorDisplay, label: string, disabled = false) => (
    <OptionRow
      type="radio"
      name={name}
      inputValue={one}
      label={label}
      checked={value === one}
      disabled={disabled}
      onChange={() => onChange(one)}
      data-testid={`builder-signature-${one}`}
    />
  )
  return (
    <div className="flex flex-col gap-3">
      {/* The reason stands under the group: inside the dimmed row nobody could read it */}
      <FieldGroup radio legend={t('signature')} hint={hasTeam ? t('builder.teamNoAnonymous') : undefined}>
        <div className="flex flex-col gap-2">
          {option('pseudonym', pseudonym ? t('builder.signaturePseudonym', { pseudonym }) : tSignature('pseudonym'))}
          {option('name', signature.name)}
          {option('anonymous', t('builder.signatureAnonymous'), hasTeam)}
        </div>
      </FieldGroup>
      {young && value === 'name' && visibility === 'public' && (
        <Notice tone="info" data-testid="signature-young-note">
          {t('builder.youngPublic')}
        </Notice>
      )}
    </div>
  )
}
