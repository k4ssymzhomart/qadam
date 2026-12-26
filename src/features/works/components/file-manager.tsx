'use client'
import { useLocale, useTranslations } from 'next-intl'
import {
  useEffect,
  useEffectEvent,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
  type Ref,
} from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { FileDrop } from '@/components/ui/file-drop'
import { FileRow } from '@/components/ui/file-row'
import { FormSheet } from '@/components/ui/form-sheet'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, type MenuItem } from '@/components/ui/menu'
import { TextField } from '@/components/ui/text-field'
import { useToast } from '@/components/ui/toast'
import { opensHere, useOpenFile } from '@/components/works/file-preview'
import { LinkRow } from '@/components/works/link-row'
import { FILE_MAX_BYTES } from '@/config/limits'
import { useMessage } from '@/i18n/use-message'
import type { AppError } from '@/lib/errors'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import {
  coverWithout,
  createFileQueue,
  filesOf,
  isBusy,
  type CoverFate,
  type FileItem,
  type RefusedFile,
} from '../file-queue'
import { FILE_ACCEPT } from '../files'
import { addWorkLink } from '../links'
import type { EditableFile, WorkLink } from '../types'
import { useHeldArt } from './use-held-art'
import { useRowFocus } from './use-row-focus'

const MB = 1024 * 1024
/** From here on somebody with a slow connection should know that it takes a while. */
const BIG_FILE = 6 * MB
const WRONG_LINK = {
  https: 'projects.builder.linkHttps',
  max: 'projects.builder.linksMax',
  duplicate: 'projects.builder.linkDuplicate',
} as const

export type FilesChange = { files: EditableFile[]; hasCover: boolean; usedBytes: number; busy: boolean }
export type FileManagerHandle = {
  /**
   * For «Далее» and «Отправить»: a link that is typed but not added yet is added now. Answers all links, or null when the
   * text is no link; then the field says so and has the focus.
   */
  takeLink: () => WorkLink[] | null
  /** Why it has answered null, for a page that lists all its mistakes. The field is `<id>-link`. */
  wrongLink: () => string | null
  /** A file is not in the work, although nothing is on its way any more */
  failed: () => boolean
}
type FileManagerProps = {
  /** Whoever has the page open: for nobody else the files are saved */
  viewerId: string
  workId: string | null
  /** Saves the draft first and answers its id; null when that failed, and the caller has said why */
  ensureWork: () => Promise<string | null>
  /** `files`, `hasCover` and `usedBytes` are what the list starts with; `onChange` tells what they are now */
  files: EditableFile[]
  hasCover: boolean
  usedBytes: number
  links: WorkLink[]
  onLinksChange: (links: WorkLink[]) => void
  /** Pictures can become the cover */
  coverable?: boolean
  readOnly?: boolean
  /** e.g. nothing was added */
  error?: string
  onChange?: (state: FilesChange) => void
  /** Of the button «Выбрать файлы», for an `ErrorSummary`; the field of the link gets one from it */
  id?: string
  ref?: Ref<FileManagerHandle>
}

/**
 * The files and links of a work (P4-S2). Everything about a file is saved at once; the links belong to the draft of the
 * page. Taking this off the page gives up what is still on its way, so ask first while `busy`.
 */
export function FileManager({
  viewerId,
  workId,
  ensureWork,
  files,
  hasCover,
  usedBytes,
  links,
  onLinksChange,
  coverable = true,
  readOnly = false,
  error,
  onChange,
  id,
  ref,
}: FileManagerProps) {
  const t = useTranslations('projects')
  const tUi = useTranslations('ui')
  const message = useMessage()
  const toast = useToast()
  const sizeLabel = useSizeLabel()
  const refusals = useRefusals()

  const [queue] = useState(() => createFileQueue({ viewerId, workId, files, hasCover, usedBytes }))
  const state = useSyncExternalStore(queue.subscribe, queue.getSnapshot, queue.getSnapshot)
  const { items } = state
  const done = filesOf(state)

  const [news, setNews] = useState<{ n: number; text: string }[]>([])
  const say = (text: string) => setNews((all) => [...all, { n: (all.at(-1)?.n ?? 0) + 1, text }].slice(-5))

  useEffect(() =>
    queue.connect(
      {
        ensureWork,
        sizeLabel,
        onSettled: ({ state, name }) =>
          say(state === 'done' ? t('files.uploaded', { name }) : t('files.failedName', { name })),
        onError: ({ key, values }) => void toast.show({ message: message(key, values), tone: 'error' }),
      },
      workId,
    ),
  )
  useEffect(() => () => queue.close(), [queue])
  useEffect(() => {
    // Now, while somebody is looking for a photo: later it would have to wait for the code that makes it smaller
    if (!readOnly) import('compressorjs').catch(() => {})
  }, [readOnly])

  const now: FilesChange = {
    files: done,
    hasCover: state.hasCover,
    usedBytes: state.usedBytes,
    busy: isBusy(state),
  }
  const failed = items.some((item) => item.state === 'error')
  // The page does not want to know every per cent, but that a file which did not arrive was given up
  const report = JSON.stringify([now, failed])
  const told = useRef(report)
  const tell = useEffectEvent(() => onChange?.(now))
  useEffect(() => {
    if (told.current === report) return
    told.current = report
    tell()
  }, [report])

  // Files ------------------------------------------------------------------------------------------------------------

  const autoId = useId()
  const chooseId = id ?? autoId
  const rows = useRowFocus<HTMLUListElement>(chooseId)
  const [pending, act] = useAct()
  const { open, isOpening, preview } = useOpenFile({ files: done, getUrl: queue.getUrl })
  const renaming = useSheet<FileItem>()
  const removing = useSheet<{ item: FileItem; cover: CoverFate }>()
  useHeldArt('trash')

  const add = (picked: File[]) => {
    const n = queue.add(picked)
    if (n > 0) say(t('files.added', { n: String(n) }))
  }
  const move = (item: FileItem, by: -1 | 1) =>
    act(() => {
      const place = items.indexOf(item) + 1 + by
      say(t('files.place', { name: item.name, n: String(place), m: String(items.length) }))
      return queue.move(item.key, by)
    })
  const setCover = (item: FileItem) => act(() => queue.setCover(item.key), { done: t('files.coverSet') })
  const removeCover = () => act(queue.removeCover, { done: t('files.coverRemoved') })

  const menuOf = (item: FileItem, i: number): MenuItem[] => {
    const isCover = state.coverOf === item.key
    const entries: (MenuItem | false)[] = [
      { key: 'rename', label: t('builder.rename'), onSelect: () => renaming.show(item), testId: 'file-rename' },
      i > 0 && { key: 'up', label: t('builder.moveUp'), onSelect: () => move(item, -1), testId: 'file-up' },
      i < items.length - 1 && {
        key: 'down',
        label: t('builder.moveDown'),
        onSelect: () => move(item, 1),
        testId: 'file-down',
      },
      coverable &&
        item.kind === 'image' &&
        !state.savingCover && {
          key: 'cover',
          label: isCover ? t('builder.removeCover') : t('builder.setCover'),
          onSelect: () => (isCover ? removeCover() : setCover(item)),
          testId: 'file-cover',
        },
      {
        key: 'delete',
        label: t('builder.removeFile'),
        onSelect: () => removing.show({ item, cover: coverWithout(state, item) }),
        testId: 'file-delete',
      },
    ]
    return entries.filter((entry) => entry !== false)
  }

  const noteOf = ({ state, preparing, sizeBytes }: FileItem) => {
    if (sizeBytes > BIG_FILE) return t('builder.bigFile')
    return state === 'uploading' && preparing ? t('files.preparing') : undefined
  }

  // Links ------------------------------------------------------------------------------------------------------------

  const field = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState('')
  const [wrong, setWrong] = useState<string>()
  const addLink = (): WorkLink[] | null => {
    const result = addWorkLink(links, typed)
    if (!result.ok) {
      setWrong(message(WRONG_LINK[result.reason]))
      field.current?.focus()
      return null
    }
    setTyped('')
    say(t('files.linkAdded', { name: result.links.at(-1)!.label }))
    onLinksChange(result.links)
    return result.links
  }
  const removeLink = (link: WorkLink) => {
    say(t('files.linkRemoved'))
    onLinksChange(links.filter((one) => one !== link))
  }
  useImperativeHandle(ref, () => ({
    takeLink: () => (typed.trim() ? addLink() : links),
    wrongLink: () => {
      const result = addWorkLink(links, typed)
      return typed.trim() && !result.ok ? WRONG_LINK[result.reason] : null
    },
    // Asked right after an upload has ended, when this page may not be rendered yet
    failed: () => queue.getSnapshot().items.some((item) => item.state === 'error'),
  }))

  return (
    <div className="flex flex-col gap-3">
      {!readOnly && (
        <FileDrop
          id={chooseId}
          accept={FILE_ACCEPT}
          maxSizeMb={FILE_MAX_BYTES / MB}
          onFiles={add}
          onAddLink={() => field.current?.focus()}
          refused={refusals(state.refused)}
          error={error}
          testId="builder-file-input"
        />
      )}
      {items.length + links.length > 0 && (
        <ul {...rows} aria-label={t('files.list')} className="flex flex-col gap-2">
          {items.map((item, i) => (
            <FileRow
              key={item.key}
              kind={item.kind}
              name={item.name}
              meta={item.sizeLabel}
              thumbUrl={item.thumbUrl}
              state={item.state}
              progress={item.progress}
              note={noteOf(item)}
              error={item.error ? message(item.error.key, item.error.values) : undefined}
              tag={state.coverOf === item.key ? t('files.cover') : undefined}
              busy={isOpening(item.id) || (state.savingCover && state.coverOf === item.key)}
              onOpen={() => item.id && open({ ...item, id: item.id, position: i + 1 })()}
              download={!opensHere(item)}
              onRemove={readOnly ? undefined : () => queue.cancel(item.key)}
              onRetry={() => act(() => queue.retry(item.key))}
              menu={
                readOnly ? undefined : (
                  <Menu
                    label={tUi('actionsFor', { name: shortened(item.name) })}
                    items={menuOf(item, i)}
                    trigger={(props) => (
                      <IconButton
                        {...props}
                        glyph="more"
                        label={tUi('actionsFor', { name: item.name })}
                        data-testid="file-menu"
                      />
                    )}
                  />
                )
              }
              data-testid="file-row"
              data-id={item.id ?? item.key}
            />
          ))}
          {links.map((link) => (
            <LinkRow key={link.url} link={link} onRemove={readOnly ? undefined : () => removeLink(link)} />
          ))}
        </ul>
      )}
      {!readOnly && state.hasCover && !state.coverOf && (
        <div className="flex flex-wrap items-center gap-x-1 text-label text-muted" data-testid="file-has-cover">
          <p>{t('files.hasCover')}</p>
          <Button
            variant="ghost"
            size="md"
            onClick={() => {
              void removeCover()
              document.getElementById(chooseId)?.focus() // this line is gone at once
            }}
          >
            {t('builder.removeCover')}
          </Button>
        </div>
      )}
      {!readOnly && (
        <div className="flex flex-col gap-3">
          <TextField
            ref={field}
            id={id && `${id}-link`}
            label={t('builder.linkLabel')}
            type="url"
            autoComplete="off"
            enterKeyHint="done"
            value={typed}
            error={wrong}
            onChange={(event) => {
              setTyped(event.target.value)
              setWrong(undefined)
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
              event.preventDefault() // the page around it may be a form
              addLink()
            }}
            data-testid="builder-link-input"
          />
          <Button variant="soft" size="md" onClick={addLink} className="self-start" data-testid="builder-link-add">
            {t('files.addLink')}
          </Button>
        </div>
      )}
      <div aria-live="polite" className="sr-only" data-testid="file-news">
        {news.map(({ n, text }) => (
          <p key={n}>{text}</p>
        ))}
      </div>
      {preview}
      {renaming.value && (
        <RenameSheet
          {...renaming.sheet}
          name={renaming.value.name}
          pending={pending}
          onSave={(name, onError) =>
            act(() => queue.rename(renaming.value!.key, name), { done: tUi('saved'), onOk: renaming.close, onError })
          }
        />
      )}
      {removing.value && (
        <RemoveSheet
          {...removing.sheet}
          name={removing.value.item.name}
          cover={removing.value.cover}
          onConfirm={(withCover) =>
            act(() => queue.remove(removing.value!.item.key, withCover), {
              done: t('files.removed'),
              onOk: removing.close,
              onError: ({ key }) => {
                if (key === 'projects.files.coverLeft') removing.close() // the file is gone: what is left is on the page
              },
            })
          }
        />
      )}
    </div>
  )
}

/** For the title of a sheet, which 200 letters would fill */
const shortened = (name: string) => {
  const letters = [...name]
  return letters.length > 40 ? `${letters.slice(0, 26).join('')}…${letters.slice(-12).join('')}` : name
}

type RenameSheetProps = SheetState & {
  name: string
  pending: boolean
  onSave: (name: string, onError: (error: AppError, text: string) => boolean) => unknown
}
/** The end of the name stays: it says what is stored. */
function RenameSheet({ name, pending, onSave, ...sheet }: RenameSheetProps) {
  const t = useTranslations('projects')
  const ext = /\.[^.]+$/.exec(name)?.[0] ?? ''
  const [typed, setTyped] = useState(name.slice(0, name.length - ext.length))
  const [error, setError] = useState<string>()
  return createPortal(
    // In <body>, and its submit goes no further: a page may have this list in a form of its own
    <div className="contents" onSubmit={(event) => event.stopPropagation()}>
      <FormSheet
        {...sheet}
        title={t('files.renameTitle')}
        submitLabel={t('save')}
        pending={pending}
        submitTestId="file-rename-save"
        onSubmit={() =>
          onSave(typed, ({ field }, text) => {
            setError(field && text)
            return field !== undefined
          })
        }
      >
        <TextField
          label={t('files.nameLabel')}
          autoComplete="off"
          value={typed}
          suffix={ext}
          error={error}
          onChange={(event) => {
            setTyped(event.target.value)
            setError(undefined)
          }}
          data-testid="file-rename-input"
        />
      </FormSheet>
    </div>,
    document.body,
  )
}

type RemoveSheetProps = SheetState & {
  name: string
  cover: CoverFate
  onConfirm: (withCover: boolean) => unknown
}
/** Deletes for good, so it says too what becomes of the cover: other pages show it, this one does not. */
function RemoveSheet({ name, cover, onConfirm, ...sheet }: RemoveSheetProps) {
  const t = useTranslations('projects')
  const [coverToo, setCoverToo] = useState(false)
  return createPortal(
    // In <body>: Enter in the checkbox would send a form around this list
    <ConfirmSheet
      {...sheet}
      art="trash"
      title={t('files.removeTitle')}
      body={
        <>
          <span className="wrap-anywhere">
            {cover === 'goes' ? t('files.removeWithCover', { name }) : t('files.removeBody', { name })}
          </span>
          {cover === 'asks' && (
            <>
              {' '}
              {t('files.coverStays')}
              <Checkbox
                label={t('files.coverToo')}
                checked={coverToo}
                onChange={(event) => setCoverToo(event.target.checked)}
                className="mt-2"
                data-testid="file-delete-cover"
              />
            </>
          )}
        </>
      }
      confirmLabel={t('builder.removeFile')}
      onConfirm={() => onConfirm(cover === 'goes' || coverToo)}
    />,
    document.body,
  )
}

/** «2,4 МБ», as `formatFileSize` writes it on the server. Not with `Intl` in a browser: Chrome has no Kazakh. */
function useSizeLabel() {
  const t = useTranslations('projects.files')
  const comma = useLocale() !== 'en'
  return (bytes: number) => {
    const mb = bytes / MB
    if (mb < 0.1) return t('sizeKb', { n: String(Math.max(1, Math.round(bytes / 1024))) })
    const n = String(Math.round(mb * 10) / 10)
    return t('sizeMb', { n: comma ? n.replace('.', ',') : n })
  }
}

/** What stands under the button for files that were not taken: each with its reason, a full list only once */
function useRefusals() {
  const t = useTranslations('projects')
  const tErrors = useTranslations('errors')
  return (refused: readonly RefusedFile[]) => {
    const first = (reason: RefusedFile['reason']) => refused.find((file) => file.reason === reason)
    const full = [
      { file: first('count'), text: tErrors('too_many_files') },
      { file: first('quota'), text: tErrors('storage_quota_exceeded') },
    ]
    return [
      ...refused.flatMap(({ key, name, reason, ext, maxMb, video }) => {
        if (reason === 'count' || reason === 'quota') return []
        const WHY = {
          type: t('builder.reason.type', { ext }),
          size: t('builder.reason.size', { n: String(maxMb) }),
          heic: t('builder.reason.heic'),
          decode: t('builder.reason.decode'),
          empty: t('builder.reason.empty'),
        }
        const hint = video ? t('files.videoHint') : reason === 'size' ? t('files.hintSize') : null
        const text = t('fileRejected', { reason: WHY[reason] })
        return { key, name, text: hint ? `${text}. ${hint}` : text }
      }),
      ...full.flatMap(({ file, text }) => (file ? { key: file.key, text } : [])),
    ]
  }
}
