'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { isIos, isStandalone } from '@/components/pwa/install-store'
import { fileNameOf, save } from '@/features/export/download'
import type { AppError } from '@/lib/errors'

/** A browser that saves the file instead of showing it never leaves the page. */
const LEAVING_MS = 4000

/** null when no answer came */
async function ask(href: string, method: 'HEAD' | 'GET', signal: AbortSignal): Promise<Response | null> {
  try {
    return await fetch(href, { method, cache: 'no-store', signal })
  } catch {
    return null
  }
}

/** null when it did not arrive whole, or is no file of ours: the login page of a hotel network has no name */
async function fileIn(answer: Response): Promise<File | null> {
  try {
    const name = fileNameOf(answer.headers.get('Content-Disposition'))
    return name ? new File([await answer.blob()], name, { type: 'application/pdf' }) : null
  } catch {
    return null
  }
}

/**
 * Opens the PDF of a certificate in this tab, as its link would: Safari on an iPhone shows it, with its name, ready to be
 * passed on. To draw a file takes seconds, and a refusal would be a white page with one word on it. So the page asks first
 * (`HEAD`): the server draws the file and keeps it, and whatever went wrong is said here, next to «Повторить».
 *
 * The app on the home screen of an iPhone has no bar: a file shown there lies over the app and leaves no way back (WebKit
 * 290847). There the sheet of the system takes it, which saves, prints, sends and closes again.
 */
export function useCertificatePdf(href: string) {
  const router = useRouter()
  const running = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppError | null>(null)
  /** Loaded, but the system wants a new tap for it */
  const [ready, setReady] = useState<File | null>(null)
  const [refreshing, refresh] = useTransition()

  useEffect(() => {
    const stop = () => {
      running.current?.abort()
      running.current = null
      setBusy(false)
    }
    // «Назад» from the file: the browser may show the page as it was left
    const back = (event: PageTransitionEvent) => event.persisted && stop()
    window.addEventListener('pageshow', back)
    return () => {
      window.removeEventListener('pageshow', back)
      stop() // the sheet was closed: no file opens any more
    }
  }, [])

  const handOver = async (file: File, again = false) => {
    setReady(null)
    if (!navigator.canShare?.({ files: [file] })) return save(file, file.name)
    try {
      await navigator.share({ files: [file] })
    } catch (reason) {
      const { name } = reason as Error
      if (name === 'AbortError' || name === 'InvalidStateError') return // closed again, or open already
      // A tap counts for a few seconds only, and to draw the file may have taken longer. The next one finds it here.
      if (again) save(file, file.name)
      else setReady(file)
    }
  }

  const open = async () => {
    if (running.current) return
    if (ready) return handOver(ready, true)
    const mine = new AbortController()
    running.current = mine
    setBusy(true)
    setError(null)
    const installed = isIos() && isStandalone()
    const answer = await ask(href, installed ? 'GET' : 'HEAD', mine.signal)
    const file = installed && answer?.ok ? await fileIn(answer) : null
    if (mine.signal.aborted) return
    const end = () => {
      if (running.current !== mine) return
      running.current = null
      setBusy(false)
    }
    const status = answer?.status
    // 401: the session is over, and the address itself leads through the login to the file
    if (!installed && (status === 200 || status === 401)) {
      window.location.assign(href)
      window.setTimeout(end, LEAVING_MS)
      return
    }
    end()
    if (file) return handOver(file)
    // Revoked in the meantime, or signed out: the page is read again, and says so or leads to the login
    if (status === 410 || status === 401) return refresh(() => router.refresh())
    if (!status || status === 200) return setError({ key: navigator.onLine ? 'errors.load' : 'errors.offline' })
    setError({ key: status === 503 ? 'errors.pdf_unavailable' : 'errors.generic' })
  }
  return { busy: busy || refreshing, error, ready: ready !== null, open }
}
