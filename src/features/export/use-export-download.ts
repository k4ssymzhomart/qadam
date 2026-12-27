'use client'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useToast } from '@/components/ui/toast'
import type { AppError } from '@/lib/errors'
import { downloadExport } from './download'

export type ExportDownload = {
  /** While it is true, show «Готовим файл…» (`export.preparing`) */
  busy: boolean
  /** Why the last one failed; `useMessage()` has the words. Gone with the next attempt. */
  error: AppError | null
  /** One file at a time: a second tap changes nothing */
  start: (url: string) => Promise<void>
  /** Stops it; no toast and no error follow */
  cancel: () => void
}

/**
 * One download with everything around it: busy, the refusal, the toast «Файл скачан». `onDone` runs before the toast, so
 * a sheet that closes there leaves the toast on the page. Leaving the page stops the download.
 */
export function useExportDownload(onDone?: () => void): ExportDownload {
  const t = useTranslations('export')
  const toast = useToast()
  const running = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppError | null>(null)

  const cancel = useCallback(() => {
    running.current?.abort()
    running.current = null
    setBusy(false)
  }, [])
  useEffect(() => cancel, [cancel])

  const start = async (url: string) => {
    if (running.current) return
    const mine = new AbortController()
    running.current = mine
    setBusy(true)
    setError(null)
    const result = await downloadExport(url, mine.signal)
    if (mine.signal.aborted) return
    running.current = null
    setBusy(false)
    if (!result.ok) return setError(result.error)
    onDone?.()
    toast.show({ message: t('done') })
  }
  return { busy, error, start, cancel }
}
