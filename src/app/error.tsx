'use client'
import { useTranslations } from 'next-intl'
import { StatusScreen } from '@/components/ui/status-screen'

// Render errors below the root layout (P1 §6.6): «Что-то пошло не так.» with a retry.
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('common')
  return (
    <main id="main">
      <StatusScreen kind="error" action={{ onClick: reset, children: t('retry') }} />
    </main>
  )
}
