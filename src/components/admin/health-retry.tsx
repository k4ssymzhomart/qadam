'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useTransition } from 'react'
import { Button } from '@/components/ui/button'

/** Reads the page again; the card stays until the answer is there. */
export function HealthRetry() {
  const t = useTranslations('ui')
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <Button
      variant="white"
      size="sm"
      loading={pending}
      onClick={() => start(() => router.refresh())}
      data-testid="admin-health-retry"
    >
      {t('retry')}
    </Button>
  )
}
