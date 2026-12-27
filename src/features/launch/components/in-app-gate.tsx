'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { InAppSheet } from '@/features/auth/components/in-app-sheet'
import type { InAppStatus } from '../inapp'
import { useInApp } from '../use-in-app'

/**
 * Google refuses a sign-in inside Instagram, TikTok and the like, and what is typed there stays behind (docs/04 §3.6). `blocked`:
 * no form, and the sheet with the way out opens by itself. `agent`: what the server makes of the user agent, so that the
 * first page has no form either.
 */
export function useInAppGate(slug: string, agent: InAppStatus) {
  const t = useTranslations('launch.inapp')
  const known = useInApp()
  const status = known ?? agent
  const [asked, setAsked] = useState<boolean | null>(null)

  const sheet = (
    <InAppSheet
      status={status}
      open={asked ?? known?.blocksGoogle ?? false}
      onClose={() => setAsked(false)}
      launch={{
        path: `/go/${slug}`,
        title: t('title'),
        body: t('body', { app: status.app ?? t('appFallback') }),
        openChrome: t('openChrome'),
        steps: t('iosSteps'),
        copy: t('copy'),
        copied: t('copied'),
        notCopied: (url) => t('copyFailed', { url }),
      }}
    />
  )
  return { blocked: status.blocksGoogle, open: () => setAsked(true), sheet }
}
