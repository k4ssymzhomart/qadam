'use client'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'

/** The place goes into any map or taxi app; the page itself opens none (docs/02 §7.7). */
export function CopyAddress({ address }: { address: string }) {
  const t = useTranslations('volunteer.detail')
  const tErrors = useTranslations('errors')
  const toast = useToast()
  const copy = () =>
    navigator.clipboard.writeText(address).then(
      () => toast.show({ message: t('addressCopied') }),
      () => toast.show({ message: tErrors('generic'), tone: 'error' }),
    )
  return (
    <Button variant="soft" size="sm" icon="copy" onClick={() => void copy()} data-testid="initiative-copy-address">
      {t('copyAddress')}
    </Button>
  )
}
