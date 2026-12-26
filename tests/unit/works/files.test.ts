import { describe, expect, it } from 'vitest'
import {
  buildStoragePath,
  extFromMime,
  FILE_ACCEPT,
  fileKind,
  fileTypeLabel,
  isStoragePath,
  neutralFileName,
  sanitizeFileName,
  validateFile,
  WORK_FILE_TYPES,
  type WorkMime,
} from '@/features/works/files'

const MB = 1024 * 1024
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const work = '50000000-0000-4000-a000-000000000001'

const check = (name: string, type = '', size = 1000) => validateFile({ name, type, size })
/** The reason, or «ok» */
const verdict = (name: string, type = '', size = 1000) => {
  const result = check(name, type, size)
  return result.ok ? 'ok' : result.reason
}

describe('validateFile', () => {
  const allowed: [string, WorkMime][] = [
    ['Отчёт.pdf', 'application/pdf'],
    ['Отчёт.docx', DOCX],
    ['Слайды.pptx', PPTX],
    ['Таблица.xlsx', XLSX],
    ['Фото.jpg', 'image/jpeg'],
    ['Схема.png', 'image/png'],
    ['Снимок.webp', 'image/webp'],
  ]

  it.each(allowed)('accepts %s, also without a type and as a plain stream of bytes', (name, mime) => {
    const accepted = { ok: true, mime, ext: WORK_FILE_TYPES[mime], image: mime.startsWith('image/') }
    expect(check(name, mime)).toEqual(accepted)
    expect(check(name)).toEqual(accepted)
    expect(check(name, 'application/octet-stream')).toEqual(accepted)
  })

  it('knows exactly the seven types of N4', () => {
    expect(Object.values(WORK_FILE_TYPES)).toEqual(['pdf', 'docx', 'pptx', 'xlsx', 'jpg', 'png', 'webp'])
    expect(allowed.map(([, mime]) => mime)).toEqual(Object.keys(WORK_FILE_TYPES))
  })

  it.each([
    ['clip.mov', 'video/quicktime', 'MOV'],
    ['logo.svg', 'image/svg+xml', 'SVG'],
    ['all.zip', 'application/zip', 'ZIP'],
    ['setup.exe', 'application/x-msdownload', 'EXE'],
    ['old.doc', 'application/msword', 'DOC'],
    ['page.html', 'text/html', 'HTML'],
    ['clip.mov', '', 'MOV'],
  ])('refuses %s and says which format it is', (name, type, ext) => {
    expect(check(name, type)).toMatchObject({ ok: false, reason: 'type', ext })
  })

  it('has a reason of its own for photos of an iPhone', () => {
    expect(verdict('IMG_0001.HEIC', 'image/heic')).toBe('heic')
    expect(verdict('IMG_0001.heic')).toBe('heic')
    expect(verdict('IMG_0001.heif', 'image/heif')).toBe('heic')
    expect(verdict('photo', 'image/heic')).toBe('heic')
  })

  it('refuses an empty file', () => {
    expect(verdict('Отчёт.pdf', 'application/pdf', 0)).toBe('empty')
  })

  it('lets a document have 20 MB', () => {
    expect(verdict('a.pdf', 'application/pdf', 20 * MB)).toBe('ok')
    expect(check('a.pdf', 'application/pdf', 21 * MB)).toEqual({ ok: false, reason: 'size', ext: 'PDF', maxMb: 20 })
    expect(verdict('a.docx', DOCX, 20 * MB + 1)).toBe('size')
  })

  it('lets a photo have 50 MB, because it gets smaller before it is sent', () => {
    expect(verdict('a.jpg', 'image/jpeg', 21 * MB)).toBe('ok')
    expect(verdict('a.jpg', 'image/jpeg', 50 * MB)).toBe('ok')
    expect(check('a.jpg', 'image/jpeg', 51 * MB)).toMatchObject({ reason: 'size', maxMb: 50 })
  })

  it('refuses a name that contradicts the type, without calling an allowed format unsupported', () => {
    expect(check('Отчёт.png', 'application/pdf')).toEqual({ ok: false, reason: 'type', ext: 'PNG (PDF)', maxMb: 20 })
    expect(verdict('photo.pdf', 'image/jpeg')).toBe('type')
    expect(verdict('report.pdf', 'text/html')).toBe('type')
    expect(verdict('virus.exe', 'application/pdf')).toBe('type')
  })

  it('reads the last extension, in any case', () => {
    expect(check('Отчёт.final.PDF')).toMatchObject({ ok: true, ext: 'pdf' })
    expect(check('Отчёт.pdf.exe')).toMatchObject({ ok: false, reason: 'type', ext: 'EXE' })
    expect(check('DSC_0001.JPEG', 'image/jpeg')).toMatchObject({ ok: true, ext: 'jpg' })
    expect(check('DSC_0001.jpeg')).toMatchObject({ ok: true, mime: 'image/jpeg' })
  })

  it('takes the word of the phone for a file without an extension', () => {
    expect(check('1000012345', 'image/jpeg')).toMatchObject({ ok: true, ext: 'jpg' })
    expect(check('Отчёт 12.12', 'application/pdf')).toMatchObject({ ok: true, ext: 'pdf' })
    expect(check('Отчёт v1.2', DOCX)).toMatchObject({ ok: true, ext: 'docx' })
    expect(check('Отчёт.финал', 'application/pdf')).toMatchObject({ ok: true, ext: 'pdf' })
  })

  it('never answers with an empty format: the sentence would have a hole', () => {
    expect(check('README')).toMatchObject({ reason: 'type', ext: '?' })
    expect(check('', '')).toMatchObject({ reason: 'type', ext: '?' })
    expect(check('clip', 'video/mp4')).toMatchObject({ reason: 'type', ext: 'MP4' })
    expect(check('.pdf')).toMatchObject({ ok: true, ext: 'pdf' })
  })

  it('knows the names that other programs use for the same types', () => {
    expect(check('Фото.jpg', 'image/jpg')).toMatchObject({ ok: true, mime: 'image/jpeg' })
    expect(check('Фото.jpg', 'image/pjpeg')).toMatchObject({ ok: true, mime: 'image/jpeg' })
    expect(check('Отчёт.docx', 'application/wps-office.docx')).toMatchObject({ ok: true, mime: DOCX })
    expect(check('Отчёт.pdf', 'application/x-pdf')).toMatchObject({ ok: true, mime: 'application/pdf' })
    expect(check('Отчёт.pdf', 'Application/PDF')).toMatchObject({ ok: true, mime: 'application/pdf' })
    expect(verdict('Отчёт.doc', 'application/wps-office.doc')).toBe('type')
  })
})

describe('names of a type', () => {
  it('gives the extension of a type', () => {
    expect(extFromMime('application/pdf')).toBe('pdf')
    expect(extFromMime(DOCX)).toBe('docx')
    expect(extFromMime('image/jpeg')).toBe('jpg')
    expect(extFromMime('image/svg+xml')).toBeNull()
    expect(extFromMime('toString')).toBeNull()
  })

  it('gives the kind that decides about the preview', () => {
    expect(Object.keys(WORK_FILE_TYPES).map(fileKind)).toEqual([
      'pdf',
      'docx',
      'pptx',
      'xlsx',
      'image',
      'image',
      'image',
    ])
  })

  it('gives the label people read', () => {
    expect(Object.keys(WORK_FILE_TYPES).map(fileTypeLabel)).toEqual([
      'PDF',
      'DOCX',
      'PPTX',
      'XLSX',
      'JPG',
      'PNG',
      'WebP',
    ])
  })

  it('offers the types and their extensions to the file picker, but no HEIC: Safari then converts photos itself', () => {
    const accept = FILE_ACCEPT.split(',')
    for (const mime of Object.keys(WORK_FILE_TYPES)) expect(accept).toContain(mime)
    expect(accept).toEqual(
      expect.arrayContaining(['.pdf', '.docx', '.pptx', '.xlsx', '.jpg', '.jpeg', '.png', '.webp']),
    )
    expect(FILE_ACCEPT).not.toMatch(/image\/\*|hei[cf]|svg/)
  })
})

describe('the path in Storage', () => {
  const SHAPE =
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(pdf|docx|pptx|xlsx|jpg|png|webp)$/

  it('is <work>/<random>.<extension of the type>, new every time', () => {
    const paths = Object.keys(WORK_FILE_TYPES).map((mime) => buildStoragePath(work, mime as WorkMime))
    for (const path of paths) expect(path).toMatch(SHAPE)
    expect(paths.map((p) => p.split('.')[1])).toEqual(Object.values(WORK_FILE_TYPES))
    expect(new Set(paths).size).toBe(paths.length)
    expect(paths.every((p) => p.startsWith(`${work}/`))).toBe(true)
  })

  it('is recognised for this work and this type only', () => {
    const path = buildStoragePath(work, 'application/pdf')
    expect(isStoragePath(path, work)).toBe(true)
    expect(isStoragePath(path, work, 'application/pdf')).toBe(true)
    expect(isStoragePath(path, work, 'image/png')).toBe(false)
    expect(isStoragePath(path, '50000000-0000-4000-a000-000000000002')).toBe(false)
    expect(isStoragePath(`${work}/Отчёт.pdf`, work)).toBe(false)
    expect(isStoragePath(`${work}/../${path}`, work)).toBe(false)
    expect(isStoragePath(`${path}\n`, work)).toBe(false)
    expect(isStoragePath(`${path}.exe`, work)).toBe(false)
    expect(isStoragePath(path.replace('.pdf', '.svg'), work)).toBe(false)
  })
})

describe('sanitizeFileName', () => {
  it('keeps an ordinary name', () => {
    expect(sanitizeFileName('Отчёт_Есиль.pdf')).toBe('Отчёт_Есиль.pdf')
    expect(sanitizeFileName('Отчёт.final.PDF', 'pdf')).toBe('Отчёт.final.PDF')
    expect(sanitizeFileName('Қазақ тілі: әңгіме.docx', 'docx')).toBe('Қазақ тілі: әңгіме.docx')
  })

  it('drops the folders of a path', () => {
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd')
    expect(sanitizeFileName('C:\\Users\\aru\\Отчёт.pdf')).toBe('Отчёт.pdf')
    expect(sanitizeFileName('folder/')).toBe('folder')
  })

  it('drops control characters and the invisible ones that turn a name around', () => {
    expect(sanitizeFileName('От\u0000чёт\u0007.pdf')).toBe('Отчёт.pdf')
    expect(sanitizeFileName('Отчёт\r\n 2.pdf')).toBe('Отчёт 2.pdf')
    expect(sanitizeFileName('photo\u202Efdp.jpg')).toBe('photofdp.jpg')
    expect(sanitizeFileName('\uFEFFОтчёт\u200B.pdf')).toBe('Отчёт.pdf')
  })

  it('joins the letters that a Mac takes apart', () => {
    const fromMac = 'Отчёт май.pdf'.normalize('NFD')
    expect(fromMac).not.toBe('Отчёт май.pdf')
    expect(sanitizeFileName(fromMac)).toBe('Отчёт май.pdf')
  })

  it('stays within 200 characters and keeps the extension', () => {
    const long = sanitizeFileName(`${'я'.repeat(300)}.pdf`, 'pdf')
    expect([...long]).toHaveLength(200)
    expect(long.endsWith('я.pdf')).toBe(true)
    const emoji = sanitizeFileName(`${'😀'.repeat(300)}.png`, 'png')
    expect([...emoji]).toHaveLength(200)
    expect(emoji.endsWith('😀.png')).toBe(true)
  })

  it('does not read a name of any length to its end', () => {
    const start = performance.now()
    expect(sanitizeFileName(`a${'.'.repeat(200_000)}b`, 'pdf')).toMatch(/^a.*\.pdf$/)
    expect(performance.now() - start).toBeLessThan(500)
  })

  it('gives a photo that became a JPEG the extension .jpg', () => {
    expect(sanitizeFileName('Схема.png', 'jpg')).toBe('Схема.jpg')
    expect(sanitizeFileName('IMG_0001.jpeg', 'jpg')).toBe('IMG_0001.jpg')
    expect(sanitizeFileName('IMG_0001.JPG', 'jpg')).toBe('IMG_0001.JPG')
    expect(sanitizeFileName('Снимок', 'jpg')).toBe('Снимок.jpg')
  })

  it('adds the extension to a name whose dot is not one', () => {
    expect(sanitizeFileName('Отчёт v1.2', 'pdf')).toBe('Отчёт v1.2.pdf')
    expect(sanitizeFileName('Отчёт 12.12.2026', 'docx')).toBe('Отчёт 12.12.2026.docx')
    expect(sanitizeFileName('setup.exe', 'pdf')).toBe('setup.exe.pdf')
  })

  it('always gives a name', () => {
    expect(sanitizeFileName('.pdf', 'pdf')).toBe('file.pdf')
    expect(sanitizeFileName(' ... ', 'pdf')).toBe('file.pdf')
    expect(sanitizeFileName('\u200B')).toBe('file')
    expect(sanitizeFileName('/')).toBe('file')
    expect(sanitizeFileName('Отчёт. .pdf', 'pdf')).toBe('Отчёт.pdf')
  })
})

describe('neutralFileName', () => {
  it('says nothing about the author', () => {
    expect(neutralFileName(3, 'application/pdf')).toBe('qadam-file-3.pdf')
    expect(neutralFileName(1, 'image/jpeg')).toBe('qadam-file-1.jpg')
    expect(neutralFileName(2, XLSX)).toBe('qadam-file-2.xlsx')
  })
})
