'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { useRun } from '@/lib/use-run'

/**
 * The same question once more, for a check that got no answer (docs/02 §7.16). `useRun`, because without a network Next
 * would leave the page, and because the button goes with a good answer: the keyboard carries on from the heading.
 */
export function CheckAgain() {
  const t = useTranslations('ui')
  const router = useRouter()
  const [pending, run] = useRun()
  return (
    <Button block loading={pending} onClick={() => void run(async () => router.refresh())} data-testid="verify-again">
      {t('retry')}
    </Button>
  )
}
