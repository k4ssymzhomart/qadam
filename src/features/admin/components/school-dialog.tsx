'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button, type ButtonVariant } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { FormSheet } from '@/components/ui/form-sheet'
import { TextField } from '@/components/ui/text-field'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { upsertSchool } from '../actions'
import type { SchoolField } from '../schemas'
import type { SchoolRow } from '../types'

/** «Добавить школу» or «Изменить школу» with its form (CAP-A1). */
export function SchoolButton({ school, variant = 'ink' }: { school?: SchoolRow; variant?: ButtonVariant }) {
  const t = useTranslations('admin.schools')
  const { value, show, sheet } = useSheet<true>()
  const label = t(school ? 'edit' : 'add')
  return (
    <>
      <Button variant={variant} size="md" onClick={() => show(true)} data-testid="admin-school-open">
        {label}
      </Button>
      {value && <SchoolForm title={label} school={school} sheet={sheet} />}
    </>
  )
}

const TEXTS = ['nameRu', 'nameKk', 'nameEn', 'slug', 'city', 'emailDomains'] as const
const REQUIRED: SchoolField[] = ['nameRu', 'slug']

function SchoolForm({ title, school, sheet }: { title: string; school?: SchoolRow; sheet: SheetState }) {
  const t = useTranslations('admin.schools')
  const tSettings = useTranslations('settings')
  const tUi = useTranslations('ui')
  const [values, setValues] = useState({
    nameRu: school?.nameRu ?? '',
    nameKk: school?.nameKk ?? '',
    nameEn: school?.nameEn ?? '',
    slug: school?.slug ?? '',
    city: school?.city ?? '',
    emailDomains: school?.emailDomains.join(', ') ?? '',
    requireGuardianConsent: school?.requireGuardianConsent ?? true,
    isActive: school?.isActive ?? true,
  })
  const [error, setError] = useState<{ field: string; text: string }>()
  const [pending, act] = useAct()
  const hint: Partial<Record<SchoolField, string>> = { slug: t('slugHint'), emailDomains: t('domainsHint') }
  const set = (field: SchoolField, value: string | boolean) => {
    setValues({ ...values, [field]: value })
    if (error?.field === field) setError(undefined)
  }
  return (
    <FormSheet
      {...sheet}
      size="tall"
      width={640}
      title={title}
      submitLabel={tSettings('save')}
      submitTestId="admin-school-save"
      pending={pending}
      onSubmit={() =>
        act(() => upsertSchool({ id: school?.id, ...values }), {
          done: tUi('saved'),
          onOk: sheet.onClose,
          onError: ({ field }, text) => {
            if (!field) return false
            setError({ field, text })
            return true
          },
        })
      }
      data-testid="admin-school-form"
    >
      {TEXTS.map((field) => (
        <TextField
          key={field}
          label={t(`fields.${field}`)}
          optional={!REQUIRED.includes(field)}
          hint={hint[field]}
          error={error?.field === field ? error.text : undefined}
          value={values[field]}
          autoCapitalize={field === 'slug' || field === 'emailDomains' ? 'none' : undefined}
          onChange={(e) => set(field, e.target.value)}
          data-testid={`school-${field}`}
        />
      ))}
      {(['requireGuardianConsent', 'isActive'] as const).map((field) => (
        <Checkbox
          key={field}
          label={t(`fields.${field}`)}
          checked={values[field]}
          onChange={(e) => set(field, e.target.checked)}
          data-testid={`school-${field}`}
        />
      ))}
    </FormSheet>
  )
}
