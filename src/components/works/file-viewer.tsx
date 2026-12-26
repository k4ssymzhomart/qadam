'use client'
// One file over the whole screen (docs/02 §5.7.18). `FilePreview` loads this module when the first file is opened.
import { useTranslations } from 'next-intl'
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from 'react'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Spinner } from '@/components/ui/spinner'
import { SheetMessages } from '@/components/ui/toast'
import type { WorkFileItem } from '@/features/works/types'
import { cn } from '@/lib/cn'
import type { ActionResult } from '@/lib/errors'
import { focusPressed } from '@/lib/restore-focus'
import { useAct } from '@/lib/use-act'
import { saveFile } from './save-file'
import { MAX_ZOOM, useZoom } from './use-zoom'

export type ViewerProps = {
  files: WorkFileItem[]
  startId: string
  onClose: () => void
  /** A signed link that holds for ten minutes: to look at the file or, with `download`, to save it */
  getUrl: (fileId: string, download: boolean) => Promise<ActionResult<{ url: string }>>
  /** For picture `n` of `m`; without it a picture is called by the name of its file */
  imageAlt?: (n: number, m: number) => string
}

/** A minute less than `SIGNED_URL_FILE_S`: a link that is handed out still holds for a while. */
const LINK_MS = 9 * 60_000

const focusClose = (dialog: HTMLElement) =>
  dialog.querySelector<HTMLElement>('[data-testid="file-preview-close"]')?.focus()

export function FileViewer({ files, startId, onClose, getUrl, imageAlt }: ViewerProps) {
  const t = useTranslations('projects.files')
  const tUi = useTranslations('ui')
  const dialog = useRef<HTMLDialogElement>(null)
  const closed = useRef(false)
  const [id, setId] = useState(startId)
  const [pending, act] = useAct()

  const file = files.find((one) => one.id === id)
  const pictures = files.filter((one) => one.kind === 'image')
  const at = pictures.findIndex((one) => one.id === id)
  const step = (by: 1 | -1) => {
    // After the last one comes the first, so no button turns off under the finger
    if (at >= 0) setId(pictures[(at + by + pictures.length) % pictures.length]!.id)
  }
  const { zoom, zoomTo, box, picture, handlers } = useZoom(id, step)
  const [ready, setReady] = useState<string | null>(null) // the picture that is on the screen

  // The links of this visit: going back to a picture does not load it again
  const links = useRef(new Map<string, { url: string; until: number }>())
  const linkTo = async (fileId: string, again: boolean): Promise<string | null> => {
    const known = links.current.get(fileId)
    if (!again && known && known.until > Date.now()) return known.url
    const answer = await getUrl(fileId, false).catch(() => null)
    if (!answer?.ok) return null
    links.current.set(fileId, { url: answer.data.url, until: Date.now() + LINK_MS })
    return answer.data.url
  }

  useEffect(() => {
    const el = dialog.current
    if (!el || el.open) return
    focusPressed()
    el.showModal()
    focusClose(el)
  }, [])

  const close = () => {
    if (closed.current) return // the dialog's own `close` event leads back here
    closed.current = true
    dialog.current?.close() // hands the focus back before the dialog leaves the page
    onClose()
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    if (zoom > 1 && event.target === box.current) return // there the arrows scroll
    step(event.key === 'ArrowRight' ? 1 : -1)
  }

  if (!file) return null
  const alt = at >= 0 && imageAlt ? imageAlt(at + 1, pictures.length) : file.name
  return (
    <dialog
      ref={dialog}
      aria-label={file.name}
      data-surface="ink"
      data-testid="file-preview"
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClose={() => {
        if (!dialog.current?.open) close() // closed by the browser itself: a second Esc cannot be cancelled
      }}
      onKeyDown={onKeyDown}
      className={cn(
        'm-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-ink p-0 text-left text-white outline-none',
        'z-(--z-fullscreen) backdrop:bg-ink motion-safe:animate-fade-in',
      )}
    >
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-center gap-1 pt-[calc(0.5rem+var(--safe-top))] pr-2 pb-2 pl-4">
          <div aria-live="polite" className="min-w-0 flex-1">
            <p className="line-clamp-2 text-label wrap-anywhere">{file.name}</p>
            {pictures.length > 1 && at >= 0 && (
              <p className="text-small" data-testid="file-preview-position">
                {t('position', { n: String(at + 1), m: String(pictures.length) })}
              </p>
            )}
          </div>
          <IconButton
            glyph="download"
            variant="ink"
            label={t('downloadNamed', { name: file.name })}
            aria-disabled={pending || undefined}
            onClick={() => {
              if (!pending) void act(() => getUrl(file.id, true), { onOk: ({ url }) => saveFile(url) })
            }}
            data-testid="file-preview-download"
          />
          <IconButton
            glyph="close"
            variant="ink"
            label={tUi('close')}
            onClick={close}
            data-testid="file-preview-close"
          />
        </header>
        <SheetMessages open className="px-4 pb-2" />

        {at < 0 ? (
          <Paper key={file.id} name={file.name} linkTo={(again) => linkTo(file.id, again)} />
        ) : (
          <>
            <div
              {...handlers}
              ref={box}
              role="group"
              aria-label={alt}
              tabIndex={zoom > 1 ? 0 : -1}
              data-zoom={zoom}
              className={cn(
                '@container-size grid min-h-0 flex-1 touch-pan-x touch-pan-y overflow-auto overscroll-contain',
                'focus-visible:-outline-offset-2',
                zoom > 1 && 'cursor-grab active:cursor-grabbing',
              )}
            >
              <Picture
                key={file.id}
                ref={picture}
                alt={alt}
                zoom={zoom}
                onReady={() => setReady(file.id)}
                linkTo={(again) => linkTo(file.id, again)}
              />
            </div>
            <Bar>
              {pictures.length > 1 && (
                <div className="flex gap-3">
                  <IconButton glyph="back" variant="ink" label={t('prev')} onClick={() => step(-1)} />
                  <IconButton glyph="chevron-right" variant="ink" label={t('next')} onClick={() => step(1)} />
                </div>
              )}
              <div className="flex gap-3">
                <IconButton
                  glyph="minus"
                  variant="ink"
                  label={t('zoomOut')}
                  aria-disabled={ready !== id || zoom === 1}
                  onClick={() => zoomTo(zoom / 2)}
                  className="aria-disabled:opacity-40"
                />
                <IconButton
                  glyph="plus"
                  variant="ink"
                  label={t('zoomIn')}
                  aria-disabled={ready !== id || zoom === MAX_ZOOM}
                  onClick={() => zoomTo(zoom * 2)}
                  className="aria-disabled:opacity-40"
                />
              </div>
            </Bar>
          </>
        )}
      </div>
    </dialog>
  )
}

const Bar = ({ children }: { children: ReactNode }) => (
  <div className="flex shrink-0 flex-wrap justify-center gap-x-6 px-4 pt-2 pb-[calc(0.5rem+var(--safe-bottom))]">
    {children}
  </div>
)

type LinkTo = (again: boolean) => Promise<string | null>
function useLink(linkTo: LinkTo) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const take = (link: string | null) => {
    setUrl(link)
    setFailed(link === null)
  }
  const first = useEffectEvent(linkTo)
  useEffect(() => {
    void first(false).then(take)
  }, [])
  return {
    url,
    failed,
    fail: () => take(null),
    retry: () => {
      setFailed(false)
      void linkTo(true).then(take)
    },
  }
}

function Waiting({ failed, onRetry, className }: { failed: boolean; onRetry: () => void; className?: string }) {
  const t = useTranslations('projects.files')
  const tUi = useTranslations('ui')
  return (
    <div className={cn('m-auto flex flex-col items-center gap-4 p-6 text-center', className)}>
      {failed ? (
        <>
          <p role="alert" className="text-body">
            {t('previewFailed')}
          </p>
          <Button
            variant="white"
            size="md"
            onClick={(event) => {
              focusClose(event.currentTarget.closest('dialog')!) // this button goes away
              onRetry()
            }}
          >
            {tUi('retry')}
          </Button>
        </>
      ) : (
        <Spinner tone="onColor" />
      )}
    </div>
  )
}

type PictureProps = {
  ref: RefObject<HTMLImageElement | null>
  alt: string
  zoom: number
  onReady: () => void
  linkTo: LinkTo
}
function Picture({ ref, alt, zoom, onReady, linkTo }: PictureProps) {
  const { url, failed, fail, retry } = useLink(linkTo)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const measure = ({ currentTarget: image }: SyntheticEvent<HTMLImageElement>) => {
    setSize({ width: image.naturalWidth, height: image.naturalHeight })
    onReady()
  }
  // As large as the box allows, never larger than it is; then times the zoom
  const width = size && `min(100cqw, ${size.width / size.height} * 100cqh, ${size.width}px) * ${zoom}`
  return (
    <>
      {(!size || failed) && <Waiting failed={failed} onRetry={retry} />}
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- a signed link of a private bucket
        <img
          ref={ref}
          src={url}
          alt={alt}
          draggable={false}
          onLoad={measure}
          onError={fail}
          className={size ? 'm-auto h-auto max-w-none' : 'hidden'}
          style={width ? { width: `calc(${width})` } : undefined}
        />
      )}
    </>
  )
}

/** A PDF in the viewer of the browser. An iPhone shows only the first page here, so the way to the whole is always there. */
function Paper({ name, linkTo }: { name: string; linkTo: LinkTo }) {
  const t = useTranslations('projects.files')
  const { url, failed, retry } = useLink(linkTo)
  const [shown, setShown] = useState(false)

  // The frame keeps the link it was opened with, or the document would load again. The button gets a new one in time.
  const [renewed, setRenewed] = useState<string | null>(null)
  const renew = useEffectEvent(async () => {
    if (url && !document.hidden) setRenewed((await linkTo(false)) ?? renewed)
  })
  useEffect(() => {
    const check = () => void renew()
    const timer = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  const button = url && (
    <Button
      href={renewed ?? url}
      prefetch={false}
      target="_blank"
      rel="noopener noreferrer"
      variant="white"
      size="md"
      iconRight="external"
      data-testid="file-preview-new-tab"
    >
      {t('openNewTab')}
    </Button>
  )
  // Chrome on Android opens a PDF, but not inside a page
  if (url && !navigator.pdfViewerEnabled) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto p-6 text-center">
        <Art name="document" size={124} />
        {button}
      </div>
    )
  }
  return (
    <>
      <div className="relative flex min-h-0 flex-1">
        {(!shown || failed) && <Waiting failed={failed} onRetry={retry} className="absolute inset-0 justify-center" />}
        {url && <iframe src={url} title={name} onLoad={() => setShown(true)} className="relative size-full border-0" />}
      </div>
      {button && <Bar>{button}</Bar>}
    </>
  )
}
