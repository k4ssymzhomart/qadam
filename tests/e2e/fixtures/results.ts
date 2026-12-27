// Hackathons on their way to the results, partners with their pictures, and what a student has earned (P7 §9.3), on the
// local stack only. The people, teams, works and certificates belong to a school of `moderation.ts`, which takes them away
// again (`dropSchools`); partners belong to nobody, so `dropPartners` does it. The service client writes past the RPCs: a
// hackathon can begin in any status, and nobody is told about it.
import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Locator, type Page } from '@playwright/test'
import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { crc32, deflateSync } from 'node:zlib'
import type { Database } from '../../../src/lib/supabase/types'
import { overflows, smallTargets, squeezed } from '../helpers'
import { uniqueWord } from './actions'
import { addTeam, createSchool, join, type Member } from './moderation'
import { clientFor, service, type TestUser } from './users'

type Tables = Database['public']['Tables']
type HackathonStatus = Database['public']['Enums']['hackathon_status']
type Id = { id: string }

async function must<T>(answer: PromiseLike<PostgrestSingleResponse<T>>): Promise<T> {
  const { data, error } = await answer
  if (error) throw error
  return data
}

// Hackathons -------------------------------------------------------------------------------------------------------

export type Hackathon = Id & { title: string; school: string }
export type Team = Id & { name: string; members: [lead: Member, ...others: Member[]] }

const HOUR = 3_600_000
const DAY = 24 * HOUR
const inFuture = (ms: number) => new Date(Date.now() + ms).toISOString()
/** From now: when a hackathon in this status begins and ends */
const TIMES: Record<HackathonStatus, [starts: number, ends: number]> = {
  announced: [7 * DAY, 9 * DAY],
  registration_open: [7 * DAY, 9 * DAY],
  in_progress: [-HOUR, 2 * DAY],
  judging: [-3 * DAY, -HOUR],
  finished: [-5 * DAY, -3 * DAY],
}

type HackathonOptions = Partial<Omit<Tables['hackathons']['Insert'], 'school_id' | 'created_by'>>
/** Of this teacher and for their school; the jury decides already, unless the test says otherwise. */
export async function createHackathon(
  teacher: Member,
  { status = 'judging', ...columns }: HackathonOptions = {},
): Promise<Hackathon> {
  const [starts, ends] = TIMES[status]
  const row = {
    title: `Хакатон ${uniqueWord()}`,
    summary: 'Два дня решаем задачи города.',
    description: 'Соберите команду и покажите рабочий прототип.',
    visibility: 'school' as const,
    starts_at: inFuture(starts),
    ends_at: inFuture(ends),
    min_team_size: 1,
    max_team_size: 4,
    ...columns,
    status,
    school_id: teacher.school,
    created_by: teacher.id,
  }
  const made = await must(service.from('hackathons').insert(row).select('id, title').single())
  return { ...made, school: teacher.school }
}

/** A team of these students, not registered anywhere yet; the first one leads it. */
export async function createTeam(...members: Team['members']): Promise<Team> {
  const [lead, ...others] = members
  const { id, title: name } = await addTeam(lead)
  if (others.length > 0)
    await must(service.from('team_members').insert(others.map((mate) => ({ team_id: id, user_id: mate.id }))))
  return { id, name, members }
}

/** The team takes part, whatever its size and the status of the hackathon. */
export async function enter(hackathon: Id, team: Team) {
  const place = { hackathon_id: hackathon.id, team_id: team.id, registered_by: team.members[0].id }
  await must(service.from('hackathon_teams').insert(place))
  await must(service.from('teams').update({ hackathon_id: hackathon.id }).eq('id', team.id))
}

/** What the sheet of the materials has kept for the team: nothing is missing, it only has to be sent. */
export async function prepareMaterials(
  { id, title, school }: Hackathon,
  { id: team_id, members: [lead] }: Team,
  columns: Pick<Tables['works']['Insert'], 'status' | 'submitted_at'> = {},
): Promise<string> {
  const work = {
    type: 'project' as const,
    title,
    body: 'Приложение считает, сколько воды уходит на полив школьного двора, и подсказывает, когда поливать реже. Прототип работает на трёх датчиках.',
    links: [{ url: 'https://github.com/example/eco-coders', label: 'github.com', kind: 'repo' }],
    author_display: 'pseudonym' as const,
    ...columns,
    school_id: school,
    author_id: lead.id,
    team_id,
    hackathon_id: id,
  }
  return (await must(service.from('works').insert(work).select('id').single())).id
}

/** The final materials of the team have arrived. */
export async function handIn(hackathon: Hackathon, team: Team) {
  const submitted_at = new Date().toISOString()
  const submission_work_id = await prepareMaterials(hackathon, team, { status: 'submitted', submitted_at })
  await must(service.from('hackathon_teams').update({ submission_work_id, submitted_at }).eq('team_id', team.id))
}

type Contestants = {
  /** How many students; one by default */
  people?: number
  /** Has sent no materials */
  late?: true
}
/** A school whose jury decides now: its organiser, and these teams in the order of the list. */
export async function createFinal<T extends Contestants[]>(contestants: [...T], columns?: HackathonOptions) {
  const school = await createSchool()
  const teacher = await join(school, { role: 'teacher' })
  const hackathon = await createHackathon(teacher, columns)
  const teams = await Promise.all(
    contestants.map(async ({ people = 1, late }) => {
      const mates = Array.from({ length: people - 1 }, () => join(school))
      const team = await createTeam(await join(school), ...(await Promise.all(mates)))
      await enter(hackathon, team)
      if (!late) await handIn(hackathon, team)
      return team
    }),
  )
  return { school, teacher, hackathon, teams: teams as { [K in keyof T]: Team } }
}

/** «Не наш ученик»: the school takes the confirmation back, the student stays in the team. */
export async function unconfirm({ id }: Member) {
  const nobody = { school_verified_at: null, school_verified_via: null }
  await must(service.from('profiles').update(nobody).eq('id', id))
}

/**
 * Ends it past the page, as this person, with these teams on the places from the first one on. Returns how many
 * certificates that has issued, or the message of the database when it refuses.
 */
export async function finishHackathon(by: Pick<TestUser, 'email' | 'password'>, { id }: Id, ...onPlaces: Id[]) {
  const p_places = Object.fromEntries(onPlaces.map((team, i) => [i + 1, team.id]))
  const { data, error } = await (await clientFor(by)).rpc('finish_hackathon', { p_hackathon_id: id, p_places })
  return error ? error.message : (data as { issued: number }).issued
}

/** Where the hackathon stands, and the team on each place by its id */
export async function outcomeOf({ id }: Id) {
  const [{ status }, teams] = await Promise.all([
    must(service.from('hackathons').select('status').eq('id', id).single()),
    must(service.from('hackathon_teams').select('team_id, rank').eq('hackathon_id', id).not('rank', 'is', null)),
  ])
  return { status, places: Object.fromEntries(teams.map(({ rank, team_id }) => [rank!, team_id])) }
}

const CERTIFICATE = 'id, code, kind, title, status, recipient_id, issued_by, snapshot' as const
/** The certificates of this hackathon, whoever has them */
export const certificatesOf = ({ id }: Id) =>
  must(service.from('certificates').select(CERTIFICATE).eq('hackathon_id', id).order('kind').order('id'))
/** The certificates of this person, the oldest first */
export const certificatesFor = ({ id }: Id) =>
  must(service.from('certificates').select(CERTIFICATE).eq('recipient_id', id).order('issued_at'))

// Partners ---------------------------------------------------------------------------------------------------------

const BUCKET = 'partner-assets'
const partners: string[] = []

/** A short name that no partner has; whoever is added under it goes with `dropPartners`. */
export function partnerSlug(): string {
  const slug = `e2e-${randomUUID().slice(0, 12)}`
  partners.push(slug)
  return slug
}

/** A number that no partner has. Not the next one, which the form proposes: another browser is adding its own just now. */
export async function freeOrder(): Promise<number> {
  const taken = new Set((await must(service.from('partners').select('sort_order'))).map((row) => row.sort_order))
  for (;;) {
    const order = randomInt(100, 1000)
    if (!taken.has(order)) return order
  }
}

export type Partner = Pick<Tables['partners']['Row'], 'id' | 'slug' | 'name_ru' | 'sort_order'>
/** Without pictures, active and on nobody's certificates */
export async function createPartner(
  columns: Partial<Omit<Tables['partners']['Insert'], 'slug'>> = {},
): Promise<Partner> {
  const slug = partnerSlug()
  const row = { name_ru: `Партнёр ${uniqueWord()}`, sort_order: await freeOrder(), ...columns, slug }
  return must(service.from('partners').insert(row).select('id, slug, name_ru, sort_order').single())
}

/** The certificates of this school carry the partner from now on, at the place of its number. */
export const printOn = (school: string, { id: partner_id, sort_order }: Partner) =>
  must(service.from('school_partners').insert({ school_id: school, partner_id, sort_order }))

/** The partner as the database has it, with the schools on whose certificates it stands; null when there is none */
export const partnerRow = (slug: string) =>
  must(
    service
      .from('partners')
      .select(
        'id, name_ru, name_kk, name_en, kind, website_url, sort_order, is_active, seal_path, logo_path, school_partners(school_id, on_certificates, sort_order)',
      )
      .eq('slug', slug)
      .maybeSingle(),
  )

/** The paths of the files that lie in the bucket for this partner */
export async function partnerFiles(slug: string): Promise<string[]> {
  const { data, error } = await service.storage.from(BUCKET).list(slug)
  if (error) throw error
  return data.map(({ name }) => `${slug}/${name}`)
}

/** The file as everybody can open it, without a sign-in */
export async function publicFile(path: string) {
  const answer = await fetch(service.storage.from(BUCKET).getPublicUrl(path).data.publicUrl)
  return {
    status: answer.status,
    type: answer.headers.get('content-type'),
    bytes: Buffer.from(await answer.arrayBuffer()),
  }
}

/** After each test: the partners it has made, with their files. They leave the lists of every school. */
export async function dropPartners() {
  for (const slug of partners.splice(0)) {
    await must(service.from('partners').delete().eq('slug', slug))
    const files = await partnerFiles(slug)
    if (files.length === 0) continue
    const { error } = await service.storage.from(BUCKET).remove(files)
    if (error) throw error
  }
}

// Pictures ---------------------------------------------------------------------------------------------------------

type Pixel = [red: number, green: number, blue: number, alpha: number]
/** A PNG file of this size, written by hand: the tests need some that no drawing program is asked for. */
function png(width: number, height: number, pixels: Uint8Array): Buffer {
  const chunk = (type: string, data: Uint8Array) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
    const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
    length.writeUInt32BE(data.length)
    sum.writeUInt32BE(crc32(body))
    return Buffer.concat([length, body, sum])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 6], 8) // 8 bits each for red, green, blue and alpha
  const rows = Array.from({ length: height }, (_, y) => [
    Buffer.from([0]),
    pixels.subarray(y * width * 4, (y + 1) * width * 4),
  ])
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows.flat()))),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** A round seal on a ground that can be seen through, as schools send them: `SEAL_SIZE` px each way, 2 kB */
export const SEAL_SIZE = 200
export function sealPng(): Buffer {
  const pixels = new Uint8Array(SEAL_SIZE * SEAL_SIZE * 4)
  const middle = (SEAL_SIZE - 1) / 2
  const at = (x: number, y: number): Pixel => {
    const radius = Math.hypot(x - middle, y - middle)
    return (radius > 80 && radius < 95) || radius < 40 ? [98, 57, 235, 255] : [0, 0, 0, 0]
  }
  for (let i = 0; i < SEAL_SIZE * SEAL_SIZE; i++) pixels.set(at(i % SEAL_SIZE, Math.floor(i / SEAL_SIZE)), i * 4)
  return png(SEAL_SIZE, SEAL_SIZE, pixels)
}

/** A photo of a seal, as grainy as a phone makes it: 0.7 MB, and nothing can be seen through it */
export function photoPng(): Buffer {
  const size = 640
  const grain = randomBytes(size * size * 4)
  const light = (i: number) => 90 + Math.floor((i / grain.length) * 100)
  return png(
    size,
    size,
    grain.map((value, i) => (i % 4 === 3 ? 255 : light(i) + (value & 15))),
  )
}

/** A sound picture of more than 1 MB: nothing in it can be packed. */
export const heavyPng = (): Buffer => png(640, 640, randomBytes(640 * 640 * 4))

// What a student has earned ----------------------------------------------------------------------------------------

/** What the statistics have noted about this school under this name, the oldest first */
export const eventsOf = (school: string, event: string) =>
  must(
    service
      .from('analytics_events')
      .select('role, props')
      .eq('school_id', school)
      .eq('event', event)
      .order('created_at'),
  )

// The pages --------------------------------------------------------------------------------------------------------

/**
 * What is too small, sticks out, is squeezed, or would stop a screen reader or weak eyes (§9.3 item 5). `part` is what is
 * looked at: a page arrives in parts, and without it only its frame would be measured.
 */
export async function checkScreen(page: Page, part: Locator) {
  await expect(part).toBeVisible()
  await expect(page).toHaveTitle(/\S/) // when a page has changed under an action, its title follows a moment later
  // A sheet slides or fades in: on the way it has neither its place nor its colours
  await page.evaluate(() => {
    const ending = document.getAnimations().filter(({ effect }) => effect?.getComputedTiming().endTime !== Infinity)
    return Promise.allSettled(ending.map(({ finished }) => finished)).then(() => undefined)
  })
  expect(await overflows(page)).toEqual([])
  expect(await smallTargets(page)).toEqual([])
  expect(await squeezed(page)).toEqual([])
  // Without «legacy» axe opens a page of its own, which the browser of a second person (`signInAs`) does not let it; only
  // frames would need that one, and the app has none.
  const { violations } = await new AxeBuilder({ page }).setLegacyMode().exclude('nextjs-portal').analyze()
  const serious = violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')
  expect(serious.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(' | ')}`)).toEqual([])
}
