'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { FormSheet } from '@/components/ui/form-sheet'
import { Sheet } from '@/components/ui/sheet'
import { TextField } from '@/components/ui/text-field'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { createCommitteeInvite } from '../actions'
import { CopyCode } from './copy-code'

/** «Создать код» [ROLE4]: the code is shown once in its own sheet and lives only in this component. */
export function InviteButton() {
  const t = useTranslations('admin.invites')
  const tUi = useTranslations('ui')
  const form = useSheet<true>()
  const result = useSheet<string>()
  return (
    <>
      <Button size="md" onClick={() => form.show(true)} data-testid="admin-invite-create">
        {t('create')}
      </Button>
      {form.value && <InviteForm sheet={form.sheet} onCreated={result.show} />}
      {result.value && (
        <Sheet
          {...result.sheet}
          art="envelope"
          title={t('newCode')}
          description={t('shownOnce')}
          dismissible={false}
          footer={
            <Button block onClick={result.close} data-testid="admin-invite-done">
              {tUi('close')}
            </Button>
          }
        >
          <CopyCode code={result.value} data-testid="admin-invite-code" />
        </Sheet>
      )}
    </>
  )
}

function InviteForm({ sheet, onCreated }: { sheet: SheetState; onCreated: (code: string) => void }) {
  const t = useTranslations('admin.invites')
  const [values, setValues] = useState({ institution: '', maxUses: '1', validDays: '30' })
  const [error, setError] = useState<{ field: string; text: string }>()
  const [pending, act] = useAct()
  return (
    <FormSheet
      {...sheet}
      title={t('create')}
      submitLabel={t('create')}
      submitTestId="admin-invite-save"
      pending={pending}
      onSubmit={() =>
        act(() => createCommitteeInvite(values), {
          onOk: ({ code }) => {
            sheet.onClose()
            onCreated(code)
          },
          onError: ({ field }, text) => {
            if (!field) return false
            setError({ field, text })
            return true
          },
        })
      }
      data-testid="admin-invite-form"
    >
      {(['institution', 'maxUses', 'validDays'] as const).map((field) => (
        <TextField
          key={field}
          label={t(`fields.${field}`)}
          inputMode={field === 'institution' ? undefined : 'numeric'}
          maxLength={field === 'institution' ? 160 : 3}
          value={values[field]}
          error={error?.field === field ? error.text : undefined}
          onChange={(e) => {
            setValues({ ...values, [field]: e.target.value })
            setError(undefined)
          }}
          data-testid={`invite-${field}`}
        />
      ))}
    </FormSheet>
  )
}
