import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockDb, refused, type Answer, type Query } from '../teams/mock-db'

// The Server Actions on works (P4 §5.5): what a save writes, what a second tap finds, which mistakes the server answers by
// itself, and that whatever stops half way leaves a work that can still be used.
const me = '22222222-2222-4222-8222-222222222222'
const mate = '33333333-3333-4333-8333-333333333333'
const id = '50000000-0000-4000-a000-000000000001'
const other = '50000000-0000-4000-a000-000000000002'
const team = '30000000-0000-4000-a000-000000000001'
const hackathon = '40000000-0000-4000-a000-000000000001'
const file1 = '60000000-0000-4000-a000-000000000001'
const file2 = '60000000-0000-4000-a000-000000000002'
const file3 = '60000000-0000-4000-a000-000000000003'
const pathOf = (file: string, ext = 'pdf') => `${id}/${file}.${ext}`
const student = { id: me, role: 'student', schoolId: 's', grade: 10, locale: 'ru', isStudentMember: true }
/** `updated_at` as PostgREST writes it: what the page has seen, and what somebody else has made of it since */
const seen = '2026-12-10T04:59:00.123456+00:00'
const since = '2026-12-10T04:59:30.5+00:00'
let viewer: typeof student

type Objects = Promise<{ data: { name: string }[] | null; error: Error | null }>
const db = mockDb()
const list = vi.fn<(folder: string) => Objects>()
const remove = vi.fn<(paths: string[]) => Objects>()
const track = vi.fn<(event: string, props: unknown, who: unknown) => Promise<void>>()
const flushTelegram = vi.fn()
const refresh = vi.fn()
/** Everything that reached the database or Storage, in its order */
const steps: string[] = []

const client = {
  ...db.client,
  from: (table: string) => {
    const chain = db.client.from(table)
    return Object.assign(chain, { not: (column: string, _is: 'is', value: null) => chain.neq(column, value) })
  },
  storage: { from: () => ({ list, remove }) },
}
vi.mock('next/server', () => ({ after: (fn: () => unknown) => fn() }))
vi.mock('next/cache', () => ({ refresh }))
vi.mock('next/navigation', () => ({
  redirect: (to: string, type = 'push') => {
    throw new Error(`REDIRECT ${type} ${to}`)
  },
}))
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => client }))

const a = await import('@/features/works/actions')

/** Answers by table and operation; a function sees the query. */
const database = (answers: Record<string, Answer | ((query: Query) => Answer)>) =>
  db.answer.mockImplementation((query) => {
    steps.push(`${query.op} ${query.table}`)
    const found = answers[`${query.table} ${query.op}`]
    return typeof found === 'function' ? found(query) : found
  })
const DONE = { ok: true, data: undefined }
const errorOf = (result: unknown) => {
  const { error } = result as { error?: { key: string; field?: string } }
  return error ? [error.key, ...(error.field ? [error.field] : [])] : result
}
const values = () => db.writes().map((query) => query.values)

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ now: new Date('2026-12-10T05:00:00Z'), toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db.queries.length = 0
  steps.length = 0
  viewer = student
  list.mockImplementation(async () => {
    steps.push('list objects')
    return { data: [], error: null }
  })
  remove.mockImplementation(async () => {
    steps.push('remove objects')
    return { data: [], error: null }
  })
})

describe('saveWorkDraft', () => {
  const input = { type: 'project', title: 'Чистая вода' }
  const inserted = { 'works insert': { data: { id: other, updated_at: 'v1' } } }
  const updated = { 'works update': { data: [{ id, updated_at: 'v2' }] } }
  /** The save of a draft that the browser knows */
  const old = { id, version: seen, ...input }

  it('makes a draft of what the form has sent and re-renders nothing', async () => {
    database(inserted)
    const form = {
      ...input,
      title: '  Чистая   вода ',
      description: 'слово '.repeat(100),
      subject: '',
      tags: ['#Вода', 'вода'],
      links: [{ url: 'https://youtu.be/x' }],
      hackathonId: hackathon,
    }
    expect(await a.saveWorkDraft(form)).toEqual({ ok: true, data: { id: other, version: 'v1' } })
    const [row] = values() as [Record<string, unknown>]
    // Neither the author nor the school, and no signature that nobody has chosen: the trigger fills them in
    expect(row).toEqual({
      type: 'project',
      title: 'Чистая вода',
      body: 'слово '.repeat(100).trim(),
      summary: expect.stringMatching(/^слово .{1,279}…$/),
      subject: null,
      tags: ['вода'],
      links: [{ url: 'https://youtu.be/x', label: 'youtu.be', kind: 'video' }],
      hackathon_id: hackathon,
    })
    expect(refresh).not.toHaveBeenCalled()
    expect(track).not.toHaveBeenCalled()
  })

  it('signs a new work of a team with the pseudonym, unless the student has chosen', async () => {
    database(inserted)
    await a.saveWorkDraft({ ...input, teamId: team })
    await a.saveWorkDraft({ ...input, teamId: team, authorDisplay: 'name' })
    expect(values()).toMatchObject([{ author_display: 'pseudonym' }, { author_display: 'name' }])
  })

  it('a later save touches only the fields that came with it', async () => {
    database(updated)
    const answer = await a.saveWorkDraft({ ...old, description: '' })
    expect(answer).toEqual({ ok: true, data: { id, version: 'v2' } })
    // Only on the version that the browser has seen
    const filters = { id, updated_at: seen }
    expect(db.queries).toEqual([
      { table: 'works', op: 'update', values: { ...input, body: null, summary: null }, filters },
    ])
    expect(Object.keys(values()[0] as object)).toEqual(['type', 'title', 'body', 'summary'])

    await a.saveWorkDraft({ id, version: seen, tags: ['вода'] })
    expect(values()[1]).toEqual({ tags: ['вода'] })
  })

  describe('others may have the same draft open', () => {
    const row = {
      status: 'draft',
      team_id: team as string | null,
      type: 'project',
      title: 'Чистая вода',
      summary: 'Их',
      body: 'Их текст' as string | null,
      subject: null,
      tags: ['лёд'],
      links: [{ url: 'https://youtu.be/x', label: 'Моё видео', kind: 'other' }],
      visibility: 'school',
      author_display: 'pseudonym',
      updated_at: since,
    }
    const there = (change: Partial<typeof row> = {}) =>
      database({ 'works update': { data: [] }, 'works select': { data: { ...row, ...change } } })

    it('writes nothing over a newer version and says what the draft has now', async () => {
      const newer = {
        type: 'project',
        title: 'Чистая вода',
        description: 'Их текст',
        subject: '',
        tags: ['лёд'],
        links: [{ url: 'https://youtu.be/x', label: 'youtu.be', kind: 'video' }],
        visibility: 'school',
        authorDisplay: 'pseudonym',
      }
      const answer = { ok: true, data: { id, version: since, newer } }
      there()
      expect(await a.saveWorkDraft({ ...old, description: 'Мой текст' })).toEqual(answer)
      expect(db.queries.map(({ op, filters }) => [op, filters])).toEqual([
        ['update', { id, updated_at: seen }],
        ['select', { id }],
      ])
      // Whatever else is wrong with that save is said once it is written on the version of today
      expect(await a.saveWorkDraft({ ...old, authorDisplay: 'anonymous' })).toEqual(answer)
      expect(console.error).not.toHaveBeenCalled()
    })

    it('a save without a field only asks for a newer version', async () => {
      there()
      const ask = (version: string) => a.saveWorkDraft({ id, version })
      expect(await ask(seen)).toMatchObject({ ok: true, data: { version: since, newer: { description: 'Их текст' } } })
      expect(await ask(since)).toEqual({ ok: true, data: { id, version: since } })
      expect(db.writes()).toEqual([])
      there({ status: 'submitted' })
      expect(errorOf(await ask(since))).toEqual(['errors.forbidden'])
    })

    it('needs to know which version the browser has seen', async () => {
      for (const version of [undefined, null, 'yesterday'])
        expect(errorOf(await a.saveWorkDraft({ ...old, version }))).toEqual(['errors.invalid_input', 'version'])
      expect(db.queries).toEqual([])
    })

    it('no answer from the database is no refusal: the browser tries again', async () => {
      database({ 'works update': { data: [] }, 'works select': refused('fetch failed', '') })
      expect(errorOf(await a.saveWorkDraft(old))).toEqual(['errors.generic'])
    })
  })

  describe('a second attempt, when the answer to the first one got lost', () => {
    const title = 'Вода, "воздух" (2026)'
    const again = { ...input, lostTitles: ['Что-то ещё', `  ${title} `] }
    /** As the first attempt has made it: nobody has touched it since */
    const lost = {
      id,
      title,
      type: 'project',
      summary: 'Цель',
      body: 'Цель',
      subject: null,
      tags: ['вода'],
      links: [{ kind: 'video', url: 'https://youtu.be/x', label: 'youtu.be' }],
      visibility: 'school',
      author_display: 'pseudonym',
      hackathon_id: null as string | null,
      team_id: null as string | null,
      created_at: seen,
      updated_at: seen,
      work_files: [] as object[],
    }
    const there = (change: Partial<typeof lost> = {}, answers = {}) =>
      database({
        ...inserted,
        ...updated,
        'works select': {
          data: [
            { ...lost, id: other, title: 'Не она' },
            { ...lost, ...change },
          ],
        },
        ...answers,
      })

    it('goes on with the draft that the first one has made', async () => {
      there()
      expect(await a.saveWorkDraft(again)).toEqual({ ok: true, data: { id, version: 'v2' } })
      expect(steps).toEqual(['select works', 'update works'])
      // Only mine, only a draft, only of the last minutes; and only as long as nobody else has written in it
      expect(db.queries.map(({ filters }) => filters)).toEqual([
        { author_id: me, status: 'draft', 'created_at>': '2026-12-10T04:50:00.000Z' },
        { id, updated_at: seen },
      ])
    })

    it('writes nothing when everything it brings is there', async () => {
      const same = {
        ...{ type: 'project', title: `${title} `, description: 'Цель ', subject: '', tags: ['#Вода'] },
        ...{ links: [{ url: 'https://youtu.be/x' }], visibility: 'school', authorDisplay: 'pseudonym' },
        ...{ hackathonId: null, lostTitles: [title] },
      }
      // The answer to the second one got lost too, so the row is not what the first one has made
      there({ updated_at: since })
      expect(await a.saveWorkDraft(same)).toEqual({ ok: true, data: { id, version: since } })
      expect(steps).toEqual(['select works'])
      // A field that it does not bring may have anything
      expect(await a.saveWorkDraft({ type: 'project', title, lostTitles: [title] })).toMatchObject({ data: { id } })
      expect(db.writes()).toEqual([])
      for (const change of [{ teamId: team }, { visibility: 'private' }, { description: '' }]) {
        steps.length = 0
        await a.saveWorkDraft({ ...same, ...change })
        expect(steps).toEqual(['select works', 'insert works'])
      }
    })

    it.each<[string, Partial<typeof lost>, object?]>([
      ['the student has gone on writing in it on another page', { body: 'Цель и метод', updated_at: since }],
      ['the student has gone on with it in that very moment', {}, { 'works update': { data: [] } }],
      ['it has a file', { work_files: [{ id: file1 }] }],
      ['it is for a hackathon, and this work is not', { hackathon_id: hackathon }],
    ])('makes a draft of its own and leaves the other one as it is: %s', async (_, change, answers) => {
      there(change, answers)
      expect(await a.saveWorkDraft(again)).toEqual({ ok: true, data: { id: other, version: 'v1' } })
      expect(values().at(-1)).toMatchObject(input)
      expect(db.writes().filter(({ op, filters }) => op === 'update' && filters.updated_at !== seen)).toEqual([])
      expect(steps.at(-1)).toBe('insert works')
      expect(steps).toHaveLength(answers ? 3 : 2)
    })

    it('does not begin another one when the database gives no clear answer', async () => {
      there({}, { 'works update': refused('fetch failed', '') })
      expect(errorOf(await a.saveWorkDraft(again))).toEqual(['errors.generic'])
      expect(steps).toEqual(['select works', 'update works'])
    })
  })

  it('looks for no lost draft once the browser knows the id', async () => {
    database(updated)
    await a.saveWorkDraft({ ...old, lostTitles: ['Чистая вода'] })
    expect(steps).toEqual(['update works'])
  })

  it('names every mistake of the form before the database is asked', async () => {
    expect(await a.saveWorkDraft({ type: null, title: 'Ой', links: [{ url: 'http://x.kz' }] })).toEqual({
      ok: false,
      error: {
        key: 'projects.builder.errType',
        field: 'type',
        more: [
          { key: 'projects.builder.errTitle', field: 'title' },
          { key: 'projects.builder.linkHttps', field: 'links' },
        ],
      },
    })
    expect(db.queries).toEqual([])
  })

  it('a work with a team is never anonymous, from whichever side somebody comes', async () => {
    const noAnonymous = ['projects.builder.teamNoAnonymous', 'authorDisplay']
    expect(errorOf(await a.saveWorkDraft({ ...input, teamId: team, authorDisplay: 'anonymous' }))).toEqual(noAnonymous)
    expect(db.queries).toEqual([])

    const kept = (row: object) =>
      database({ 'works update': { data: [] }, 'works select': { data: { ...row, updated_at: seen } } })
    kept({ status: 'draft', team_id: team, author_display: 'name' })
    expect(errorOf(await a.saveWorkDraft({ ...old, authorDisplay: 'anonymous' }))).toEqual(noAnonymous)
    expect(db.queries[0]!.filters).toEqual({ id, updated_at: seen, team_id: null })

    kept({ status: 'needs_revision', team_id: null, author_display: 'anonymous' })
    expect(errorOf(await a.saveWorkDraft({ ...old, teamId: team }))).toEqual([
      'projects.builder.anonymousNoTeam',
      'teamId',
    ])
    expect(db.queries[2]!.filters).toEqual({ id, updated_at: seen, 'author_display!': 'anonymous' })

    // Refused for another reason: nothing is said about the signature
    kept({ status: 'draft', team_id: team, author_display: 'name' })
    expect(errorOf(await a.saveWorkDraft(old))).toEqual(['errors.forbidden'])
  })

  it.each([
    ['somebody else', null],
    ['a work that was sent', { status: 'submitted', team_id: team, author_display: 'name', updated_at: since }],
  ])('refuses %s', async (_, row) => {
    database({ 'works update': { data: [] }, 'works select': { data: row } })
    expect(errorOf(await a.saveWorkDraft(old))).toEqual(['errors.forbidden'])
  })

  it('answers with the words for a refusal and logs nothing but its code', async () => {
    database({ 'works insert': refused('not_a_verified_student', '42501') })
    expect(errorOf(await a.saveWorkDraft(input))).toEqual(['errors.not_a_verified_student'])
    database({ 'works update': refused('new row violates check constraint "works_title_check"', '23514') })
    expect(errorOf(await a.saveWorkDraft(old))).toEqual(['errors.invalid_input'])
    expect(vi.mocked(console.error).mock.calls).toEqual([
      [{ scope: 'works.create', code: '42501' }],
      [{ scope: 'works.save', code: '23514' }],
    ])
  })
})

describe('the files of a work', () => {
  const upload = {
    workId: id,
    storagePath: pathOf(file1),
    fileName: 'папка/Отчёт.docx',
    mimeType: 'application/pdf',
    sizeBytes: 10,
    sortOrder: 3,
  }

  it('attachWorkFile writes the row, and the name ends as its type does', async () => {
    database({ 'work_files insert': { data: { id: file1 } } })
    expect(await a.attachWorkFile(upload)).toEqual({ ok: true, data: { id: file1 } })
    expect(values()).toEqual([
      {
        work_id: id,
        storage_path: pathOf(file1),
        file_name: 'Отчёт.pdf',
        mime_type: 'application/pdf',
        size_bytes: 10,
        sort_order: 3,
      },
    ])
  })

  it.each([
    ['the path is taken', refused('duplicate key value violates unique constraint', '23505')],
    // The trigger counts before the constraint looks
    ['it was the 20th file', refused('too_many_files')],
    ['the connection broke', { error: { code: '', message: 'TypeError: fetch failed' } }],
  ])('attachWorkFile finds the row of an earlier attempt when %s', async (_, answer) => {
    database({ 'work_files insert': answer, 'work_files select': { data: { id: file1 } } })
    expect(await a.attachWorkFile(upload)).toEqual({ ok: true, data: { id: file1 } })
    expect(db.queries[1]!.filters).toEqual({ storage_path: pathOf(file1) })
    expect(console.error).not.toHaveBeenCalled()
  })

  it('attachWorkFile refuses with the words of the database, and a foreign path without asking it', async () => {
    for (const word of ['too_many_files', 'storage_quota_exceeded']) {
      database({ 'work_files insert': refused(word) })
      expect(errorOf(await a.attachWorkFile(upload))).toEqual([`errors.${word}`])
    }
    db.queries.length = 0
    for (const storagePath of [`${other}/${file1}.pdf`, pathOf(file1, 'exe'), `${id}/../${other}/${file1}.pdf`])
      expect(errorOf(await a.attachWorkFile({ ...upload, storagePath }))).toEqual([
        'errors.invalid_input',
        'storagePath',
      ])
    expect(db.queries).toEqual([])
  })

  it('renameWorkFile keeps the end that belongs to the stored type', async () => {
    database({
      'work_files select': { data: { mime_type: 'image/jpeg' } },
      'work_files update': { data: [{ id: file1 }] },
    })
    expect(await a.renameWorkFile({ fileId: file1, fileName: 'Опыт 12/2026.pdf' })).toEqual(DONE)
    expect(values()).toEqual([{ file_name: 'Опыт 12-2026.jpg' }])
  })

  it('renameWorkFile: a file that is not there and one that may not be changed read the same', async () => {
    const rename = async () => errorOf(await a.renameWorkFile({ fileId: file1, fileName: 'Новое' }))
    database({ 'work_files select': { data: null } })
    expect(await rename()).toEqual(['errors.forbidden'])
    expect(db.writes()).toEqual([])
    database({ 'work_files select': { data: { mime_type: 'image/jpeg' } }, 'work_files update': { data: [] } })
    expect(await rename()).toEqual(['errors.forbidden'])
  })

  const stored = [
    { id: file1, sort_order: 1 },
    { id: file2, sort_order: 2 },
    { id: file3, sort_order: 7 },
  ]
  it('reorderWorkFiles writes only the places that change', async () => {
    database({ 'work_files select': { data: stored }, 'work_files update': { data: [{}] } })
    expect(await a.reorderWorkFiles({ workId: id, orderedIds: [file1, file3, file2] })).toEqual(DONE)
    expect(db.writes().map(({ values, filters }) => [filters.id, values])).toEqual([
      [file3, { sort_order: 2 }],
      [file2, { sort_order: 3 }],
    ])
  })

  it.each([
    ['one is missing', [file1, file2]],
    ['one is of another work', [file1, file2, other]],
    ['one has been removed meanwhile', [file1, file2, file3, other]],
  ])('reorderWorkFiles moves nothing when %s', async (_, orderedIds) => {
    database({ 'work_files select': { data: stored } })
    expect(errorOf(await a.reorderWorkFiles({ workId: id, orderedIds }))).toEqual(['projects.files.changed'])
    expect(db.writes()).toEqual([])
  })

  it('reorderWorkFiles refuses the files of somebody else, and those of a work that was sent', async () => {
    const reorder = async () => errorOf(await a.reorderWorkFiles({ workId: id, orderedIds: [file2, file1, file3] }))
    database({ 'work_files select': { data: [] } })
    expect(await reorder()).toEqual(['errors.forbidden'])
    database({ 'work_files select': { data: stored }, 'work_files update': { data: [] } })
    expect(await reorder()).toEqual(['errors.forbidden'])
  })

  const removed = { data: [{ storage_path: pathOf(file1, 'jpg') }] }
  it('removeWorkFile takes the row, then the object', async () => {
    database({ 'work_files delete': removed })
    expect(await a.removeWorkFile({ fileId: file1 })).toEqual(DONE)
    expect(steps).toEqual(['delete work_files', 'remove objects'])
    expect(remove).toHaveBeenCalledWith([pathOf(file1, 'jpg')])
  })

  it('removeWorkFile: the file is out of the work even when Storage does not answer', async () => {
    database({ 'work_files delete': removed })
    remove.mockResolvedValue({ data: null, error: new Error('no answer') })
    expect(await a.removeWorkFile({ fileId: file1 })).toEqual(DONE)
    expect(console.error).toHaveBeenCalledWith({ scope: 'works.objects', code: 'Error' })
  })

  it('removeWorkFile: a second tap is fine, a file that is still there was refused', async () => {
    database({ 'work_files delete': { data: [] }, 'work_files select': { data: null } })
    expect(await a.removeWorkFile({ fileId: file1 })).toEqual(DONE)
    database({ 'work_files delete': { data: [] }, 'work_files select': { data: { id: file1 } } })
    expect(errorOf(await a.removeWorkFile({ fileId: file1 }))).toEqual(['errors.forbidden'])
    expect(remove).not.toHaveBeenCalled()
  })

  const covered = (cover: string | null, saved = true) => ({
    'works select': { data: { cover_path: cover, work_files: [{ storage_path: pathOf(file1, 'jpg') }] } },
    'works update': { data: saved ? [{ id }] : [] },
  })
  it.each([
    ['a new cover takes the place of the old object', pathOf(file2, 'jpg'), pathOf(file3, 'jpg'), true],
    ['null takes the cover away, and its object', pathOf(file2, 'jpg'), null, true],
    ['the same cover twice loses nothing', pathOf(file2, 'jpg'), pathOf(file2, 'jpg'), false],
    ['a photo of the work stays when it is no longer the cover', pathOf(file1, 'jpg'), null, false],
    ['the first cover has nothing to remove', null, pathOf(file3, 'jpg'), false],
  ])('setWorkCover: %s', async (_, before, coverPath, goes) => {
    database(covered(before))
    expect(await a.setWorkCover({ workId: id, coverPath })).toEqual(DONE)
    expect(values()).toEqual([{ cover_path: coverPath }])
    expect(remove.mock.calls).toEqual(goes ? [[[before]]] : [])
  })

  it('setWorkCover keeps the old object when the change was refused', async () => {
    database(covered(pathOf(file2, 'jpg'), false))
    expect(errorOf(await a.setWorkCover({ workId: id, coverPath: null }))).toEqual(['errors.forbidden'])
    expect(remove).not.toHaveBeenCalled()
  })
})

describe('submitWork', () => {
  const ready = {
    author_id: me,
    type: 'project',
    title: 'Чистая вода',
    body: 'я'.repeat(100) as string | null,
    subject: 'chemistry' as string | null,
    tags: ['вода'],
    links: [],
    status: 'draft',
    visibility: 'public',
    author_display: 'pseudonym',
    public_author_label: 'qadam-1a2b' as string | null,
    hackathon_id: null as string | null,
    revision_count: 0,
    submitted_at: null as string | null,
    updated_at: seen,
    work_files: [{ id: file1 }, { id: file2 }],
  }
  /** `sent`: the authors of the other works that this student sees and that were ever sent */
  const saved = (work: Partial<typeof ready> | null, sent: string[] = []) =>
    database({
      'works select': ({ columns }) =>
        columns === 'author_id'
          ? { data: sent.map((author_id) => ({ author_id })) }
          : { data: work && { ...ready, ...work } },
    })
  const send = (more: object = {}) => a.submitWork({ workId: id, version: seen, noSurnameConfirmed: true, ...more })

  it('sends the work, wakes the teacher and counts the event with its listed properties only', async () => {
    saved({})
    expect(await send({ reviewerId: mate })).toEqual({ ok: true, data: { firstSubmit: true } })
    expect(db.rpc.mock.calls).toEqual([['submit_work', { p_work_id: id, p_reviewer_id: mate }]])
    const props = {
      type: 'project',
      round: 1,
      files_bucket: '2-5',
      visibility: 'public',
      author_display: 'pseudonym',
    }
    const who = { userId: me, role: 'student', schoolId: 's', grade: 10, locale: 'ru' }
    expect(track.mock.calls).toEqual([['work_submitted', props, who]])
    expect(flushTelegram).toHaveBeenCalledOnce()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('counts the rounds as the student sees them', async () => {
    for (const work of [
      { status: 'needs_revision', revision_count: 0 },
      { status: 'draft', revision_count: 1 }, // withdrawn in the second round
      { status: 'needs_revision', revision_count: 1 },
    ]) {
      saved(work)
      await send()
    }
    expect(track.mock.calls.map(([, props]) => (props as { round: number }).round)).toEqual([2, 2, 3])
  })

  it.each([
    ['the very first work', {}, [], true],
    ['another one of mine was sent before', {}, [mate, me], false],
    ['my team has sent one, but I have not', {}, [mate], true],
    ['this one was sent before and withdrawn', { submitted_at: '2026-12-09T05:00:00Z' }, [], false],
    ['the first work of the team, sent by me for its author', { author_id: mate }, [], true],
    // Nothing says who has sent the one before: better no celebration than the same one with every work of the team
    ['the next work of the team', { author_id: mate }, [mate], false],
  ])('firstSubmit: %s', async (_, work, sent, firstSubmit) => {
    saved(work, sent)
    expect(await send()).toEqual({ ok: true, data: { firstSubmit } })
    const others = db.queries.find(({ columns }) => columns === 'author_id')!
    expect(others.filters).toEqual({ 'id!': id, 'submitted_at!': null })
  })

  it('firstSubmit: no celebration when it is not known', async () => {
    database({
      'works select': ({ columns }) => (columns === 'author_id' ? refused('fetch failed', '') : { data: ready }),
    })
    expect(await send()).toEqual({ ok: true, data: { firstSubmit: false } })
  })

  it('checks every rule again and names all mistakes, top to bottom', async () => {
    saved({ body: 'я'.repeat(99), subject: null, work_files: [] })
    expect(await send()).toEqual({
      ok: false,
      error: {
        key: 'errors.description_too_short',
        field: 'description',
        more: [
          { key: 'projects.builder.errSubject', field: 'subject' },
          { key: 'errors.file_or_link_required', field: 'files' },
        ],
      },
    })
    expect(db.rpc).not.toHaveBeenCalled()
    expect(track).not.toHaveBeenCalled()
  })

  it('asks for the box only when the signature hides the name and there are files', async () => {
    const box = async (work: Partial<typeof ready>) => {
      saved(work)
      return errorOf(await send({ noSurnameConfirmed: false }))
    }
    const asked = ['projects.builder.noSurnameRequired', 'noSurname']
    const fine = { ok: true, data: { firstSubmit: true } }
    expect(await box({ author_display: 'pseudonym' })).toEqual(asked)
    expect(await box({ author_display: 'anonymous' })).toEqual(asked)
    expect(await box({ author_display: 'name' })).toEqual(fine)
    expect(await box({ work_files: [], links: [{ url: 'https://youtu.be/x' }] as never })).toEqual(fine)

    // Grades 5–8 under their name: outsiders read «Автор скрыт», whoever of the team sends the work (docs/01 §7.5)
    const young = { author_id: mate, author_display: 'name', public_author_label: null }
    expect(await box({ ...young, author_id: me })).toEqual(asked)
    expect(await box(young)).toEqual(['projects.builder.noSurnameAuthorRequired', 'noSurname'])
    expect(await box({ ...young, visibility: 'school' })).toEqual(fine)
  })

  it('asks nobody for the subject of the final materials', async () => {
    saved({ subject: null, hackathon_id: hackathon })
    expect((await send()).ok).toBe(true)
  })

  it('a second tap finds the work sent: nothing is sent or counted twice', async () => {
    saved({ status: 'submitted', submitted_at: '2026-12-10T05:00:00Z' })
    expect(await send()).toEqual({ ok: true, data: { firstSubmit: true } })
    expect(refresh).toHaveBeenCalledOnce()
    expect(db.rpc).not.toHaveBeenCalled()
    expect(track).not.toHaveBeenCalled()
    expect(flushTelegram).not.toHaveBeenCalled()
  })

  it('sends nothing that whoever sends it has not seen, and reads the page again', async () => {
    saved({ updated_at: since, body: null }) // what is missing now is not said about the text on the page
    expect(await send()).toEqual({ ok: false, error: { key: 'projects.builder.draftChanged', field: undefined } })
    expect(refresh).toHaveBeenCalledOnce()
    expect(db.rpc).not.toHaveBeenCalled()
    expect(await send({ version: since })).toMatchObject({ error: { field: 'description' } })
    expect(errorOf(await send({ version: undefined }))).toEqual(['errors.invalid_input', 'version'])
  })

  it('asks no teacher of a school that does not confirm the student any more', async () => {
    viewer = { ...student, isStudentMember: false }
    saved({})
    expect(errorOf(await send())).toEqual(['errors.not_a_verified_student'])
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('a page that is older than the decision of the teacher is read again', async () => {
    saved({ status: 'reviewed' })
    expect(errorOf(await send())).toEqual(['errors.invalid_transition'])
    // Editable when it was read, and sent by the team a moment later
    saved({})
    db.rpc.mockReturnValue(refused('forbidden', '42501'))
    expect(errorOf(await send())).toEqual(['errors.invalid_transition'])
    expect(refresh).toHaveBeenCalledTimes(2)
    expect(track).not.toHaveBeenCalled()
  })

  it.each([
    ['description_too_short', 'description'],
    ['file_or_link_required', 'files'],
    ['reviewer_invalid', 'reviewerId'],
    ['rate_limited', undefined],
  ])('%s of the database is shown at its field', async (word, field) => {
    saved({})
    db.rpc.mockReturnValue(refused(word))
    expect(errorOf(await send())).toEqual([`errors.${word}`, ...(field ? [field] : [])])
    expect(flushTelegram).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('is for the author and the team only: teachers read a work that was sent', async () => {
    saved(null)
    expect(errorOf(await send())).toEqual(['errors.forbidden'])
    viewer = { ...student, role: 'teacher' }
    saved({ status: 'submitted' })
    expect(errorOf(await send())).toEqual(['errors.forbidden'])
  })
})

describe('withdrawWork', () => {
  const withdraw = () => a.withdrawWork({ workId: id })

  it('brings the draft back and tells nobody', async () => {
    expect(await withdraw()).toEqual(DONE)
    expect(db.rpc.mock.calls).toEqual([['withdraw_work', { p_work_id: id }]])
    expect(refresh).toHaveBeenCalledOnce()
    expect(flushTelegram).not.toHaveBeenCalled()
  })

  it.each([
    ['draft', DONE],
    ['submitted', ['projects.lockedFinal']], // the final materials of a hackathon
    ['reviewed', ['errors.not_withdrawable']],
    ['needs_revision', ['errors.not_withdrawable']],
  ])('not_withdrawable and the work is %s', async (status, answer) => {
    database({ 'works select': { data: { status } } })
    db.rpc.mockReturnValue(refused('not_withdrawable'))
    expect(errorOf(await withdraw())).toEqual(answer)
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('refuses somebody else', async () => {
    db.rpc.mockReturnValue(refused('forbidden', '42501'))
    expect(errorOf(await withdraw())).toEqual(['errors.forbidden'])
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('setWorkPrivacy', () => {
  const mine = {
    author_id: me,
    visibility: 'school',
    author_display: 'name',
    public_author_label: 'Дана О.' as string | null,
    team_id: null as string | null,
    work_files: [{ id: file1 }],
  }
  const change = (more: object) => a.setWorkPrivacy({ workId: id, ...more })
  const asked = ['projects.builder.noSurnameRequired', 'noSurname']

  it('a teammate changes who sees the work', async () => {
    database({ 'works select': { data: { ...mine, author_id: mate, team_id: team } } })
    expect(await change({ visibility: 'public' })).toEqual(DONE)
    expect(db.rpc.mock.calls).toEqual([
      ['set_work_visibility', { p_work_id: id, p_visibility: 'public', p_author_display: undefined }],
    ])
    expect(refresh).toHaveBeenCalledOnce()
  })

  it.each([
    ['a teammate signs', { ...mine, author_id: mate }, 'pseudonym', 'errors.only_author_changes_signature'],
    ['a team becomes anonymous', { ...mine, team_id: team }, 'anonymous', 'projects.builder.teamNoAnonymous'],
  ])('refuses when %s', async (_, work, authorDisplay, key) => {
    database({ 'works select': { data: work } })
    expect(errorOf(await change({ authorDisplay, noSurnameConfirmed: true }))).toEqual([key, 'authorDisplay'])
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('from the name to a hidden one: the files may still say who it was', async () => {
    database({ 'works select': { data: mine } })
    for (const authorDisplay of ['pseudonym', 'anonymous']) {
      expect(errorOf(await change({ authorDisplay }))).toEqual(asked)
      expect(errorOf(await change({ authorDisplay, noSurnameConfirmed: false }))).toEqual(asked)
    }
    expect(db.rpc).not.toHaveBeenCalled()
    expect(await change({ authorDisplay: 'pseudonym', noSurnameConfirmed: true })).toEqual(DONE)
  })

  it.each([
    ['the author', me, 'noSurnameRequired'],
    ['a teammate', mate, 'noSurnameAuthorRequired'],
  ])(
    'from the school to everybody, grades 5–8: the name goes there, too, whoever does it: %s',
    async (_, author_id, question) => {
      database({ 'works select': { data: { ...mine, author_id, public_author_label: null } } })
      expect(errorOf(await change({ visibility: 'public' }))).toEqual([`projects.builder.${question}`, 'noSurname'])
      expect(db.rpc).not.toHaveBeenCalled()
      expect(await change({ visibility: 'public', noSurnameConfirmed: true })).toEqual(DONE)
      expect(await change({ visibility: 'private' })).toEqual(DONE)
    },
  )

  const young = { ...mine, public_author_label: null }
  it.each([
    ['there are no files', { ...mine, work_files: [] }, { authorDisplay: 'anonymous' }],
    ['the name was hidden before', { ...mine, author_display: 'pseudonym' }, { authorDisplay: 'anonymous' }],
    ['the name is what everybody will read', { ...mine, author_display: 'anonymous' }, { authorDisplay: 'name' }],
    ['the files of grades 5–8 are none', { ...young, work_files: [] }, { visibility: 'public' }],
    ['their name was hidden there before', { ...young, visibility: 'public' }, { visibility: 'public' }],
    [
      'it was hidden from the school as well',
      { ...young, author_display: 'pseudonym', public_author_label: 'qadam-1a2b' },
      { visibility: 'public', authorDisplay: 'name' },
    ],
  ])('asks nothing when %s', async (_, work, changed) => {
    database({ 'works select': { data: work } })
    expect(await change(changed)).toEqual(DONE)
  })

  it('a work that is not there and one that is not mine read the same', async () => {
    database({ 'works select': { data: null } })
    for (const changed of [{ authorDisplay: 'name' }, { visibility: 'private' }])
      expect(errorOf(await change(changed))).toEqual(['errors.forbidden'])
    // Staff can read it, and the database refuses them
    database({ 'works select': { data: { ...mine, author_id: mate } } })
    db.rpc.mockReturnValue(refused('forbidden', '42501'))
    expect(errorOf(await change({ visibility: 'private' }))).toEqual(['errors.forbidden'])
  })
})

describe('deleteDraft', () => {
  const draft = {
    author_id: me,
    status: 'draft',
    hackathon_id: null as string | null,
    teams: null as object | null,
    hackathons: null as object | null,
  }
  const all = {
    'works select': { data: draft },
    'works update': { data: [{ id }] },
    'works delete': { data: [{ id }] },
  }
  const drop = () => a.deleteDraft({ workId: id })
  const mineAgain = 'REDIRECT replace /projects?seg=works&chip=mine'
  beforeEach(() =>
    list.mockImplementation(async () => {
      steps.push('list objects')
      return { data: [{ name: `${file1}.pdf` }, { name: `${file2}.jpg` }], error: null }
    }),
  )

  it('takes the objects before the row of the work: without it Storage would let nobody take them', async () => {
    database(all)
    await expect(drop()).rejects.toThrow(mineAgain)
    expect(refresh).toHaveBeenCalledOnce() // the lists behind it were read with the draft
    expect(steps).toEqual([
      'select works',
      'list objects',
      'update works',
      'delete work_files',
      'remove objects',
      'delete works',
    ])
    expect(db.writes()[0]!.values).toEqual({ cover_path: null })
    expect(list).toHaveBeenCalledWith(id, { limit: 1000 })
    expect(remove).toHaveBeenCalledWith([pathOf(file1), pathOf(file2, 'jpg')])
    // Sent in another tab a moment ago, it is no draft any more.
    expect(db.queries.at(-1)!.filters).toEqual({ id, status: 'draft' })
  })

  it('asks Storage for nothing when there are no objects', async () => {
    database(all)
    list.mockResolvedValue({ data: [], error: null })
    await expect(drop()).rejects.toThrow(mineAgain)
    expect(remove).not.toHaveBeenCalled()
  })

  it('a second tap leads to the same place', async () => {
    database({ 'works select': { data: null } })
    await expect(drop()).rejects.toThrow(mineAgain)
    expect(steps).toEqual(['select works'])
  })

  it.each([
    ['a teammate', { ...draft, author_id: mate }, 'errors.forbidden', 0],
    ['a work that was sent', { ...draft, status: 'submitted' }, 'errors.invalid_transition', 1],
  ])('refuses %s and touches nothing', async (_, work, key, refreshed) => {
    database({ ...all, 'works select': { data: work } })
    expect(errorOf(await drop())).toEqual([key])
    expect(steps).toEqual(['select works'])
    expect(refresh).toHaveBeenCalledTimes(refreshed)
  })

  describe('what a team collects for a hackathon', () => {
    const hour = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString()
    const materials = (running: object = {}, registered: string | null = hackathon) =>
      database({
        ...all,
        'works select': {
          data: {
            ...draft,
            hackathon_id: hackathon,
            teams: { hackathon_teams: registered && { hackathon_id: registered } },
            hackathons: { status: 'in_progress', submission_deadline: null, ends_at: hour(1), ...running },
          },
        },
      })

    it('stays while the hackathon takes it, also for its author, who has only opened it first', async () => {
      for (const running of [{}, { submission_deadline: hour(1), ends_at: hour(2) }]) {
        materials(running)
        expect(errorOf(await drop())).toEqual(['errors.forbidden'])
      }
      expect(db.writes()).toEqual([])
      expect(list).not.toHaveBeenCalled()
      expect(refresh).toHaveBeenCalledTimes(2) // the menu of the page still offers it
    })

    it.each([
      ['the time is over', () => materials({ submission_deadline: hour(-1), ends_at: hour(2) })],
      ['the hackathon has not begun', () => materials({ status: 'registration_open' })],
      ['the team is not in it any more', () => materials({}, null)],
      ['the team is in another one', () => materials({}, other)],
    ])('goes when %s', async (_, given) => {
      given()
      await expect(drop()).rejects.toThrow(mineAgain)
    })
  })

  it('a refusal of the database costs nothing', async () => {
    database({ ...all, 'works update': { data: [] } })
    expect(errorOf(await drop())).toEqual(['errors.forbidden'])
    expect(steps).toEqual(['select works', 'list objects', 'update works'])
    database({ ...all, 'works update': refused('forbidden', '42501') })
    expect(errorOf(await drop())).toEqual(['errors.forbidden'])
    expect(steps).not.toContain('delete work_files')
  })

  it('when Storage does not answer nothing has happened yet', async () => {
    database(all)
    list.mockResolvedValue({ data: null, error: new Error('no answer') })
    expect(errorOf(await drop())).toEqual(['errors.generic'])
    expect(db.writes()).toEqual([])
  })

  it('when the objects stay, the draft stays, and the next attempt finds them in the folder', async () => {
    database(all)
    remove.mockResolvedValueOnce({ data: null, error: new Error('no answer') })
    expect(errorOf(await drop())).toEqual(['errors.generic'])
    expect(steps).not.toContain('delete works')
    await expect(drop()).rejects.toThrow(mineAgain)
    expect(remove).toHaveBeenLastCalledWith([pathOf(file1), pathOf(file2, 'jpg')])
  })
})
