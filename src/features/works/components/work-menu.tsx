'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { createPortal } from 'react-dom'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, type MenuItem } from '@/components/ui/menu'
import { useToast } from '@/components/ui/toast'
import { ReportSheet } from '@/features/reports/components/report-sheet'
import { useMessage } from '@/i18n/use-message'
import { useRun } from '@/lib/use-run'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { deleteDraft } from '../actions'
import { forgetWork } from '../draft-copy'
import { useShareWork, type SharedWork } from './use-share-work'

type WorkMenuProps = {
  viewerId: string
  work: SharedWork & { id: string }
  /** null: somebody else's work. It can be reported; one's own cannot (P4-S20). */
  own: { canEdit: boolean; canDelete: boolean } | null
  align: 'start' | 'end'
}

/** «···» of a work (docs/02 §7.11), on the violet picture. */
export function WorkMenu({ viewerId, work, own, align }: WorkMenuProps) {
  const t = useTranslations('projects')
  const tUi = useTranslations('ui')
  const tDetail = useTranslations('volunteer.detail')
  const tReport = useTranslations('common.report')
  const router = useRouter()
  const share = useShareWork(work)
  const removal = useSheet<true>()
  const report = useSheet<true>()

  const items: MenuItem[] = [
    { key: 'share', label: tDetail('shareLink'), onSelect: () => void share(), testId: 'work-menu-share' },
  ]
  if (own?.canEdit)
    items.push({
      key: 'edit',
      label: t('edit'),
      onSelect: () => router.push(`/projects/${work.id}/edit`),
      testId: 'work-menu-edit',
    })
  if (own?.canDelete)
    items.push({
      key: 'delete',
      label: tDetail('deleteDraft'),
      onSelect: () => removal.show(true),
      testId: 'work-menu-delete',
    })
  if (!own)
    items.push({
      key: 'report',
      label: tReport('button'),
      onSelect: () => report.show(true),
      testId: 'report-open',
    })

  return (
    <>
      <Menu
        label={t('page')}
        items={items}
        align={align}
        trigger={(props) => (
          <IconButton
            {...props}
            glyph="more"
            label={tUi('more')}
            variant="onViolet"
            // The bar turns white under the last of the picture, and its buttons ink
            className="[&>span]:text-inherit"
            data-testid="work-menu"
          />
        )}
      />
      {report.value && <ReportSheet {...report.sheet} target={{ type: 'work', id: work.id }} />}
      {/* In <body> as that one: a turned tablet may hide this picture with its menu, and the open sheet must not go too */}
      {removal.value &&
        createPortal(<DeleteDraftSheet {...removal.sheet} viewerId={viewerId} workId={work.id} />, document.body)}
    </>
  )
}

/** «Удалить черновик»: its page goes with it, so the action answers with «Мои». */
function DeleteDraftSheet({ viewerId, workId, ...sheet }: SheetState & { viewerId: string; workId: string }) {
  const t = useTranslations('volunteer.detail')
  const message = useMessage()
  const toast = useToast()
  const router = useRouter()
  const [, run] = useRun()
  const remove = () =>
    run(
      async () => {
        const result = await deleteDraft({ workId })
        if (result.ok) return
        // It is no draft any more, or not mine to delete: the page says what it is now
        sheet.onClose()
        router.refresh()
        toast.show({ message: message(result.error.key, result.error.values), tone: 'error' })
      },
      {
        onRedirect: () => {
          forgetWork({ viewerId, id: workId, hackathonId: null })
          sheet.onClose()
          toast.show({ message: t('draftDeleted') })
        },
      },
    )
  return (
    <ConfirmSheet
      {...sheet}
      art="trash"
      title={t('deleteDraftConfirmTitle')}
      body={t('deleteDraftConfirmBody')}
      confirmLabel={t('deleteDraft')}
      onConfirm={remove}
      data-testid="work-delete-sheet"
    />
  )
}
