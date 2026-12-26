// Fresh works for specs that change data (P4 §9), on the local stack only. The service client writes the row past the RPCs,
// so a work can start in any status and nobody is told about it; its files really lie in the bucket.
import type { Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Database } from '../../../src/lib/supabase/types'
import { BINOM, createStudent, createTeacher, service, type TestUser } from './users'

type Tables = Database['public']['Tables']

/** One page of text, 590 bytes */
export const SAMPLE_PDF = path.join(__dirname, 'sample.pdf')
/** 320 × 200, four bars of colour, 1 kB */
export const SAMPLE_PNG = path.join(__dirname, 'sample.png')

const HOUR = 3_600_000
const BUCKET = 'work-files'
/** Long ago, so that a public work never pushes the seeded ones off the first screen of /explore */
const REVIEWED_AT = '2026-06-01T09:00:00Z'
const DESCRIPTION =
  'Собрали прибор из доступных деталей, проверили его в трёх кабинетах школы и сравнили показания за две недели.'

/** Authors whose works go with `dropWorks()`, those from the builder as well; `createWork` adds its own. */
export const authors: string[] = []

let teacherOfWorker: Promise<TestUser> | undefined
/** One verified teacher per worker, for the works of tests that do not sign in as their teacher */
const anyTeacher = () => (teacherOfWorker ??= createTeacher('verified'))

export type TestWork = Pick<Tables['works']['Row'], 'id' | 'title' | 'team_id'> & {
  author: TestUser
  /** Whose answer it has, or who is asked: a draft goes to this one too, and never to the seeded deputy head */
  teacher: TestUser
}

/** Follow from the options below */
type Derived = 'school_id' | 'author_id' | 'reviewer_id' | 'body' | 'summary'
type WorkOptions = Omit<Partial<Tables['works']['Insert']>, Derived> & {
  /** A new student of grade 10 by default */
  author?: TestUser
  teacher?: TestUser
  /** Makes a closed team of the author and these people */
  teammates?: TestUser[]
  description?: string
  /** Their names, in order: «….png» gets the sample picture, any other the sample PDF */
  files?: string[]
  /** What the teacher has written about a returned or reviewed work */
  comment?: string
}

/** `createWork()`: a draft of a fresh student, for the school, signed with the pseudonym, complete but for a file. */
export async function createWork({
  author,
  teacher,
  teammates = [],
  description = DESCRIPTION,
  files = [],
  comment,
  ...columns
}: WorkOptions = {}): Promise<TestWork> {
  const [student, reviewer] = await Promise.all([author ?? createStudent(), teacher ?? anyTeacher()])
  authors.push(student.id)
  const { status = 'draft', defended_at } = columns
  const sent = status !== 'draft'
  const answered = status === 'needs_revision' || status === 'reviewed'
  const reviewedAt = columns.reviewed_at ?? REVIEWED_AT
  const before = (hours: number) => new Date(Date.parse(reviewedAt) - hours * HOUR).toISOString()
  const grade = columns.last_grade ?? (status === 'reviewed' ? 5 : null)

  const { data: work, error } = await service
    .from('works')
    .insert({
      type: 'project',
      title: `Работа ${randomUUID().slice(0, 8)}`,
      subject: 'physics',
      visibility: 'school',
      author_display: 'pseudonym',
      ...(sent && { created_at: before(48), submitted_at: before(24) }),
      ...columns,
      ...(answered && { reviewed_at: reviewedAt, last_grade: grade }),
      ...(teammates.length > 0 && { team_id: await createTeam(student, teammates) }),
      school_id: BINOM,
      author_id: student.id,
      reviewer_id: reviewer.id,
      body: description,
      summary: description.slice(0, 280),
    })
    .select('id, title, team_id')
    .single()
  if (error) throw error

  for (const [i, name] of files.entries()) await attach(work.id, student, name, i)
  if (answered) {
    const { error: unanswered } = await service.from('work_reviews').insert({
      work_id: work.id,
      reviewer_id: reviewer.id,
      decision: status,
      grade,
      comment: comment ?? (status === 'needs_revision' ? 'Нет раздела о целях проекта.' : null),
      defended_at,
      created_at: reviewedAt,
    })
    if (unanswered) throw unanswered
  }
  return { ...work, author: student, teacher: reviewer }
}

async function createTeam(owner: TestUser, teammates: readonly TestUser[]): Promise<string> {
  const { data: team, error } = await service
    .from('teams')
    .insert({ school_id: BINOM, owner_id: owner.id, name: `Команда ${randomUUID().slice(0, 8)}`, is_recruiting: false })
    .select('id')
    .single()
  if (error) throw error
  // The lead has joined with the team
  const members = teammates.map(({ id }) => ({ team_id: team.id, user_id: id, role_title: 'developer' }))
  const { error: alone } = await service.from('team_members').insert(members)
  if (alone) throw alone
  return team.id
}

async function attach(workId: string, author: TestUser, name: string, order: number) {
  const [file, mime, ext] = name.endsWith('.png')
    ? [SAMPLE_PNG, 'image/png', 'png']
    : [SAMPLE_PDF, 'application/pdf', 'pdf']
  const bytes = readFileSync(file)
  const storagePath = `${workId}/${randomUUID()}.${ext}`
  const { error: lost } = await service.storage.from(BUCKET).upload(storagePath, bytes, { contentType: mime })
  if (lost) throw lost
  const { error } = await service.from('work_files').insert({
    work_id: workId,
    uploaded_by: author.id,
    storage_path: storagePath,
    file_name: name,
    mime_type: mime,
    size_bytes: bytes.length,
    sort_order: order,
  })
  if (error) throw error
}

const STORED = `id, author_id, type, title, body, subject, tags, links, status, visibility, author_display, team_id,
  reviewer_id, revision_count, is_hidden, cover_path, submitted_at, updated_at,
  work_files(id, file_name, mime_type, size_bytes, sort_order, storage_path)` as const

/** How the work stands in the database, its files in order; null once it is gone. */
export async function storedWork(id: string) {
  const { data, error } = await service
    .from('works')
    .select(STORED)
    .eq('id', id)
    .order('sort_order', { referencedTable: 'work_files' })
    .maybeSingle()
  if (error) throw error
  return data
}

/** Everything a student has written, the newest first */
export async function worksOf(author: Pick<TestUser, 'id'>) {
  const { data, error } = await service
    .from('works')
    .select(STORED)
    .eq('author_id', author.id)
    .order('created_at', { ascending: false })
    .order('sort_order', { referencedTable: 'work_files' })
  if (error) throw error
  return data
}

/**
 * Presses «Скачать» over the file that is open and tells under which name the browser keeps it. The answer of Storage says
 * so: the `download` event of Playwright's WebKit is lost now and then, and there is one for the PDF in the frame as well.
 */
export async function savedAs(page: Page): Promise<string | undefined> {
  const asked = page.waitForRequest((one) => new URL(one.url()).searchParams.has('download'))
  await page.getByTestId('file-preview-download').click()
  const { 'content-disposition': answer = '' } = (await page.request.get((await asked).url())).headers()
  const name = /^attachment;.*filename\*=UTF-8''([^;]+)/.exec(answer)?.[1]
  return name && decodeURIComponent(name)
}

/** After each test: the works of `authors` with their files, reports and teams. The whole school shares the lists. */
export async function dropWorks() {
  const ids = authors.splice(0)
  if (ids.length === 0) return
  const { data: works, error } = await service.from('works').delete().in('author_id', ids).select('id, team_id')
  if (error) throw error
  const bucket = service.storage.from(BUCKET)
  await Promise.all(
    works.map(async ({ id }) => {
      const { data: objects, error: unread } = await bucket.list(id)
      if (unread) throw unread
      if (objects.length === 0) return
      const { error: left } = await bucket.remove(objects.map(({ name }) => `${id}/${name}`))
      if (left) throw left
    }),
  )
  const gone = works.map(({ id }) => id)
  const teams = works.flatMap(({ team_id }) => team_id ?? [])
  const answers = [
    await service.from('reports').delete().eq('target_type', 'work').in('target_id', gone),
    await service.from('teams').delete().in('id', teams),
  ]
  for (const { error: left } of answers) if (left) throw left
}
