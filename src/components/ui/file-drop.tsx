'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState, type DragEvent } from 'react'
import { cn } from '@/lib/cn'
import { Art } from './art'
import { Button } from './button'
import { Glyph } from './glyph'

type FileDropProps = {
  /** For `<input accept>`: the browser only suggests, so check what comes */
  accept: string
  /** For the line about the types */
  maxSizeMb: number
  multiple?: boolean
  onFiles: (files: File[]) => void
  /** «Добавить ссылку»: lead to the field for it */
  onAddLink?: () => void
  /** What was not taken: files by `name`, with the reason. A new `key` is read out, also when the text is the same. */
  refused?: { key: string; name?: string; text: string }[]
  /** What is wrong with the field itself, e.g. nothing was added */
  error?: string
  /** Of the visible button: an `ErrorSummary` leads there */
  id?: string
  className?: string
  /** data-testid of the file input */
  testId?: string
}

const hasFiles = (transfer: DataTransfer | null) => transfer?.types.includes('Files') === true

/** Fammy file drop (docs/02 §5.5.15): a button for the picker, and on a computer a place to drop files. */
export function FileDrop({
  accept,
  maxSizeMb,
  multiple = true,
  onFiles,
  onAddLink,
  refused = [],
  error,
  id,
  className,
  testId,
}: FileDropProps) {
  const t = useTranslations('projects.files')
  const errorId = useId()
  const card = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  // A file dropped next to the card would open in place of the page, and everything typed would be gone
  useEffect(() => {
    const onDragOver = (event: globalThis.DragEvent) => {
      if (!hasFiles(event.dataTransfer)) return
      event.preventDefault()
      if (!card.current?.contains(event.target as Node)) event.dataTransfer!.dropEffect = 'none'
    }
    window.addEventListener('dragover', onDragOver)
    return () => window.removeEventListener('dragover', onDragOver)
  }, [])

  const take = (files: FileList | null) => {
    const list = [...(files ?? [])].slice(0, multiple ? undefined : 1)
    if (list.length > 0) onFiles(list)
  }
  const onDrag = (event: DragEvent) => {
    if (hasFiles(event.dataTransfer)) setOver(true)
  }

  return (
    <div className={cn('@container', className)}>
      <div
        ref={card}
        onDragEnter={onDrag}
        onDragOver={onDrag}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
        }}
        onDrop={(event) => {
          if (!hasFiles(event.dataTransfer)) return
          event.preventDefault()
          setOver(false)
          take(event.dataTransfer.files)
        }}
        data-over={over || undefined}
        className="relative flex flex-col items-center rounded-card bg-lilac p-6 text-center @max-[14rem]:px-2"
      >
        <Art name="document" size={64} />
        <p className="mt-2 text-body-strong">{t('add')}</p>
        <p className="mt-1 text-small text-balance text-muted">{t('types', { n: maxSizeMb })}</p>
        <div className="mt-4 flex max-w-full flex-wrap items-center justify-center gap-2">
          <Button
            id={id}
            variant="white"
            size="md"
            onClick={() => input.current?.click()}
            className="hover:bg-lilac-2 active:bg-lilac-2" // its own lilac would be the card's
            data-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
          >
            {t('choose')}
          </Button>
          {onAddLink && (
            <Button variant="ghost" size="md" onClick={onAddLink}>
              {t('addLink')}
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          hidden
          accept={accept}
          multiple={multiple}
          onChange={(event) => {
            take(event.target.files)
            event.target.value = '' // the same file can be picked again
          }}
          data-testid={testId}
        />
        {over && (
          <p
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center rounded-card bg-lilac-2 p-6 text-body-strong inset-ring-2 inset-ring-violet"
          >
            {t('drop')}
          </p>
        )}
      </div>
      {error && (
        <p id={errorId} className={MESSAGE}>
          <Glyph name="alert" size={16} className="mt-px shrink-0 text-danger" />
          <span>{error}</span>
        </p>
      )}
      <div role="alert" aria-atomic="false">
        {refused.map(({ key, name, text }) => (
          <div key={key} className={MESSAGE} data-testid="file-refused">
            <Glyph name="alert" size={16} className="mt-px shrink-0 text-danger" />
            <div className="min-w-0">
              {name && <p className="truncate font-semibold">{name}</p>}
              <p>{text}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** As under a `TextField` */
const MESSAGE = 'mt-1.5 flex items-start gap-1.5 text-small text-danger-ink'
