import { describe, expect, it } from 'vitest'
import { WORK_SUBJECTS } from '@/config/subjects'
import { fieldErrors, formError } from '@/features/works/field-errors'
import { buildStoragePath } from '@/features/works/files'
import {
  attachFileSchema,
  checkMaterials,
  checkStep,
  checkWorkReady,
  coverSchema,
  fileIdSchema,
  hidesName,
  renameFileSchema,
  reorderFilesSchema,
  signedOf,
  submitWorkSchema,
  tidyTags,
  workDraftSchema,
  workFileUrlSchema,
  workIdSchema,
  workPrivacySchema,
  workSubject,
} from '@/features/works/schemas'
import type { WorkFormValues } from '@/features/works/types'

const work = '50000000-0000-4000-a000-000000000001'
const other = '50000000-0000-4000-a000-000000000002'
const n = (length: number) => 'я'.repeat(length)
const version = '2026-12-10T04:59:00.123456+00:00'

const draft = { type: 'research', title: 'Качество воды' } as const
/** Message keys by field, {} when the draft can be saved */
const refused = (change: Record<string, unknown>) => {
  const result = workDraftSchema.safeParse({ ...draft, ...change })
  if (result.success) return {}
  return Object.fromEntries(Object.entries(fieldErrors(result.error)).map(([field, e]) => [field, e!.key]))
}
const saved = (change: Record<string, unknown> = {}) => workDraftSchema.parse({ ...draft, ...change })

describe('workDraftSchema', () => {
  it('takes a title of 5 to 160 characters', () => {
    expect(refused({ title: n(4) })).toEqual({ title: 'projects.builder.errTitle' })
    expect(refused({ title: n(5) })).toEqual({})
    expect(refused({ title: n(160) })).toEqual({})
    expect(refused({ title: n(161) })).toEqual({ title: 'projects.builder.errTitle' })
  })

  it('counts a title without the spaces around and inside it', () => {
    expect(refused({ title: `  ${n(2)}     ${n(1)}  ` })).toEqual({ title: 'projects.builder.errTitle' })
    expect(saved({ title: '  Вода   в Есиле ' }).title).toBe('Вода в Есиле')
  })

  it('may be unfinished: the description waits for the send button', () => {
    expect(refused({ description: '', subject: '', tags: [], links: [] })).toEqual({})
    expect(refused({ description: n(99) })).toEqual({})
    expect(refused({ description: n(5000) })).toEqual({})
    expect(refused({ description: n(5001) })).toEqual({ description: 'projects.builder.errDescription' })
  })

  it('tells «not given» from «emptied»: the first stays as it is in the database', () => {
    expect(saved()).toEqual({ ...draft, title: 'Качество воды' })
    expect(saved({ description: '  \n ', subject: '' })).toMatchObject({ description: null, subject: null })
    expect(saved({ subject: null })).toMatchObject({ subject: null })
  })

  it('keeps the paragraphs of the description', () => {
    expect(saved({ description: '  Цель.\n\nМетод.  \n' }).description).toBe('Цель.\n\nМетод.')
  })

  it('takes a subject of the list only', () => {
    for (const subject of WORK_SUBJECTS) expect(saved({ subject }).subject).toBe(subject)
    for (const subject of ['homeroom', 'upbringing', 'химия', 'Chemistry', 'toString'])
      expect(refused({ subject })).toEqual({ subject: 'projects.builder.errSubject' })
    expect([null, '', 'химия', 'chemistry'].map(workSubject)).toEqual([null, null, null, 'chemistry'])
  })

  it('takes at most 5 tags of at most 30 characters', () => {
    const tags = ['вода', 'есиль', 'химия', 'пробы', 'астана']
    expect(refused({ tags })).toEqual({})
    expect(refused({ tags: [...tags, 'лёд'] })).toEqual({ tags: 'projects.builder.errTags' })
    expect(refused({ tags: [n(30)] })).toEqual({})
    expect(refused({ tags: [n(31)] })).toEqual({ tags: 'projects.builder.errTags' })
  })

  it('writes tags as the database keeps them, each once', () => {
    expect(saved({ tags: ['#Вода', ' вода ', 'Умный   город', '', '#'] }).tags).toEqual(['вода', 'умный город'])
    expect(tidyTags(['C++', '# c++'])).toEqual(['c++'])
  })

  it('works the links out of their addresses', () => {
    expect(saved({ links: [{ url: 'https://youtu.be/x', label: 'Мой сайт', kind: 'other' }] }).links).toEqual([
      { url: 'https://youtu.be/x', label: 'youtu.be', kind: 'video' },
    ])
    const twice = [{ url: 'https://youtu.be/x' }, { url: 'https://youtu.be/x' }]
    expect(saved({ links: twice }).links).toHaveLength(1)
  })

  it('refuses a link without https and an 11th one', () => {
    const links = (count: number) => Array.from({ length: count }, (_, i) => ({ url: `https://example.org/${i}` }))
    expect(refused({ links: links(10) })).toEqual({})
    expect(refused({ links: links(11) })).toEqual({ links: 'projects.builder.linksMax' })
    // Far too many are not read one by one
    expect(refused({ links: Array(5000).fill({ url: 'http://' }) })).toEqual({ links: 'projects.builder.linksMax' })
    expect(refused({ links: [{ url: 'http://example.org' }] })).toEqual({ links: 'projects.builder.linkHttps' })
    expect(refused({ links: [{ url: 'javascript:alert(1)' }] })).toEqual({ links: 'projects.builder.linkHttps' })
  })

  it('names every wrong field at once', () => {
    expect(refused({ title: 'Вода', subject: 'x', tags: [n(31)], links: [{ url: 'ftp://a.b' }] })).toEqual({
      title: 'projects.builder.errTitle',
      subject: 'projects.builder.errSubject',
      tags: 'projects.builder.errTags',
      links: 'projects.builder.linkHttps',
    })
  })

  it('takes the values of the form as they are', () => {
    const values: WorkFormValues = {
      id: null,
      type: 'project',
      title: 'Умная теплица',
      description: '',
      subject: '',
      tags: [],
      links: [],
      visibility: 'school',
      authorDisplay: 'pseudonym',
      reviewerId: null,
    }
    expect(workDraftSchema.parse(values)).toEqual({
      type: 'project',
      title: 'Умная теплица',
      description: null,
      subject: null,
      tags: [],
      links: [],
      visibility: 'school',
      authorDisplay: 'pseudonym',
    })
    expect(workDraftSchema.parse({ ...values, id: work, version }).id).toBe(work)
  })

  it('drops what a student may not set', () => {
    const sly = { ...draft, status: 'reviewed', author_id: other, school_id: other, is_hidden: false, last_grade: 5 }
    expect(workDraftSchema.parse(sly)).toEqual(draft)
  })

  it('asks for the type before anything can be saved', () => {
    for (const type of [null, undefined]) expect(refused({ type })).toEqual({ type: 'projects.builder.errType' })
    expect(refused({ type: null, title: '' })).toEqual({
      type: 'projects.builder.errType',
      title: 'projects.builder.errTitle',
    })
  })

  it('keeps the title and the type of a draft when they do not come with the save', () => {
    const later = (change: object) => {
      const result = workDraftSchema.safeParse({ id: work, version, ...change })
      return result.success ? result.data : Object.keys(fieldErrors(result.error))
    }
    expect(later({ description: 'Цель' })).toEqual({ id: work, version, description: 'Цель' })
    // Emptied is not missing
    expect(later({ title: '', type: null })).toEqual(['type', 'title'])
    expect(refused({ title: undefined })).toEqual({ title: 'projects.builder.errTitle' })
  })

  it('wants to know the version of a work that is there already, as the database writes it', () => {
    for (const time of ['.123456+00:00', '.5+00:00', '+00:00', '.1+05:00'])
      expect(refused({ id: work, version: `2026-12-10T04:59:00${time}` })).toEqual({})
    for (const none of [undefined, null, '', '2026-12-10'])
      expect(refused({ id: work, version: none })).toEqual({ version: 'errors.invalid_input' })
    for (const none of [undefined, null]) expect(refused({ version: none })).toEqual({})
  })

  it('refuses ids that are none', () => {
    for (const field of ['id', 'teamId', 'hackathonId'])
      expect(refused({ version, [field]: '1' })).toEqual({ [field]: 'errors.invalid_input' })
    expect(refused({ type: 'poem' })).toEqual({ type: 'errors.invalid_input' })
  })
})

describe('formError', () => {
  it('gives the topmost field, the others in `more`', () => {
    const { error } = workDraftSchema.safeParse({ ...draft, title: '', subject: 'x' })
    expect(formError(error!)).toEqual({
      key: 'projects.builder.errTitle',
      field: 'title',
      more: [{ key: 'projects.builder.errSubject', field: 'subject' }],
    })
  })

  it('says one thing about input that is no form at all', () => {
    expect(formError(workDraftSchema.safeParse(null).error!)).toEqual({ key: 'errors.invalid_input' })
    expect(formError(workIdSchema.safeParse({ workId: 'x' }).error!)).toEqual({
      key: 'errors.invalid_input',
      field: 'workId',
    })
  })
})

const ready = {
  title: 'Качество воды в реке Есиль',
  description: n(100),
  subject: 'chemistry',
  tags: ['вода'],
  links: [],
  files: 1,
  authorDisplay: 'name',
  visibility: 'school',
  young: false,
  isAuthor: true,
  noSurnameConfirmed: false,
} as const
const keys = (errors: Partial<Record<string, { key: string }>>) =>
  Object.fromEntries(Object.entries(errors).map(([field, e]) => [field, e!.key]))

describe('checkStep', () => {
  it('asks for a title and 100 to 5000 characters about the work', () => {
    const text = (change: Partial<{ title: string; description: string }>) =>
      keys(checkStep('text', { ...ready, tags: [], ...change }))
    expect(text({})).toEqual({})
    expect(text({ title: n(4) })).toEqual({ title: 'projects.builder.errTitle' })
    expect(text({ title: n(160) })).toEqual({})
    expect(text({ title: n(161) })).toEqual({ title: 'projects.builder.errTitle' })
    expect(text({ description: n(99) })).toEqual({ description: 'errors.description_too_short' })
    expect(text({ description: `${n(99)}   \n` })).toEqual({ description: 'errors.description_too_short' })
    expect(text({ description: n(5000) })).toEqual({})
    expect(text({ description: n(5001) })).toEqual({ description: 'projects.builder.errDescription' })
    expect(Object.keys(text({ title: '', description: '' }))).toEqual(['title', 'description'])
  })

  it('asks for a subject of the list', () => {
    const subject = (value: string) => keys(checkStep('subject', { ...ready, tags: [], subject: value }))
    expect(subject('chemistry')).toEqual({})
    expect(subject('')).toEqual({ subject: 'projects.builder.errSubject' })
    expect(subject('homeroom')).toEqual({ subject: 'projects.builder.errSubject' })
  })

  it('checks the tags with the subject', () => {
    expect(keys(checkStep('subject', { ...ready, tags: ['1', '2', '3', '4', '5', '6'] }))).toEqual({
      tags: 'projects.builder.errTags',
    })
  })

  it('asks for a file or a link', () => {
    const files = (count: number, links: { url: string }[]) =>
      keys(checkStep('files', { ...ready, tags: [], files: count, links }))
    expect(files(0, [])).toEqual({ files: 'errors.file_or_link_required' })
    expect(files(1, [])).toEqual({})
    expect(files(0, [{ url: 'https://youtu.be/x' }])).toEqual({})
  })

  it('leaves the other steps alone', () => {
    const nothing = { title: '', description: '', subject: '', tags: [], links: [], files: 0 }
    expect(Object.keys(checkStep('text', nothing))).toEqual(['title', 'description'])
    expect(Object.keys(checkStep('subject', nothing))).toEqual(['subject'])
    expect(Object.keys(checkStep('files', nothing))).toEqual(['files'])
  })
})

describe('hidesName (N5, docs/01 §7.5)', () => {
  it.each([
    ['name', 'school', true, false],
    ['name', 'private', true, false],
    ['name', 'public', true, true], // outsiders read «Автор скрыт»
    ['name', 'public', false, false],
    ['pseudonym', 'school', false, true],
    ['anonymous', 'private', false, true],
  ] as const)('signed with %s, seen by %s, grades 5–8: %s → %s', (authorDisplay, visibility, young, hidden) => {
    expect(hidesName({ authorDisplay, visibility, young })).toBe(hidden)
  })

  it('reads from the row whether outsiders may know the name: then its label for them is not empty', () => {
    const row = { visibility: 'public', author_display: 'name', public_author_label: null } as const
    expect(signedOf(row)).toEqual({ visibility: 'public', authorDisplay: 'name', young: true })
    expect(signedOf({ ...row, public_author_label: 'Дана О.' }).young).toBe(false)
    // An anonymous work has no label for anybody: that says nothing about its author
    expect(signedOf({ ...row, author_display: 'anonymous' }).young).toBe(false)
  })
})

describe('checkWorkReady', () => {
  const check = (change: Record<string, unknown>) => keys(checkWorkReady({ ...ready, tags: [], ...change }))

  it('finds nothing wrong with a complete work', () => {
    expect(check({})).toEqual({})
  })

  it('lists everything that is missing, top to bottom', () => {
    const empty = { title: '', description: '', subject: '', links: [], files: 0, authorDisplay: 'pseudonym' }
    expect(Object.keys(check(empty))).toEqual(['title', 'description', 'subject', 'files'])
  })

  it('asks about the surname only when the signature hides the name and there are files', () => {
    const surname = { noSurname: 'projects.builder.noSurnameRequired' }
    const link = [{ url: 'https://youtu.be/x' }]
    expect(check({ authorDisplay: 'pseudonym' })).toEqual(surname)
    expect(check({ authorDisplay: 'anonymous' })).toEqual(surname)
    expect(check({ authorDisplay: 'pseudonym', noSurnameConfirmed: true })).toEqual({})
    expect(check({ authorDisplay: 'name' })).toEqual({})
    expect(check({ authorDisplay: 'name', visibility: 'public' })).toEqual({})
    expect(check({ authorDisplay: 'pseudonym', files: 0, links: link })).toEqual({})
  })

  it('asks it of grades 5–8 under their name, too, once outsiders are to see the work', () => {
    const surname = { noSurname: 'projects.builder.noSurnameRequired' }
    const young = { authorDisplay: 'name', visibility: 'public', young: true }
    expect(check(young)).toEqual(surname)
    expect(check({ ...young, noSurnameConfirmed: true })).toEqual({})
    expect(check({ ...young, visibility: 'school' })).toEqual({})
    expect(check({ ...young, files: 0, links: [{ url: 'https://youtu.be/x' }] })).toEqual({})
  })

  it('asks a teammate about the surname of the author', () => {
    const teammate = { authorDisplay: 'pseudonym', isAuthor: false }
    expect(check(teammate)).toEqual({ noSurname: 'projects.builder.noSurnameAuthorRequired' })
    expect(check({ ...teammate, noSurnameConfirmed: true })).toEqual({})
  })
})

describe('checkMaterials', () => {
  const values = { ...ready, authorDisplay: 'pseudonym', noSurnameConfirmed: true } as const

  it('asks a team for less than a work: the title is ours and there is no subject', () => {
    expect(checkMaterials(values)).toEqual({})
    expect(keys(checkMaterials({ ...values, description: '', files: 0, noSurnameConfirmed: false }))).toEqual({
      description: 'errors.description_too_short',
      files: 'errors.file_or_link_required',
    })
    const surname = { noSurname: 'projects.builder.noSurnameRequired' }
    expect(keys(checkMaterials({ ...values, noSurnameConfirmed: false }))).toEqual(surname)
    const young = { ...values, authorDisplay: 'name', visibility: 'public', young: true } as const
    expect(keys(checkMaterials({ ...young, noSurnameConfirmed: false }))).toEqual(surname)
    expect(checkMaterials(young)).toEqual({})
  })
})

describe('the files of a work', () => {
  const path = buildStoragePath(work, 'application/pdf')
  const file = {
    workId: work,
    storagePath: path,
    fileName: 'Отчёт.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 1000,
    sortOrder: 0,
  }
  const attach = (change: Record<string, unknown>) => attachFileSchema.safeParse({ ...file, ...change })

  it('attaches an object of this work', () => {
    expect(attach({}).data).toEqual(file)
  })

  it('refuses a path that is not ours', () => {
    expect(attach({ storagePath: path.replace(work, other) }).success).toBe(false)
    expect(attach({ storagePath: `${work}/Отчёт.pdf` }).success).toBe(false)
    expect(attach({ storagePath: path.replace('.pdf', '.png') }).success).toBe(false)
    expect(attach({ mimeType: 'image/png' }).success).toBe(false)
    expect(attach({ mimeType: 'image/svg+xml' }).success).toBe(false)
  })

  it('takes 1 byte to 20 MB', () => {
    const max = 20 * 1024 * 1024
    expect([0, 1, max, max + 1, 1.5].map((sizeBytes) => attach({ sizeBytes }).success)).toEqual([
      false,
      true,
      true,
      false,
      false,
    ])
  })

  it('cleans the name and gives it the extension of the type', () => {
    expect(attach({ fileName: '../../тайна/От\u0000чёт.PDF' }).data?.fileName).toBe('Отчёт.PDF')
    expect(attach({ fileName: '' }).data?.fileName).toBe('file.pdf')
    const photo = { storagePath: buildStoragePath(work, 'image/jpeg'), mimeType: 'image/jpeg', fileName: 'Схема.png' }
    expect(attach(photo).data?.fileName).toBe('Схема.jpg')
    expect([...attach({ fileName: `${n(300)}.pdf` }).data!.fileName]).toHaveLength(200)
  })

  it('renames a file; a slash is a letter there, not a folder', () => {
    const rename = (fileName: string) => renameFileSchema.safeParse({ fileId: other, fileName })
    expect(rename('  Отчёт   12/2026 ').data).toEqual({ fileId: other, fileName: 'Отчёт 12-2026' })
    expect(rename('Отчёт\\финал').data?.fileName).toBe('Отчёт-финал')
    for (const empty of ['', '   ', '\u200B', '...'])
      expect(fieldErrors(rename(empty).error!)).toEqual({ fileName: { key: 'projects.builder.errFileName' } })
  })

  it('orders at most 20 different files', () => {
    const id = (i: number) => `52000000-0000-4000-a000-0000000000${String(i).padStart(2, '0')}`
    const order = (ids: string[]) => reorderFilesSchema.safeParse({ workId: work, orderedIds: ids }).success
    expect(order(Array.from({ length: 20 }, (_, i) => id(i)))).toBe(true)
    expect(order(Array.from({ length: 21 }, (_, i) => id(i)))).toBe(false)
    expect(order([id(1), id(1)])).toBe(false)
    expect(order([])).toBe(false)
  })

  it('takes a JPEG of this work as the cover, or nothing', () => {
    const cover = (coverPath: unknown) => coverSchema.safeParse({ workId: work, coverPath }).success
    expect(cover(buildStoragePath(work, 'image/jpeg'))).toBe(true)
    expect(cover(null)).toBe(true)
    expect(cover(buildStoragePath(other, 'image/jpeg'))).toBe(false)
    expect(cover(buildStoragePath(work, 'image/png'))).toBe(false)
    expect(cover(undefined)).toBe(false)
  })
})

describe('the small inputs', () => {
  it('sends a work, with or without a teacher', () => {
    const sent = { workId: work, version, noSurnameConfirmed: true }
    expect(submitWorkSchema.parse(sent)).toEqual(sent)
    expect(submitWorkSchema.parse({ ...sent, reviewerId: null }).reviewerId).toBeUndefined()
    expect(submitWorkSchema.parse({ ...sent, reviewerId: other }).reviewerId).toBe(other)
    for (const wrong of [{ noSurnameConfirmed: 'yes' }, { version: undefined }, { version: 'v1' }])
      expect(submitWorkSchema.safeParse({ ...sent, ...wrong }).success).toBe(false)
  })

  it('changes the visibility, the signature or both, but not nothing', () => {
    expect(workPrivacySchema.parse({ workId: work, visibility: 'public' })).toEqual({
      workId: work,
      visibility: 'public',
    })
    expect(workPrivacySchema.safeParse({ workId: work, authorDisplay: 'anonymous' }).success).toBe(true)
    expect(workPrivacySchema.safeParse({ workId: work }).success).toBe(false)
    expect(workPrivacySchema.safeParse({ workId: work, visibility: 'everybody' }).success).toBe(false)
  })

  it('takes ids', () => {
    expect(workIdSchema.safeParse({ workId: work }).success).toBe(true)
    expect(workIdSchema.safeParse({ workId: "1' or 1=1" }).success).toBe(false)
    expect(fileIdSchema.safeParse({ fileId: work }).success).toBe(true)
    expect(workFileUrlSchema.parse({ workId: work, fileId: other, download: true })).toEqual({
      workId: work,
      fileId: other,
      download: true,
    })
  })
})
