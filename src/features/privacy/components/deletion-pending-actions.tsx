'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { clearOfflineCaches } from '@/components/pwa/offline-storage'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { signOut } from '@/features/auth/actions'
import { useMessage } from '@/i18n/use-message'
import { useRun } from '@/lib/use-run'
import { cancelAccountDeletion } from '../actions'

export function DeletionPendingActions() {
  const t = useTranslations('settings')
  const message = useMessage()
  const toast = useToast()
  const router = useRouter()
  const [cancelling, runCancel] = useRun()
  const [leaving, runSignOut] = useRun()
  return (
    <div className="flex flex-col gap-3 pb-8">
      <Button
        block
        loading={cancelling}
        data-testid="deletion-cancel"
        onClick={() =>
          runCancel(async () => {
            const result = await cancelAccountDeletion()
            if (!result.ok) toast.show({ message: message(result.error.key), tone: 'error' })
          })
        }
      >
        {t('deleteCancel')}
      </Button>
      <Button
        variant="ghost"
        block
        loading={leaving}
        data-testid="settings-sign-out"
        onClick={() =>
          runSignOut(async () => {
            await signOut()
            clearOfflineCaches()
            router.replace('/')
          })
        }
      >
        {t('signOut')}
      </Button>
    </div>
  )
}
