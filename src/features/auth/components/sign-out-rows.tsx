'use client'
import { useTranslations } from 'next-intl'
import { clearOfflineCaches } from '@/components/pwa/offline-storage'
import { Art } from '@/components/ui/art'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { ListRow } from '@/components/ui/list-row'
import { useRun } from '@/lib/use-run'
import { useSheet } from '@/lib/use-sheet'
import { signOut, signOutEverywhere } from '../actions'

/** A full load, not a router push: nothing of the signed-out person stays in the page's memory (US-AUTH-12). */
export function leave(to: '/' | '/login?error=sign_out_partial' = '/') {
  clearOfflineCaches()
  window.location.assign(to)
}

export function SignOutRow() {
  const t = useTranslations('settings')
  const [pending, run] = useRun()
  return (
    <ListRow
      leading={<Art name="door" size={28} />}
      label={t('signOut')}
      trailing="none"
      aria-busy={pending || undefined}
      onClick={() =>
        run(async () => {
          await signOut()
          leave()
        })
      }
      data-testid="settings-sign-out"
    />
  )
}

export function SignOutEverywhereRow() {
  const t = useTranslations('settings')
  const { value: asking, show, sheet } = useSheet<true>()
  const [, run] = useRun()
  return (
    <>
      <ListRow
        leading={<Art name="lock" size={28} />}
        label={t('signOutAll')}
        onClick={() => show(true)}
        data-testid="settings-sign-out-all"
      />
      {asking && (
        <ConfirmSheet
          {...sheet}
          art="lock"
          title={t('signOutAllTitle')}
          body={t('signOutAllBody')}
          confirmLabel={t('signOutAll')}
          onConfirm={() =>
            run(async () => {
              const result = await signOutEverywhere()
              leave(result.ok && result.data.everywhere ? '/' : '/login?error=sign_out_partial')
            })
          }
        />
      )}
    </>
  )
}
