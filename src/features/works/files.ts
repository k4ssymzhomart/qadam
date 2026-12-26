// The files of a work (N4): what a student may attach and what it is called. The path in Storage never holds the original
// name, the name of the author or anything else about a person (N5, N6): guests can read it. Pure: browser and server.
import { FILE_MAX_BYTES, IMAGE_INPUT_MAX_BYTES } from '@/config/limits'
import type { WorkFileKind } from './types'

/** The seven types the database and the bucket take, with their extension in Storage */
export const WORK_FILE_TYPES = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const
export type WorkMime = keyof typeof WORK_FILE_TYPES
export type WorkExt = (typeof WORK_FILE_TYPES)[WorkMime]

const MIMES = Object.keys(WORK_FILE_TYPES) as WorkMime[]
const mimeOfExt = new Map<string, WorkMime>([
  ...MIMES.map((mime) => [WORK_FILE_TYPES[mime], mime] as const),
  ['jpeg', 'image/jpeg'],
])
/** Other names of the same types, from older browsers and phones */
const SAME_TYPE = new Map<string, WorkMime>([
  ['image/jpg', 'image/jpeg'],
  ['image/pjpeg', 'image/jpeg'],
  ['image/x-png', 'image/png'],
  ['application/x-pdf', 'application/pdf'],
])

/** For `<input accept>`. Without HEIC and `image/*`, so that Safari on an iPhone hands over its photos as JPEG. */
export const FILE_ACCEPT = [...MIMES, ...[...mimeOfExt.keys()].map((ext) => `.${ext}`)].join(',')

const isWorkMime = (mime: string): mime is WorkMime => Object.hasOwn(WORK_FILE_TYPES, mime)
const isImage = (mime: string) => mime.startsWith('image/')

export function extFromMime(mime: WorkMime): WorkExt
export function extFromMime(mime: string): WorkExt | null
export function extFromMime(mime: string): WorkExt | null {
  return isWorkMime(mime) ? WORK_FILE_TYPES[mime] : null
}
/** `pdf` and `image` open in the preview, the others are downloads. */
export function fileKind(mime: string): WorkFileKind {
  if (isImage(mime)) return 'image'
  const ext = extFromMime(mime)
  return ext === 'pdf' || ext === 'pptx' || ext === 'xlsx' ? ext : 'docx'
}
/** «PDF», «JPG», «WebP» */
export function fileTypeLabel(mime: string): string {
  const ext = extFromMime(mime)
  return ext === 'webp' ? 'WebP' : (ext ?? '').toUpperCase()
}

/** `['Отчёт.final', 'pdf']`. The end of «Отчёт v1.2» or «Отчёт.финал» is no extension. */
function splitName(name: string): [base: string, ext: string] {
  const ext = /\.([a-z0-9]{1,5})$/i.exec(name)?.[1]?.toLowerCase() ?? ''
  return /[a-z]/.test(ext) ? [name.slice(0, -ext.length - 1), ext] : [name, '']
}

type FileVerdict =
  | { ok: true; mime: WorkMime; ext: WorkExt; image: boolean }
  /** `ext` is for people («MOV»), `maxMb` for «больше {n} МБ» */
  | { ok: false; reason: 'type' | 'size' | 'heic' | 'empty'; ext: string; maxMb: number }

/** What the picker or a drop gave us. The extension has to agree with the type, unless the browser does not know the type. */
export function validateFile(file: { name: string; type: string; size: number }): FileVerdict {
  const ext = splitName(file.name.trim())[1]
  const type = file.type.toLowerCase().split(';')[0]!.trim()
  const byName = mimeOfExt.get(ext)
  // WPS Office registers names of its own on Windows: application/wps-office.docx
  const unknown = type === '' || type === 'application/octet-stream' || type === `application/wps-office.${ext}`
  const claimed = unknown ? byName : (SAME_TYPE.get(type) ?? type)

  const no = (reason: 'type' | 'size' | 'heic' | 'empty', name: string, max = FILE_MAX_BYTES): FileVerdict => ({
    ok: false,
    reason,
    ext: name.toUpperCase() || '?',
    maxMb: max / 1024 / 1024,
  })
  if (/^hei[cf]$/.test(ext) || /^image\/hei[cf]/.test(type)) return no('heic', ext || 'heic')
  if (!claimed || !isWorkMime(claimed)) return no('type', ext || (type.split('/')[1] ?? ''))
  if (ext && byName !== claimed) return no('type', byName ? `${ext} (${WORK_FILE_TYPES[claimed]})` : ext)

  const image = isImage(claimed)
  const max = image ? IMAGE_INPUT_MAX_BYTES : FILE_MAX_BYTES
  if (file.size === 0) return no('empty', WORK_FILE_TYPES[claimed])
  if (file.size > max) return no('size', WORK_FILE_TYPES[claimed], max)
  return { ok: true, mime: claimed, ext: WORK_FILE_TYPES[claimed], image }
}

// The path ---------------------------------------------------------------------------------------------------------

/** `<work>/<random>.<ext>`, for a file and for a cover (`image/jpeg`) */
export const buildStoragePath = (workId: string, mime: WorkMime): string =>
  `${workId}/${crypto.randomUUID()}.${WORK_FILE_TYPES[mime]}`

const OBJECT_NAME = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.([a-z]{3,4})$/
/** A path that `buildStoragePath` can have given to this work, and to a file of this type */
export function isStoragePath(path: string, workId: string, mime?: string): boolean {
  if (!path.startsWith(`${workId}/`)) return false
  const [whole, ext] = OBJECT_NAME.exec(path.slice(workId.length + 1)) ?? []
  // `$` also matches before a line break at the end
  if (!ext || !path.endsWith(whole!)) return false
  return mime === undefined ? Object.values<string>(WORK_FILE_TYPES).includes(ext) : ext === extFromMime(mime)
}

// Names ------------------------------------------------------------------------------------------------------------

const NAME_MAX = 200

/**
 * The name people read and download: without folders and invisible characters, at most 200 long. `ext` is the extension of
 * what is stored: «Схема.png» that became a JPEG is «Схема.jpg».
 */
export function sanitizeFileName(name: string, ext?: string): string {
  const visible = name
    .slice(0, 5 * NAME_MAX) // the time of the patterns below grows with the square of the length
    .normalize('NFC') // a Mac writes «й» as «и» and a breve
    .replace(/\s+/g, ' ')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
  const last = visible.split(/[\\/]/).findLast((part) => part.trim()) ?? ''
  const [stem, own] = splitName(last.trim())
  // «setup.exe» stays readable as «setup.exe.pdf»; only an extension that we know is replaced.
  const known = own !== '' && (!ext || mimeOfExt.has(own))
  const base = (known ? stem : last).replace(/^[.\s]+|[.\s]+$/g, '')
  const wanted = known && (!ext || own === ext) ? last.trim().slice(-own.length) : ext
  const end = wanted ? `.${wanted}` : ''
  return (
    [...(base || 'file')]
      .slice(0, NAME_MAX - end.length)
      .join('')
      .trimEnd() + end
  )
}

/** The name of a download for somebody who may not know the author (N5) */
export const neutralFileName = (position: number, mime: string): string =>
  `qadam-file-${position}.${extFromMime(mime) ?? 'bin'}`
