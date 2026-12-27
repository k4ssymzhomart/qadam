// The Sunday message (US-NOTIF-04, N-27 and N-41): what was new for a student this week, what waits for a member of the staff.
// It leaves no notification rows, and nobody gets one when there is nothing to say.
import 'server-only'
import { brand } from '@/config/brand'
import { translatorsFor, type Translators } from '@/features/notifications/translators'
import { everyRow } from '@/features/reviews/every-row'
import { appLink } from '@/features/telegram/send'
import { hasAddress, oneLine } from '@/features/telegram/typed-words'
import { claimRows, FOR_STUDENTS, readPending, type BatchedRow } from './batched'
import { dutiesOf, readStaff, readWaitingLists, readWaitingWorks } from './duty'
import type { Db, Job } from './job'
import { readActions } from './open-to'
import { readReaders, wants, writeTo, writeToEach, type Message, type Reader } from './readers'
import { placeFor, readCalls, type Call } from './recruiting'

const WEEK = 7 * 24 * 3_600_000
const LINES = 5
/** So that a busy week of works leaves room for the teams */
const NEWS_LINES = 3

const NEWS_KINDS = ['work.reviewed', 'work.needs_revision', 'team.application_decided'] as const
export type NewsRow = { kind: string; payload: unknown; link: string | null }

export type StudentWeek = {
  /** New actions of their interests that they can still join */
  actions: number
  /** Certificates of this week that are valid today */
  certificates: number
  /** What became of their works and applications: the newest first */
  news: readonly NewsRow[]
  /** Places in teams that suit them */
  places: readonly { team: string; role: string }[]
}

/** One line per work or team, with the last word about it */
function newsLines(news: readonly NewsRow[], { telegram }: Translators): string[] {
  const lines = new Map<string | null, string | null>()
  for (const { kind, payload, link } of news) {
    const { title, team, status } = (payload ?? {}) as Partial<Record<string, string>>
    if (lines.has(link)) continue
    else if (kind === 'work.reviewed') lines.set(link, title ? telegram('digest.workReviewed', { title }) : null)
    else if (kind === 'work.needs_revision')
      lines.set(link, title ? telegram('digest.workNeedsRevision', { title }) : null)
    else {
      const joined = team && status === 'accepted' && !hasAddress(team)
      lines.set(link, joined ? telegram('digest.teamAccepted', { team }) : null)
    }
  }
  return [...lines.values()].filter((line) => line !== null)
}

const messageOf = (text: string, path: string, kind: string, { telegram }: Translators): Message => ({
  text,
  button: { text: telegram('digest.open', { brand: brand.name }), url: appLink(path, kind) },
})

/** null: nothing is new. */
export function studentDigest(
  { actions, certificates, news, places }: StudentWeek,
  words: Translators,
): Message | null {
  const { telegram, format } = words
  const lines = [
    ...(actions > 0 ? [telegram('digest.newForYou', { n: actions })] : []),
    ...[
      ...(certificates > 0 ? [telegram('digest.certificates', { n: certificates })] : []),
      ...newsLines(news, words),
    ].slice(0, NEWS_LINES),
    // Other students have named the teams and the roles: no address of theirs goes out in the name of the bot.
    ...places
      .filter(({ team, role }) => !hasAddress(team) && !hasAddress(role))
      .map(({ team, role }) => telegram('digest.teamRole', { team, role: format.roleWord!(role) })),
  ].slice(0, LINES)
  if (lines.length === 0) return null
  const title = telegram('digest.title', { brand: brand.name })
  return messageOf([title, ...lines.map((line) => `• ${oneLine(line)}`)].join('\n'), '/home', 'digest.weekly', words)
}

/** null: nothing waits for them. */
export function staffDigest(waiting: { reviews: number; lists: number }, words: Translators): Message | null {
  if (waiting.reviews + waiting.lists === 0) return null
  return messageOf(words.telegram('digest.teacher', waiting), '/teacher', 'digest.teacher', words)
}

const readNews = (db: Db, since: Date) =>
  everyRow('digest.news', (from, to) =>
    db
      .from('notifications')
      .select('user_id, kind, payload, link')
      .in('kind', [...NEWS_KINDS])
      .gte('created_at', since.toISOString())
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to),
  )

/** One entry per certificate. Not the messages about them: one can be revoked by now, or corrected, which gives it a second message. */
const readCertificates = (db: Db, since: Date) =>
  everyRow('digest.certificates', (from, to) =>
    db
      .from('certificates')
      .select('recipient_id')
      .eq('status', 'issued')
      .gte('issued_at', since.toISOString())
      .order('id')
      .range(from, to),
  )

/** Who has joined which team this week, and is still in it */
async function readJoined(db: Db, since: Date) {
  const members = await everyRow('digest.members', (from, to) =>
    db
      .from('team_members')
      .select('team_id, user_id')
      .gte('joined_at', since.toISOString())
      .order('team_id')
      .order('user_id')
      .range(from, to),
  )
  return new Set(members.map((member) => `${member.user_id} /teams/${member.team_id}`))
}

const placesFor = (student: Reader, calls: readonly Call[]) =>
  student.isMember
    ? calls.flatMap((call) => {
        const role = placeFor(call, student)
        return role ? [{ team: call.name, role }] : []
      })
    : []

async function writeToStudents({ db, api, now, digested }: Job, students: readonly Reader[]): Promise<number> {
  const since = new Date(now.getTime() - WEEK)
  const [actionsFor, news, certificates, joined, calls, pending] = await Promise.all([
    readActions(db, since, now),
    readNews(db, since),
    readCertificates(db, since),
    readJoined(db, since),
    readCalls(db, since),
    readPending(db, FOR_STUDENTS, now),
  ])
  const rowsOf = <T extends { user_id: string }>(rows: readonly T[], { id }: Reader) =>
    rows.filter((row) => row.user_id === id)
  return writeToEach('digest', students, async (student) => {
    const week = {
      actions: actionsFor(student).filter(({ category }) => student.interests.includes(category)).length,
      certificates: certificates.filter((one) => one.recipient_id === student.id).length,
      news: rowsOf(news, student).filter(
        ({ kind, link }) => kind !== 'team.application_decided' || joined.has(`${student.id} ${link}`),
      ),
      places: placesFor(student, calls),
    }
    const message = studentDigest(week, translatorsFor(student.locale))
    if (!message) return null
    // One message a day that nobody asked for: the digest stands for tonight's «Для тебя» (docs/01 §10.1 rule 4).
    const tonight = await claimRows(db, rowsOf<BatchedRow>(pending, student), now)
    const outcome = await writeTo({ db, api }, student, message, tonight)
    if (outcome.status !== 'pending') digested.add(student.id)
    return outcome
  })
}

async function writeToStaff({ db, api, now, digested }: Job, readers: readonly Reader[]): Promise<number> {
  const [staff, works, lists] = await Promise.all([readStaff(db), readWaitingWorks(db), readWaitingLists(db, now)])
  const { whoseTurn } = dutiesOf(staff, now)
  const reviewers = works.map((work) => whoseTurn(work))
  const curators = lists.map((list) => whoseTurn(list))
  const shareOf = (turns: string[][], { id }: Reader) => turns.filter((people) => people.includes(id)).length
  return writeToEach('digest', readers, async (reader) => {
    const waiting = { reviews: shareOf(reviewers, reader), lists: shareOf(curators, reader) }
    const message = staffDigest(waiting, translatorsFor(reader.locale))
    if (!message) return null
    const outcome = await writeTo({ db, api }, reader, message)
    if (outcome.status !== 'pending') digested.add(reader.id)
    return outcome
  })
}

const isStaff = ({ role }: Reader) => role === 'teacher' || role === 'school_admin'

export async function sendStudentDigests(job: Job): Promise<number> {
  if (!job.api) return 0
  const readers = await readReaders(job.db)
  const due = readers.filter(
    (one) => one.role === 'student' && !job.digested.has(one.id) && wants(one, 'digest.weekly'),
  )
  return due.length > 0 ? writeToStudents(job, due) : 0
}

export async function sendStaffDigests(job: Job): Promise<number> {
  if (!job.api) return 0
  const readers = await readReaders(job.db)
  const due = readers.filter((one) => isStaff(one) && !job.digested.has(one.id) && wants(one, 'digest.teacher'))
  return due.length > 0 ? writeToStaff(job, due) : 0
}
