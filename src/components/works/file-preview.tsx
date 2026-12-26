'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useEffectEvent, useState } from 'react'
import { FileRow } from '@/components/ui/file-row'
import { useToast } from '@/components/ui/toast'
import type { WorkFileItem } from '@/features/works/types'
import { cn } from '@/lib/cn'
import { useAct } from '@/lib/use-act'
import { useDesktop } from '@/lib/use-desktop'
import type { InlineViewerProps, ViewerProps } from './file-viewer'
import { opensHere } from './opens-here'
import { saveFile } from './save-file'
import { Waiting } from './viewer-waiting'

export { opensHere }

type Viewers = typeof import('./file-viewer')
let viewers: Viewers | null = null
/** The viewer comes with the first file somebody opens. */
const loadViewer = async () => (viewers ??= await import('./file-viewer'))

type FullProps = ViewerProps & { open: boolean }
export type FilePreviewProps = (FullProps & { variant?: 'full' }) | (InlineViewerProps & { variant: 'inline' })

/**
 * The files of a work. `full`: a PDF or a picture over the whole screen; `startId` is one of the `files` that `opensHere`.
 * `inline`: from 1200 px, in its place beside the work, with a tab for every file; its size comes with `className`.
 */
export function FilePreview({ variant, ...props }: FilePreviewProps) {
  return variant === 'inline' ? (
    <InlinePreview {...(props as InlineViewerProps)} />
  ) : (
    <FullPreview {...(props as FullProps)} />
  )
}

function FullPreview({ open, ...props }: FullProps) {
  const t = useTranslations('errors')
  const toast = useToast()
  const [viewer, setViewer] = useState(viewers)

  const giveUp = useEffectEvent(() => {
    toast.show({ message: t('generic'), tone: 'error' })
    props.onClose()
  })
  useEffect(() => {
    if (!open) return
    loadViewer().then(setViewer, () => giveUp())
  }, [open])

  return open && viewer ? <viewer.FileViewer {...props} /> : null
}

function InlinePreview({ className, ...props }: InlineViewerProps) {
  const desktop = useDesktop() // on a phone it would load the files although nobody sees it
  const [viewer, setViewer] = useState(viewers)
  const [failed, setFailed] = useState(false)
  const load = useEffectEvent(() => loadViewer().then(setViewer, () => setFailed(true)))
  useEffect(() => {
    if (desktop && !failed) void load()
  }, [desktop, failed])

  if (props.files.length === 0) return null
  const place = cn('max-lg:hidden', className)
  if (desktop && viewer) return <viewer.InlineViewer {...props} className={place} />
  return (
    <div data-surface="ink" className={cn('flex rounded-card bg-ink text-white', place)}>
      <Waiting failed={failed} onRetry={() => setFailed(false)} />
    </div>
  )
}

type Files = Pick<ViewerProps, 'files' | 'getUrl' | 'imageAlt'>

/** What a tap on a row does. Render `preview` once next to the rows; the file that is on its way `isOpening`. */
export function useOpenFile({ files, getUrl, imageAlt }: Files) {
  const [startId, setStartId] = useState<string | null>(null)
  const [asked, setAsked] = useState<string | null>(null)
  const [pending, act] = useAct()

  const open = (file: WorkFileItem) => () => {
    setAsked(file.id)
    if (!opensHere(file)) return act(() => getUrl(file.id, true), { onOk: ({ url }) => saveFile(url) })
    return act(async () => ({ ok: true, data: await loadViewer() }), { onOk: () => setStartId(file.id) })
  }
  return {
    open,
    isOpening: (id: string | null) => pending && id !== null && id === asked,
    preview: (
      <FilePreview
        open={startId !== null}
        startId={startId ?? ''}
        files={files}
        getUrl={getUrl}
        imageAlt={imageAlt}
        onClose={() => setStartId(null)}
      />
    ),
  }
}

type WorkFilesProps = Files & {
  /** data-testid of a row: `work-file-row`, `public-work-file` */
  testId: string
  className?: string
}

/** The files on the page of a work: a PDF or a picture opens in the preview, everything else is saved. */
export function WorkFiles({ testId, className, ...props }: WorkFilesProps) {
  const t = useTranslations('projects.files')
  const { open, isOpening, preview } = useOpenFile(props)
  return (
    <div className={className}>
      <ul aria-label={t('title')} className="flex flex-col gap-2">
        {props.files.map((file) => (
          <FileRow
            key={file.id}
            kind={file.kind}
            name={file.name}
            meta={file.sizeLabel}
            thumbUrl={file.thumbUrl}
            onOpen={open(file)}
            download={!opensHere(file)}
            busy={isOpening(file.id)}
            data-testid={testId}
            data-id={file.id}
          />
        ))}
      </ul>
      {preview}
    </div>
  )
}
