'use client'
import { useTranslations } from 'next-intl'
import { useRef } from 'react'
import { Art } from '@/components/ui/art'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { ListRow } from '@/components/ui/list-row'
import { SettingsSection } from '@/components/ui/settings-section'
import { leave, SignOutEverywhereRow, SignOutRow } from '@/features/auth/components/sign-out-rows'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { exportMyData, requestAccountDeletion } from '../actions'

/** The file stays on this device: it is built in the browser and never gets a URL of its own on the server. */
function save(json: string, day: string) {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `qadam-export-${day}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

type DataSectionProps = {
  /** Today in Almaty, `2026-12-24` */
  today: string
  student: boolean
  /** Everybody but the platform admin (CAP-A10); the database refuses an admin too */
  canDelete: boolean
}
export function DataSection({ today, student, canDelete }: DataSectionProps) {
  const t = useTranslations('settings')
  const { value: asking, show, sheet } = useSheet<true>()
  const [exporting, act] = useAct()
  const [, actDelete] = useAct()
  // A ref, not `exporting`: each request uses up one of the five a day, and a double tap comes before the re-render
  const running = useRef(false)
  const download = async () => {
    if (running.current) return
    running.current = true
    await act(exportMyData, { onOk: ({ json }) => save(json, today) })
    running.current = false
  }
  return (
    <SettingsSection card title={t('data')} footnote={t('contactsNote')}>
      <ListRow
        leading={<Art name="document" size={28} />}
        label={t('export')}
        sublabel={t('exportHint')}
        trailing="none"
        aria-busy={exporting || undefined}
        onClick={() => void download()}
        data-testid="settings-export"
      />
      <SignOutEverywhereRow />
      {canDelete && (
        <ListRow
          leading={<Art name="trash" size={28} />}
          label={t('delete')}
          onClick={() => show(true)}
          data-testid="settings-delete"
        />
      )}
      {asking && (
        <ConfirmSheet
          {...sheet}
          art="trash"
          title={t('deleteTitle')}
          body={t(student ? 'deleteBody' : 'deleteBodyStaff')}
          confirmLabel={t('delete')}
          onConfirm={() => actDelete(requestAccountDeletion, { onOk: () => leave() })}
        />
      )}
      <SignOutRow />
    </SettingsSection>
  )
}
