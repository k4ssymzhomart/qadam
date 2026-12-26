import { useFormatter, useTranslations } from 'next-intl'
import type { MouseEvent, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Art } from './art'
import { CARD_LINK } from './card'
import { Glyph } from './glyph'
import { IconButton } from './icon-button'
import { ProgressBar } from './progress-bar'
import { Spinner } from './spinner'
import { Tag } from './tag'
import { VisuallyHidden } from './visually-hidden'

export type FileRowKind = 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'image' | 'link' | 'video' | 'repo'
export type FileRowState = 'queued' | 'uploading' | 'done' | 'error'

type FileRowProps = {
  kind: FileRowKind
  /** The name of the file, or the domain of a link */
  name: string
  /** «2,4 МБ», or the rest of an address */
  meta?: string
  /** A link: the row opens it in a new tab */
  url?: string
  /** `image` only */
  thumbUrl?: string | null
  state?: FileRowState
  /** 0–100 while uploading; left out when nobody can tell */
  progress?: number | null
  /** Instead of «Не загрузилось» */
  error?: string
  /** One more line while the file waits or is on its way */
  note?: string
  /** «Обложка» */
  tag?: string
  /** Something about this file is being saved */
  busy?: boolean
  /** The whole row opens the file; with `download` it is saved instead */
  onOpen?: (event: MouseEvent<HTMLButtonElement>) => void
  download?: boolean
  /** × : take the row away, also while it uploads */
  onRemove?: () => void
  onRetry?: () => void
  /** A `Menu` in place of the × */
  menu?: ReactNode
  /** white on mist pages */
  tone?: 'mist' | 'white'
  as?: 'li' | 'div'
  className?: string
  'data-testid'?: string
  'data-id'?: string
}

/** Fammy file row (docs/02 §5.5.16): a file, or a link, with what happens to it. Its controls are named with the file. */
export function FileRow({
  kind,
  name,
  meta,
  url,
  thumbUrl,
  state = 'done',
  progress,
  error,
  note,
  tag,
  busy = false,
  onOpen,
  download = false,
  onRemove,
  onRetry,
  menu,
  tone = 'mist',
  as: Root = 'li',
  className,
  ...rest
}: FileRowProps) {
  const t = useTranslations('projects.files')
  const tUi = useTranslations('ui')
  const format = useFormatter()
  const underway = state === 'queued' || state === 'uploading'
  const opens = state === 'done' && (url !== undefined || onOpen !== undefined)

  let title: ReactNode = <MiddleCut text={name} />
  if (opens && url !== undefined) {
    title = (
      // A student wrote this address: it gets nothing from us, and search engines do not follow it
      <a href={url} target="_blank" rel="noopener noreferrer nofollow ugc" className={cn('block', CARD_LINK)}>
        {title} <VisuallyHidden>{tUi('newTab')}</VisuallyHidden>
      </a>
    )
  } else if (opens) {
    title = (
      <button
        type="button"
        onClick={onOpen}
        aria-label={t(download ? 'downloadNamed' : 'open', { name })}
        className={cn('block w-full text-start', CARD_LINK)}
      >
        {title}
      </button>
    )
  }

  return (
    <Root
      {...rest}
      data-state={state}
      aria-busy={busy || undefined}
      className={cn(
        '@container relative rounded-field [--card-radius:var(--radius-field)]',
        'has-aria-expanded:z-(--z-popover)', // an open menu lies over the controls of the next rows
        tone === 'white' ? 'bg-white' : 'bg-mist',
        opens && 'transition-colors duration-(--dur-fast) ease-standard',
        opens && (tone === 'white' ? 'hover:inset-ring hover:inset-ring-line' : 'hover:bg-line'),
        className,
      )}
    >
      {/* 14rem: with text at 200 % the words go under the picture and the controls */}
      <div className="flex min-h-16 items-center gap-3 py-2 pr-1.5 pl-3 @max-[14rem]:flex-wrap @max-[14rem]:gap-x-0 @max-[14rem]:pr-3">
        <Leading kind={kind} thumbUrl={thumbUrl} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 @max-[14rem]:order-last @max-[14rem]:basis-full">
          <div className="text-label">{title}</div>
          {state === 'uploading' && (
            <div className="flex min-h-5 items-center gap-2">
              <ProgressBar
                size={4}
                label={t('progress', { name })}
                value={progress ?? undefined}
                indeterminate={progress == null}
                className="min-w-0 flex-1"
              />
              {progress != null && (
                <span aria-hidden="true" className="shrink-0 text-small text-muted tabular-nums">
                  {format.number(progress / 100, { style: 'percent' })}
                </span>
              )}
            </div>
          )}
          {(state === 'queued' || state === 'done') && (meta || tag || state === 'queued') && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-muted">
              <MetaLine parts={[meta, state === 'queued' && t('queued')]} />
              {tag && <Tag label={tag} data-testid="file-tag" />}
            </div>
          )}
          {underway && note && <p className="text-small text-muted">{note}</p>}
          {state === 'error' && (
            <div className="flex flex-wrap items-center gap-x-3">
              <p className="min-w-0 text-small wrap-break-word text-danger-ink">{error ?? t('failed')}</p>
              {onRetry && (
                <button type="button" onClick={onRetry} aria-label={t('retryNamed', { name })} className={RETRY}>
                  {tUi('retry')}
                </button>
              )}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center @max-[14rem]:ml-auto">
          {busy ? (
            <span className="flex size-11 items-center justify-center">
              <Spinner size={20} decorative />
            </span>
          ) : (
            opens && (
              <span className="flex size-8 items-center justify-center text-muted">
                <Glyph name={download ? 'download' : 'external'} size={20} />
              </span>
            )
          )}
          {menu !== undefined && state === 'done' ? (
            <div className="relative z-10 flex">{menu}</div>
          ) : (
            onRemove && (
              <IconButton
                glyph="close"
                label={t(underway ? 'cancelUpload' : 'removeNamed', { name })}
                onClick={onRemove}
                className="z-10"
                data-testid="file-remove"
              />
            )
          )}
        </div>
      </div>
    </Root>
  )
}

const RETRY =
  'inline-flex min-h-11 items-center text-label font-semibold text-violet underline-offset-4 hover:underline focus-visible:underline'

const BADGE = 'flex size-10 shrink-0 items-center justify-center rounded-badge bg-lilac text-violet-press'

function Leading({ kind, thumbUrl }: Pick<FileRowProps, 'kind' | 'thumbUrl'>) {
  if (kind === 'image' && thumbUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- a signed link, or a picture made in this browser
    return <img src={thumbUrl} alt="" loading="lazy" decoding="async" className={cn(BADGE, 'object-cover')} />
  }
  return (
    <span aria-hidden="true" className={BADGE}>
      {kind === 'video' ? (
        <Art name="play" size={28} />
      ) : kind === 'image' ? (
        <Glyph name="camera" size={20} />
      ) : kind === 'link' || kind === 'repo' ? (
        <Glyph name={kind === 'repo' ? 'code' : 'link'} size={20} />
      ) : (
        <span className="text-small-strong">{kind.toUpperCase()}</span>
      )}
    </span>
  )
}

const MetaLine = ({ parts }: { parts: (string | false | undefined)[] }) => {
  const text = parts.filter(Boolean).join(' · ')
  return text && <span className="min-w-0 truncate">{text}</span>
}

const TAIL = 8
/** «Большой отчёт о ка…(1).pdf»: the end stays, so that the type and the number of a copy can be read. */
function MiddleCut({ text }: { text: string }) {
  const letters = [...text]
  if (letters.length <= TAIL + 4) return <span className="block truncate">{text}</span>
  return (
    <>
      <span aria-hidden="true" title={text} className="flex">
        {/* `truncate`, but with the space at the end of this half */}
        <span className="overflow-hidden text-ellipsis whitespace-pre">{letters.slice(0, -TAIL).join('')}</span>
        <span className="shrink-0 whitespace-pre">{letters.slice(-TAIL).join('')}</span>
      </span>
      <VisuallyHidden>{text}</VisuallyHidden>
    </>
  )
}
