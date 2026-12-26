'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useEffectEvent, useState, type ComponentType, type MouseEvent } from 'react'
import { FileRow } from '@/components/ui/file-row'
import { useToast } from '@/components/ui/toast'
import type { WorkFileItem } from '@/features/works/types'
import { useAct } from '@/lib/use-act'
import type { ViewerProps } from './file-viewer'
import { saveFile } from './save-file'

let viewer: ComponentType<ViewerProps> | null = null
/** The viewer comes with the first file somebody opens. */
const loadViewer = async () => (viewer ??= (await import('./file-viewer')).FileViewer)

export type FilePreviewProps = ViewerProps & { open: boolean }

/** A PDF or a picture of a work over the whole screen; `startId` is one of the `files` that `opensHere`. */
export function FilePreview({ open, ...props }: FilePreviewProps) {
  const t = useTranslations('errors')
  const toast = useToast()
  const [Viewer, setViewer] = useState(() => viewer)

  const giveUp = useEffectEvent(() => {
    toast.show({ message: t('generic'), tone: 'error' })
    props.onClose()
  })
  useEffect(() => {
    if (!open) return
    loadViewer().then(
      (loaded) => setViewer(() => loaded),
      () => giveUp(),
    )
  }, [open])

  return open && Viewer ? <Viewer {...props} /> : null
}

/** What the preview can show. The office files are only saved: their viewers on the web would get a link to them (N9). */
export const opensHere = ({ kind }: Pick<WorkFileItem, 'kind'>) => kind === 'pdf' || kind === 'image'

type Files = Pick<ViewerProps, 'files' | 'getUrl' | 'imageAlt'>

/** What a tap on a row does. Render `preview` once next to the rows; the file that is on its way `isOpening`. */
export function useOpenFile({ files, getUrl, imageAlt }: Files) {
  const [startId, setStartId] = useState<string | null>(null)
  const [asked, setAsked] = useState<string | null>(null)
  const [pending, act] = useAct()

  const open = (file: WorkFileItem) => (event: MouseEvent<HTMLElement>) => {
    // Safari does not do it, and then the preview has nothing to give the focus back to
    event.currentTarget.focus({ preventScroll: true })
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
