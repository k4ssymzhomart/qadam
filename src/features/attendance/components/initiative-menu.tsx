'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, type MenuItem } from '@/components/ui/menu'
import { CancelInitiativeSheet } from '@/features/volunteer/components/cancel-sheet'
import { CoordinatorSheet } from '@/features/volunteer/components/coordinator-sheet'
import { DeleteDraftSheet } from '@/features/volunteer/components/delete-draft-sheet'
import type { PersonOption } from '@/features/volunteer/types'
import { useSheet } from '@/lib/use-sheet'
import type { AttendanceBoardData, CoordinatorGrant } from '../types'

type InitiativeMenuProps = {
  data: AttendanceBoardData
  grants: readonly CoordinatorGrant[]
  students: readonly PersonOption[]
  /** Until when a new coordinator would be one, as text from the server */
  untilLabel: string | null
}

/** «···» of the curator: what can still be done with the action itself (P3 §6). */
export function InitiativeMenu({ data, grants, students, untilLabel }: InitiativeMenuProps) {
  const { initiativeId, title, status, window, ended, endsAt } = data
  const t = useTranslations('teacher.initiatives')
  const tDetail = useTranslations('volunteer.detail')
  const tUi = useTranslations('ui')
  const router = useRouter()
  const { value, show, sheet } = useSheet<'coordinators' | 'cancel' | 'delete'>()
  const waiting = status === 'draft' || status === 'pending_approval'
  const running = status === 'published' && !ended

  const items: MenuItem[] = []
  if (waiting || running)
    items.push({
      key: 'edit',
      label: t('edit'),
      onSelect: () => router.push(`/teacher/initiatives/${initiativeId}?mode=edit`),
      testId: 'initiative-edit',
    })
  if (!waiting)
    items.push({
      key: 'repeat',
      label: t('repeat'),
      onSelect: () => router.push(`/teacher/initiatives/new?from=${initiativeId}`),
      testId: 'initiative-repeat',
    })
  if (status === 'published' && window !== 'closed')
    items.push({
      key: 'coordinators',
      label: t('grantCoordinator'),
      onSelect: () => show('coordinators'),
      testId: 'initiative-coordinators',
    })
  if (running)
    items.push({
      key: 'cancel',
      label: t('cancelConfirm'),
      onSelect: () => show('cancel'),
      testId: 'initiative-cancel',
    })
  if (status === 'draft')
    items.push({
      key: 'delete',
      label: tDetail('deleteDraft'),
      onSelect: () => show('delete'),
      testId: 'initiative-delete',
    })

  return (
    <>
      <Menu
        label={title}
        items={items}
        trigger={(props) => (
          <IconButton
            {...props}
            glyph="more"
            label={tUi('actionsFor', { name: title })}
            data-testid="initiative-menu"
          />
        )}
      />
      {value === 'coordinators' && (
        <CoordinatorSheet
          {...sheet}
          initiativeId={initiativeId}
          endsAt={endsAt}
          untilLabel={untilLabel}
          grants={grants}
          students={students}
        />
      )}
      {value === 'cancel' && <CancelInitiativeSheet {...sheet} initiativeId={initiativeId} />}
      {value === 'delete' && <DeleteDraftSheet {...sheet} initiativeId={initiativeId} audience="staff" />}
    </>
  )
}
