'use client'
// One file over the whole screen, or in its place beside the work (docs/02 §5.7.18). `FilePreview` loads this module when
// the first file is opened.
import { useTranslations } from 'next-intl'
import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type RefObject, type SyntheticEvent } from 'react'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { IconButton } from '@/components/ui/icon-button'
import { SheetMessages } from '@/components/ui/toast'
import type { WorkFileItem } from '@/features/works/types'
import { cn } from '@/lib/cn'
import type { ActionResult } from '@/lib/errors'
import { focusPressed, withoutRing } from '@/lib/restore-focus'
import { useAct } from '@/lib/use-act'
import { opensHere } from './opens-here'
import { saveFile } from './save-file'
import { MAX_ZOOM, useZoom } from './use-zoom'
import { focusStaying, Waiting } from './viewer-waiting'

type Files = {
  files: WorkFileItem[]
  /** A signed link that holds for ten minutes: to look at the file or, with `download`, to save it */
  getUrl: (fileId: string, download: boolean) => Promise<ActionResult<{ url: string }>>
  /** For picture `n` of `m`; without it a picture is called by the name of its file */
  imageAlt?: (n: number, m: number) => string
}
export type ViewerProps = Files & { startId: string; onClose: () => void }
export type InlineViewerProps = Files & {
  /** data-testid of a tab */
  testId?: string
  /** The size: the viewer fills it */
  className?: string
}

/** A minute less than `SIGNED_URL_FILE_S`: a link that is handed out still holds for a while. */
const LINK_MS = 9 * 60_000

/** The file on the screen and everything that is done with it */
function useFile({ files, getUrl, imageAlt }: Files, startId: string) {
  const [id, show] = useState(startId)
  const [saving, act] = useAct()
  const file = files.find((one) => one.id === id)
  const pictures = files.filter((one) => one.kind === 'image')
  const at = pictures.findIndex((one) => one.id === id)

  // The links of this visit: going back to a picture does not load it again
  const links = useRef(new Map<string, { url: string; until: number }>())
  const linkTo = (fileId: string) => async (again: boolean) => {
    const known = links.current.get(fileId)
    if (!again && known && known.until > Date.now()) return known.url
    const answer = await getUrl(fileId, false).catch(() => null)
    if (!answer?.ok) return null
    links.current.set(fileId, { url: answer.data.url, until: Date.now() + LINK_MS })
    return answer.data.url
  }
  return {
    file,
    pictures,
    at,
    alt: (at >= 0 && imageAlt?.(at + 1, pictures.length)) || file?.name,
    show,
    linkTo,
    saving,
    save: (fileId: string) => {
      if (!saving) void act(() => getUrl(fileId, true), { onOk: ({ url }) => saveFile(url) })
    },
  }
}
type Shown = ReturnType<typeof useFile>

/** Over the whole screen, on ink. */
export function FileViewer({ startId, onClose, ...files }: ViewerProps) {
  const tUi = useTranslations('ui')
  const dialog = useRef<HTMLDialogElement>(null)
  const closed = useRef(false)
  const shown = useFile(files, startId)

  useEffect(() => {
    const el = dialog.current
    if (!el || el.open) return
    focusPressed()
    withoutRing(() => {
      el.showModal()
      focusStaying(el)
    })
  }, [])

  const leave = () => {
    if (closed.current) return // the dialog's own `close` event leads back here
    closed.current = true
    withoutRing(() => dialog.current?.close()) // hands the focus back before the dialog leaves the page
    onClose()
  }

  if (!shown.file) return null
  return (
    <dialog
      ref={dialog}
      aria-label={shown.file.name}
      data-viewer
      data-surface="ink"
      data-testid="file-preview"
      onCancel={(event) => {
        event.preventDefault()
        leave()
      }}
      onClose={() => {
        if (!dialog.current?.open) leave() // closed by the browser itself: a second Esc cannot be cancelled
      }}
      className={cn(
        'm-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-ink p-0 text-left text-white outline-none',
        'z-(--z-fullscreen) backdrop:bg-ink motion-safe:animate-fade-in',
      )}
    >
      <div className="flex h-full flex-col">
        <Header {...shown} file={shown.file} className="pt-[calc(0.5rem+var(--safe-top))]">
          <IconButton
            glyph="close"
            variant="ink"
            label={tUi('close')}
            onClick={leave}
            data-stays
            data-testid="file-preview-close"
          />
        </Header>
        <SheetMessages open className="px-4 pb-2" />
        <Stage {...shown} file={shown.file} root={dialog} />
      </div>
    </dialog>
  )
}

/** In its place on the page, with a tab for every file (docs/02 §6.8). */
export function InlineViewer({ testId, className, ...props }: InlineViewerProps) {
  const t = useTranslations('projects.files')
  const { files } = props
  const first = files.find(opensHere) ?? files[0]
  const shown = useFile(props, first?.id ?? '')
  const root = useRef<HTMLElement>(null)
  const file = shown.file ?? first // the one that was open may have left the work since
  if (!file) return null
  return (
    <div className={cn('flex min-h-0 flex-col gap-3', className)}>
      {files.length > 1 && (
        <ChipGroup selection="single" legend={t('title')} className="shrink-0">
          {files.map(({ id, name }) => (
            <Chip
              key={id}
              as="radio"
              name="file-preview"
              value={id}
              label={name}
              checked={id === file.id}
              onChange={() => shown.show(id)}
              data-testid={testId}
              data-id={id}
            />
          ))}
        </ChipGroup>
      )}
      <section
        ref={root}
        aria-label={file.name}
        data-viewer
        data-surface="ink"
        data-testid="file-preview"
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-card bg-ink text-white"
      >
        <Header {...shown} file={file} className="pt-2" />
        {opensHere(file) ? <Stage {...shown} file={file} root={root} /> : <Office {...shown} file={file} />}
      </section>
    </div>
  )
}

type PartProps = Shown & { file: WorkFileItem }

function Header({
  file,
  pictures,
  at,
  saving,
  save,
  className,
  children,
}: PartProps & { className: string; children?: ReactNode }) {
  const t = useTranslations('projects.files')
  return (
    <header className={cn('flex shrink-0 items-center gap-1 pr-2 pb-2 pl-4', className)}>
      {/* min-h: as high as the buttons, which an office file does not have here */}
      <div aria-live="polite" className="flex min-h-11 min-w-0 flex-1 flex-col justify-center">
        <p className="line-clamp-2 text-label wrap-anywhere">{file.name}</p>
        {pictures.length > 1 && at >= 0 && (
          <p className="text-small" data-testid="file-preview-position">
            {t('position', { n: String(at + 1), m: String(pictures.length) })}
          </p>
        )}
      </div>
      {opensHere(file) && (
        <IconButton
          glyph="download"
          variant="ink"
          label={t('downloadNamed', { name: file.name })}
          aria-disabled={saving || undefined}
          onClick={() => save(file.id)}
          data-stays={children ? undefined : true}
          data-testid="file-preview-download"
        />
      )}
      {children}
    </header>
  )
}

/** `root`: where the arrow keys lead from picture to picture */
function Stage({ file, linkTo, ...shown }: PartProps & { root: RefObject<HTMLElement | null> }) {
  return file.kind === 'image' ? (
    <Pictures file={file} linkTo={linkTo} {...shown} />
  ) : (
    <Paper key={file.id} name={file.name} linkTo={linkTo(file.id)} />
  )
}

function Pictures({
  file: { id },
  pictures,
  at,
  alt,
  show,
  linkTo,
  root,
}: PartProps & { root: RefObject<HTMLElement | null> }) {
  const t = useTranslations('projects.files')
  // After the last one comes the first, so no button turns off under the finger
  const step = (by: 1 | -1) => show(pictures[(at + by + pictures.length) % pictures.length]!.id)
  const { zoom, zoomTo, box, picture, handlers } = useZoom(id, step)
  const [ready, setReady] = useState<string | null>(null) // the picture that is on the screen

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    if (zoom > 1 && event.target === box.current) return // there the arrows scroll
    step(event.key === 'ArrowRight' ? 1 : -1)
  })
  useEffect(() => {
    const listening = new AbortController()
    root.current?.addEventListener('keydown', (event) => onKeyDown(event), { signal: listening.signal })
    return () => listening.abort()
  }, [root])

  return (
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
        <Picture key={id} ref={picture} alt={alt ?? ''} zoom={zoom} onReady={() => setReady(id)} linkTo={linkTo(id)} />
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
  )
}

/** Beside the work also a file that can only be saved has a tab. */
function Office({ file: { id }, save, saving }: PartProps) {
  const t = useTranslations('projects.files')
  return (
    <div className="m-auto flex flex-col items-center gap-4 p-6">
      <Art name="document" size={124} />
      <Button
        variant="white"
        size="md"
        icon="download"
        loading={saving}
        onClick={() => save(id)}
        data-testid="file-preview-download"
      >
        {t('download')}
      </Button>
    </div>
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
        {url && (
          <iframe
            src={`${url}#navpanes=0`} // Chrome's column of small pages would take half of the place
            title={name}
            onLoad={() => setShown(true)}
            className="relative size-full border-0"
          />
        )}
      </div>
      {button && <Bar>{button}</Bar>}
    </>
  )
}
