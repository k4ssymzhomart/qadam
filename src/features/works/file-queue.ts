'use client'
// The files of one work while somebody edits them: two uploads run at once, the others wait. This is no React state, because
// an upload goes on between two renders; `FileManager` shows what `getSnapshot` says.
import { BYTES_PER_STUDENT, COVER_MAX_SIDE, FILE_MAX_BYTES, FILES_PER_WORK } from '@/config/limits'
import type { ActionResult, AppError } from '@/lib/errors'
import {
  attachWorkFile,
  getWorkFileUrl,
  removeWorkFile,
  renameWorkFile,
  reorderWorkFiles,
  setWorkCover,
} from './actions'
import { compressImage, PhotoError } from './compress'
import { buildStoragePath, fileKind, sanitizeFileName, validateFile, type WorkMime } from './files'
import type { EditableFile } from './types'
import { findUploaded, removeFromWork, uploadToWork } from './upload'
import { whileSignedIn } from './while-signed-in'

const PARALLEL = 2
const THUMB_SIDE = 160

type Facts = Pick<EditableFile, 'name' | 'kind' | 'sizeBytes' | 'sizeLabel' | 'thumbUrl'>
export type FileItem = Facts & {
  /** The same from the pick to the end, also after the database has given the file its own id */
  key: string
  /** null until the file is in the work */
  id: string | null
  state: 'queued' | 'uploading' | 'done' | 'error'
  /** A photo that is not smaller yet: nobody knows its size */
  preparing: boolean
  /** null while nobody can tell */
  progress: number | null
  /** What the database said to a file in `error`; null when nobody knows more than that it failed */
  error: AppError | null
}
export type RefusedFile = {
  key: string
  name: string
  reason: 'type' | 'size' | 'heic' | 'empty' | 'decode' | 'count' | 'quota'
  /** For people: «MOV» */
  ext: string
  maxMb: number
  video: boolean
}
export type FilesState = {
  items: readonly FileItem[]
  /** What was picked last and will not come into the work */
  refused: readonly RefusedFile[]
  /** Of the student, in all works */
  usedBytes: number
  hasCover: boolean
  /** `key` of the file the cover was made from; null when that was before this visit */
  coverOf: string | null
  savingCover: boolean
}

type Start = {
  /** Whoever has the page open */
  viewerId: string
  workId: string | null
  files: readonly EditableFile[]
  hasCover: boolean
  usedBytes: number
}
type Handlers = {
  /** Saves the draft and answers its id; null when that failed, and the caller has said why */
  ensureWork: () => Promise<string | null>
  sizeLabel: (bytes: number) => string
  /** An upload has ended, well or badly */
  onSettled: (item: FileItem) => void
  /** Something went wrong that nobody is waiting for */
  onError: (error: AppError) => void
}

/** What only the upload needs */
type Job = {
  /** As it was picked: «Схема.png», also when the work gets «Схема.jpg» */
  name: string
  file: Blob
  mime: WorkMime
  /** `sort_order`: files finish in any order and stand in the order in which they were picked */
  order: number
  /** What is sent; a photo gets it when it was made smaller. It stays afterwards: the cover is made from it. */
  blob: Blob | null
  /** An object that the last attempt may have left behind */
  path: string | null
  stop: AbortController | null
  /** The row as it was when it was cancelled */
  cancelled: FileItem | null
}
type Outcome = { id: string } | { refused: Partial<RefusedFile> } | { error: AppError | null }

/** What another try does not help against */
const reasonKey = (reason: string): string | null => {
  if (reason === 'signed_out') return 'projects.builder.signedOut'
  return reason === 'forbidden' ? 'errors.forbidden' : null
}
const FAILED: Outcome = { error: null }
const DONE: ActionResult = { ok: true, data: undefined }
const SETTLED = { state: 'done', preparing: false, progress: null, error: null } as const
const NOBODY: Handlers = { ensureWork: async () => null, sizeLabel: String, onSettled: () => {}, onError: () => {} }

const facts = ({ name, kind, sizeBytes, sizeLabel, thumbUrl }: Facts): Facts => ({
  name,
  kind,
  sizeBytes,
  sizeLabel,
  thumbUrl,
})
let made = 0
const newKey = () => `new-${++made}`

const refusal = (name: string, more: Partial<RefusedFile>): RefusedFile => ({
  key: newKey(),
  name,
  reason: 'type',
  ext: '',
  maxMb: 0,
  video: false,
  ...more,
})
const underway = ({ state }: FileItem) => state === 'queued' || state === 'uploading'

/** It goes along · somebody has to say · null: it stays, or there is none */
export type CoverFate = 'goes' | 'asks' | null
/**
 * What becomes of the cover when this file is deleted. It is a picture of its own, and from which photo it was made is
 * known during that visit only. After that it goes with the last photo; while there are others, it is a question.
 */
export function coverWithout({ items, hasCover, coverOf }: FilesState, { key, kind }: FileItem): CoverFate {
  if (!hasCover || kind !== 'image' || (coverOf && coverOf !== key)) return null
  const others = items.some((item) => item.key !== key && item.id && item.kind === 'image')
  return others && !coverOf ? 'asks' : 'goes'
}

export function createFileQueue(start: Start) {
  let state: FilesState = {
    items: start.files.map((file) => ({ ...facts(file), ...SETTLED, key: file.id, id: file.id })),
    refused: [],
    usedBytes: start.usedBytes,
    hasCover: start.hasCover,
    coverOf: null,
    savingCover: false,
  }
  let handlers = NOBODY
  const { viewerId } = start
  let workId = start.workId
  const jobs = new Map<string, Job>()

  const listeners = new Set<() => void>()
  const set = (change: Partial<FilesState>) => {
    state = { ...state, ...change }
    listeners.forEach((listener) => listener())
  }
  const find = (key: string) => state.items.find((item) => item.key === key)
  const patch = (key: string, change: Partial<FileItem>) =>
    set({ items: state.items.map((item) => (item.key === key ? { ...item, ...change } : item)) })
  const drop = (key: string) => {
    const thumbUrl = find(key)?.thumbUrl
    if (thumbUrl?.startsWith('blob:')) URL.revokeObjectURL(thumbUrl)
    set({
      items: state.items.filter((item) => item.key !== key),
      coverOf: state.coverOf === key ? null : state.coverOf,
    })
  }

  /** An answer that got lost on the way is a refusal without a reason. */
  async function ask(action: () => Promise<ActionResult>): Promise<ActionResult> {
    try {
      return await whileSignedIn(viewerId, action)
    } catch {
      return { ok: false, error: { key: 'errors.generic' } }
    }
  }

  // The limits. The database has the last word (`work_files_before_insert`); this spares people an upload for nothing.
  const taken = () => state.items.filter((item) => item.state !== 'error').length
  const onTheWay = (except?: string) =>
    state.items
      .filter((item) => underway(item) && item.key !== except)
      .reduce((sum, item) => sum + (jobs.get(item.key)?.blob?.size ?? 0), 0)

  let asking: Promise<string | null> | null = null
  /** The first file needs a draft to belong to. Several files ask at once and get one answer. */
  async function theWork(): Promise<string | null> {
    if (workId) return workId
    asking ??= handlers
      .ensureWork()
      .catch(() => null)
      .finally(() => (asking = null))
    const id = await asking
    workId ??= id
    return id
  }

  // Uploading ------------------------------------------------------------------------------------------------------

  let nextOrder = start.files.length + 1

  /** Takes what can be taken; the rest stands in `refused`, each file with its reason. */
  function add(files: readonly File[]) {
    const items: FileItem[] = []
    const refused: RefusedFile[] = []
    let places = FILES_PER_WORK - taken()
    let room = BYTES_PER_STUDENT - state.usedBytes - onTheWay()
    for (const file of files) {
      const verdict = validateFile(file)
      if (!verdict.ok) {
        const { reason, ext, maxMb } = verdict
        refused.push(refusal(file.name, { reason, ext, maxMb, video: file.type.startsWith('video/') }))
        continue
      }
      const { mime, ext, image } = verdict
      if (places < 1) {
        refused.push(refusal(file.name, { reason: 'count' }))
        continue
      }
      // A photo is measured when it has become smaller
      if (!image && file.size > room) {
        refused.push(refusal(file.name, { reason: 'quota' }))
        continue
      }
      places -= 1
      if (!image) room -= file.size
      const key = newKey()
      jobs.set(key, {
        name: file.name,
        file: new Blob([file], { type: mime }), // the browser may not know the type, and the encoder wants one
        mime: image ? 'image/jpeg' : mime,
        order: nextOrder++,
        blob: image ? null : file,
        path: null,
        stop: null,
        cancelled: null,
      })
      items.push({
        key,
        id: null,
        name: sanitizeFileName(file.name, image ? 'jpg' : ext),
        kind: fileKind(mime),
        sizeBytes: image ? 0 : file.size,
        sizeLabel: image ? '' : handlers.sizeLabel(file.size),
        thumbUrl: null,
        state: 'queued',
        preparing: image,
        progress: null,
        error: null,
      })
    }
    set({ items: [...state.items, ...items], refused })
    pump()
    return items.length
  }

  let running = 0
  function pump() {
    while (running < PARALLEL) {
      const next = state.items.find((item) => item.state === 'queued')
      if (!next) return
      running += 1
      void run(next.key, jobs.get(next.key)!).finally(() => {
        running -= 1
        pump()
        settleOrder()
      })
    }
  }

  async function run(key: string, job: Job) {
    const stop = (job.stop = new AbortController())
    patch(key, { state: 'uploading', progress: null, error: null })
    const outcome = await upload(key, job, stop.signal).catch(() => FAILED)
    job.stop = null
    const item = find(key)
    if (!item) {
      jobs.delete(key)
      if ('id' in outcome) void takeBack(outcome.id, job.cancelled!)
      else if (job.path) void discard(job.path)
      return
    }
    if ('refused' in outcome) {
      jobs.delete(key)
      drop(key)
      set({ refused: [...state.refused, refusal(job.name, outcome.refused)] })
      return
    }
    if ('id' in outcome) {
      job.path = null
      set({ usedBytes: state.usedBytes + item.sizeBytes })
      patch(key, { ...SETTLED, id: outcome.id })
      savedOrder = numbered ? idsInOrder() : null
    } else {
      patch(key, { state: 'error', progress: null, error: outcome.error })
    }
    handlers.onSettled(find(key)!)
  }

  let shrinking: Promise<unknown> = Promise.resolve()
  /** One photo after the other: unpacked, 48 megapixels take 200 MB of a phone's memory. */
  function shrink(photo: Blob, signal: AbortSignal): Promise<Blob> {
    const smaller = shrinking.then(() => {
      signal.throwIfAborted()
      return compressImage(photo)
    })
    shrinking = smaller.catch(() => {})
    return smaller
  }

  /** One attempt, from the draft to the row in the database */
  async function upload(key: string, job: Job, signal: AbortSignal): Promise<Outcome> {
    const work = await theWork()
    if (!work || signal.aborted) return FAILED

    if (job.path) {
      // The last attempt ended without an answer, so the file may be in the work all the same
      const id = await findUploaded(job.path)
      if (id) return { id }
      if (id === undefined || signal.aborted) return FAILED
      void removeFromWork([job.path])
      job.path = null
    }

    if (!job.blob) {
      try {
        job.blob = await shrink(job.file, signal)
      } catch (error) {
        // Never the original instead: it says where the photo was taken (N9)
        return error instanceof PhotoError ? { refused: { reason: 'decode' } } : FAILED
      }
      const thumb = await compressImage(job.blob, THUMB_SIDE).catch(() => null)
      if (signal.aborted) return FAILED
      patch(key, {
        preparing: false,
        sizeBytes: job.blob.size,
        sizeLabel: handlers.sizeLabel(job.blob.size),
        thumbUrl: thumb && URL.createObjectURL(thumb),
      })
    }
    const { blob, mime, order } = job
    if (state.usedBytes + onTheWay(key) + blob.size > BYTES_PER_STUDENT) return { refused: { reason: 'quota' } }

    const path = (job.path = buildStoragePath(work, mime))
    const onProgress = (progress: number | null) => patch(key, { progress })
    const sent = await uploadToWork({ viewerId, path, blob, mime, onProgress, signal })
    if (!sent.ok) {
      if (sent.reason === 'too_big') return { refused: { reason: 'size', maxMb: FILE_MAX_BYTES / 1024 / 1024 } }
      const why = reasonKey(sent.reason)
      return why ? { error: { key: why } } : FAILED
    }
    if (signal.aborted) return FAILED

    try {
      const answer = await whileSignedIn(viewerId, () =>
        attachWorkFile({
          workId: work,
          storagePath: path,
          fileName: find(key)?.name ?? '',
          mimeType: mime,
          sizeBytes: blob.size,
          sortOrder: order,
        }),
      )
      if (answer.ok) return { id: answer.data.id }
      void removeFromWork([path])
      job.path = null
      return { error: answer.error }
    } catch {
      // Only the answer may be missing. Without a row `job.path` stays: the server may still be writing it, and the next
      // attempt asks once more.
      const id = await findUploaded(path)
      return id ? { id } : FAILED
    }
  }

  /** × on a row that is not in the work yet. An attempt that is running tidies up when it ends. */
  function cancel(key: string) {
    const item = find(key)
    const job = jobs.get(key)
    if (!item || !job) return
    drop(key)
    job.cancelled = item
    if (job.stop) return job.stop.abort()
    jobs.delete(key)
    if (job.path) void discard(job.path)
  }
  /** What an attempt has left behind, whether it was registered or not */
  async function discard(path: string) {
    const id = await findUploaded(path)
    if (id) await ask(() => removeWorkFile({ fileId: id }))
    else if (id === null) await removeFromWork([path])
  }
  /** Cancelled while the database was writing the row. If it cannot be taken out again, the list has to say so. */
  async function takeBack(id: string, item: FileItem) {
    const answer = await ask(() => removeWorkFile({ fileId: id }))
    if (answer.ok) return
    savedOrder = null
    set({
      items: [...state.items, { ...item, ...SETTLED, id, thumbUrl: null }],
      usedBytes: state.usedBytes + item.sizeBytes,
    })
    handlers.onError(answer.error)
    settleOrder()
  }

  /** Another attempt, once there is room for it. Without one the row stays as it is. */
  async function retry(key: string): Promise<ActionResult> {
    if (taken() >= FILES_PER_WORK) return { ok: false, error: { key: 'errors.too_many_files' } }
    patch(key, { state: 'queued', error: null })
    pump()
    return DONE
  }

  // The order --------------------------------------------------------------------------------------------------------

  const idsInOrder = () => state.items.flatMap((item) => item.id ?? [])
  /** The files as the database orders them; null when it may see them differently from the list */
  let savedOrder: string[] | null = start.files.map((file) => file.id)
  /** `sort_order` counts up along the list. Not sure with files from an earlier visit: deleting leaves gaps in it. */
  let numbered = start.files.length === 0
  let savingOrder = false

  /** After the last upload the database gets the order of the list, unless it has it already. */
  const settleOrder = () => {
    if (savedOrder === null && !state.items.some(underway)) void saveOrder(idsInOrder())
  }
  /** Until the database has the order of the list, so the last move wins. A refusal puts the rows back. */
  async function saveOrder(before: string[]): Promise<ActionResult> {
    if (savingOrder) return DONE // that one takes this move along and answers for both
    savingOrder = true
    try {
      for (let ids = idsInOrder(); ids.length > 1 && ids.join() !== savedOrder?.join(); ids = idsInOrder()) {
        const answer = await ask(() => reorderWorkFiles({ workId: workId!, orderedIds: ids }))
        if (!answer.ok) {
          arrange(savedOrder ?? before)
          return answer
        }
        savedOrder = ids
        numbered = state.items.every((item) => item.id)
      }
      return DONE
    } finally {
      savingOrder = false
    }
  }
  /** Only the files that are in the work change places. */
  function arrange(ids: string[]) {
    const place = (item: FileItem) => (ids.includes(item.id!) ? ids.indexOf(item.id!) : ids.length)
    const files = state.items.filter((item) => item.id).sort((a, b) => place(a) - place(b))
    set({ items: state.items.map((item) => (item.id ? files.shift()! : item)) })
  }

  async function move(key: string, by: -1 | 1): Promise<ActionResult> {
    const from = state.items.findIndex((item) => item.key === key)
    const item = state.items[from]
    const other = state.items[from + by]
    if (!item || !other) return DONE
    const before = idsInOrder()
    set({ items: state.items.map((one) => (one === item ? other : one === other ? item : one)) })
    if (item.id && other.id) return saveOrder(before)
    // Past a file that has no place in the database yet: the order goes there after the last upload
    numbered = false
    savedOrder = null
    return DONE
  }

  // Files that are in the work --------------------------------------------------------------------------------------

  async function rename(key: string, typed: string): Promise<ActionResult> {
    const item = find(key)
    if (!item?.id) return DONE
    const { id, name } = item
    const answer = await ask(() => renameWorkFile({ fileId: id, fileName: typed }))
    // As the server cleans it: a typed «12/2026» is a date and no folder
    const ext = /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase()
    if (answer.ok) patch(key, { name: sanitizeFileName(typed.replace(/[\\/]+/g, '-'), ext) })
    return answer
  }

  /** `withCover`: what the question about this file has said about the cover (`coverWithout`) */
  async function remove(key: string, withCover: boolean): Promise<ActionResult> {
    const item = find(key)
    if (!item?.id) return DONE
    const { id, sizeBytes } = item
    const answer = await ask(() => removeWorkFile({ fileId: id }))
    if (!answer.ok) return answer
    jobs.delete(key)
    drop(key)
    set({ usedBytes: state.usedBytes - sizeBytes })
    savedOrder &&= savedOrder.filter((one) => one !== id)
    if (!withCover) return DONE

    await coverSaved // it may still be made from this photo; when that fails, the one before is back
    if (!state.hasCover || state.coverOf) return DONE
    const cover = await removeCover()
    return cover.ok ? DONE : { ok: false, error: { key: 'projects.files.coverLeft' } }
  }

  /** The cover is a picture of its own, made from the photo. It shows at once and goes back when it cannot be saved. */
  const setCover = (key: string): Promise<ActionResult> =>
    keepCover({ hasCover: true, coverOf: key }, async () => {
      const photo = jobs.get(key)?.blob ?? (await original(find(key)!.id!))
      const cover = photo && (await compressImage(photo, COVER_MAX_SIDE).catch(() => null))
      if (!cover) return { ok: false, error: { key: 'errors.generic' } }
      const path = buildStoragePath(workId!, 'image/jpeg')
      const sent = await uploadToWork({ viewerId, path, blob: cover, mime: 'image/jpeg' })
      if (!sent.ok) return { ok: false, error: { key: reasonKey(sent.reason) ?? 'errors.generic' } }
      // Without an answer the work may already point to the new object, so only a clear refusal takes it away
      const answer = await setWorkCover({ workId: workId!, coverPath: path })
      if (!answer.ok) void removeFromWork([path])
      return answer
    })
  const removeCover = (): Promise<ActionResult> =>
    keepCover({ hasCover: false, coverOf: null }, () => setWorkCover({ workId: workId!, coverPath: null }))

  /** The last change of the cover, until it is over */
  let coverSaved: Promise<unknown> = Promise.resolve()
  async function keepCover(next: Pick<FilesState, 'hasCover' | 'coverOf'>, save: () => Promise<ActionResult>) {
    if (state.savingCover) return DONE
    const { hasCover, coverOf } = state
    set({ ...next, savingCover: true })
    const saving = ask(save).then((answer) => {
      // The photo of the cover that comes back may have left the work meanwhile
      const before = { hasCover, coverOf: coverOf && find(coverOf) ? coverOf : null }
      set({ savingCover: false, ...(!answer.ok && before) })
      return answer
    })
    coverSaved = saving
    return saving
  }
  /** A photo from before this visit */
  async function original(id: string): Promise<Blob | null> {
    const link = await getUrl(id, false)
    const response = link.ok && (await fetch(link.data.url))
    return response && response.ok ? response.blob() : null
  }
  const getUrl = (fileId: string, download: boolean) => getWorkFileUrl({ workId: workId!, fileId, download })

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    getSnapshot: () => state,
    /** After every render: the callbacks of the page, and the draft once it has an id */
    connect: (next: Handlers, id: string | null) => {
      handlers = next
      workId ??= id
    },
    /** The list has left the page: what is not in the work yet is given up. */
    close: () => {
      handlers = NOBODY
      state.items.forEach((item) => !item.id && cancel(item.key))
    },
    add,
    cancel,
    retry,
    move,
    rename,
    remove,
    setCover,
    removeCover,
    getUrl,
  }
}

/** The files that are in the work, as the page and the next visit need them */
export const filesOf = ({ items }: FilesState): EditableFile[] =>
  items.filter((item) => item.id !== null).map((item, i) => ({ ...facts(item), id: item.id!, position: i + 1 }))
export const isBusy = ({ items, savingCover }: FilesState): boolean => savingCover || items.some(underway)
