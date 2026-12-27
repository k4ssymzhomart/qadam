'use client'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { QRCard } from '@/components/qr/qr-card'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Notice } from '@/components/ui/notice'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { getVerifyQrSvg } from '@/features/certificates/actions'
import { useCertificatePdf } from '@/features/certificates/use-certificate-pdf'
import { ExportProblem } from '@/features/export/components/export-problem'
import { useAct } from '@/lib/use-act'
import { useDesktop } from '@/lib/use-desktop'

/**
 * What the holder does with a certificate that is valid (docs/02 §7.15) [F4.1, F4.3]: the file, the link and the QR for
 * whoever checks it. For the footer of the sheet: what went wrong stands above the three buttons.
 */
export function CertificateActions({ code }: { code: string }) {
  return (
    <>
      <OpenPdf code={code} />
      <CopyLink code={code} />
      <ShowQr code={code} />
    </>
  )
}

/** `Button` takes no ref */
const linkIn = (root: HTMLElement | null) => root?.querySelector<HTMLElement>(':scope > a')

function OpenPdf({ code }: { code: string }) {
  const t = useTranslations('certificates')
  const tExport = useTranslations('export')
  const href = `/api/certificates/${code}/pdf?lang=${useLocale()}`
  const { busy, error, ready, open } = useCertificatePdf(href)
  const root = useRef<HTMLDivElement>(null)
  const retry = () => {
    // «Повторить» goes with the notice; the link carries on
    linkIn(root.current)?.focus({ preventScroll: true })
    void open()
  }
  useEffect(() => {
    // With large text the notice pushes the link out of sight, and asks for it
    if (ready) linkIn(root.current)?.scrollIntoView?.({ block: 'nearest' })
  }, [ready])
  return (
    <div ref={root} className="contents">
      {error && <ExportProblem error={error} onRetry={retry} className="order-first mb-1" />}
      {ready && (
        <Notice tone="info" className="order-first mb-1" data-testid="certificate-pdf-ready">
          {t('fileReady')}
        </Notice>
      )}
      {/* Not `loading`, which shows a ring instead of the words. It keeps the focus, and a second tap is idle. */}
      <Button
        href={href}
        prefetch={false}
        block
        aria-disabled={busy || undefined}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return // a tab of its own
          event.preventDefault()
          void open()
        }}
        data-testid="certificate-pdf"
      >
        {busy ? tExport('preparing') : t('download')}
      </Button>
      <VisuallyHidden role="status">{busy && tExport('preparing')}</VisuallyHidden>
    </div>
  )
}

function CopyLink({ code }: { code: string }) {
  const t = useTranslations('certificates')
  const tUi = useTranslations('ui')
  const toast = useToast()
  /** The address, when this browser does not let a page copy */
  const [byHand, setByHand] = useState<string>()
  const copy = async () => {
    const url = `${window.location.origin}/verify/${code}`
    try {
      await navigator.clipboard.writeText(url)
      setByHand(undefined)
      toast.show({ message: tUi('copied') })
    } catch {
      setByHand(url)
    }
  }
  return (
    <>
      {byHand && (
        <Notice tone="warning" title={t('copyByHand')} className="order-first mb-1" data-testid="certificate-link">
          <span className="wrap-anywhere select-all">{byHand}</span>
        </Notice>
      )}
      <Button variant="soft" block onClick={() => void copy()} data-testid="certificate-copy-link">
        {t('copyLink')}
      </Button>
    </>
  )
}

function ShowQr({ code }: { code: string }) {
  const t = useTranslations('certificates')
  const tUi = useTranslations('ui')
  const [, act] = useAct()
  const [open, setOpen] = useState(false)
  const [svg, setSvg] = useState<string>()
  const [failed, setFailed] = useState(false)
  const large = useDesktop()
  const close = () => setOpen(false)
  const load = async () => {
    let drawn: string | undefined
    setFailed(false)
    await act(() => getVerifyQrSvg({ code }), { onOk: (qr) => void (drawn = qr.svg) })
    setSvg(drawn)
    setFailed(!drawn)
  }
  return (
    <>
      <Button
        variant="ghost"
        block
        aria-haspopup="dialog"
        onClick={() => {
          // Offline there is nothing to open: the sheet says so
          if (svg || navigator.onLine) setOpen(true)
          if (!svg) void load()
        }}
        data-testid="certificate-show-qr"
      >
        {t('showQr')}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={t('qrTitle')}
        description={t('qrHint')}
        footer={
          <Button block onClick={failed ? () => void load() : close}>
            {tUi(failed ? 'retry' : 'close')}
          </Button>
        }
        data-testid="certificate-qr"
      >
        {!failed && (
          <QRCard
            state={svg ? 'active' : 'loading'}
            size={large ? 320 : 264}
            svg={svg}
            alt={t('qrAlt')}
            code={code}
            className="mx-auto p-0"
            data-testid="certificate-qr-code"
          />
        )}
      </Dialog>
    </>
  )
}
