// What the search, the profile and the certificates of a student need (P5 §9.3), on the local stack only: things that one
// word finds, what stands on a certificate, and people of the seeded school. Everything else stands in a school of
// `moderation.ts`, which takes it away again. The service client writes past the RPCs, so nobody is told about anything.
import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import type { Database } from '../../../src/lib/supabase/types'
import { addSignup, confirmList, createAction } from './actions'
import { addWork, join, type Item, type Member } from './moderation'
import { BINOM, service } from './users'

type Tables = Database['public']['Tables']
type Visibility = Database['public']['Enums']['visibility']

const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()
async function must<T>(answer: PromiseLike<PostgrestSingleResponse<T>>): Promise<T> {
  const { data, error } = await answer
  if (error) throw error
  return data
}

// What a word finds ------------------------------------------------------------------------------------------------

export async function addHackathon(teacher: Member, title: string, visibility: Visibility = 'school'): Promise<Item> {
  const hackathon = {
    school_id: teacher.school,
    created_by: teacher.id,
    title,
    visibility,
    summary: 'Два дня решаем задачи города.',
    status: 'registration_open' as const,
    starts_at: daysFromNow(7),
    ends_at: daysFromNow(9),
  }
  const { id } = await must(service.from('hackathons').insert(hackathon).select('id').single())
  return { type: 'hackathon', id, title }
}

export async function addTeam(owner: Member, title: string, visibility: Visibility = 'school'): Promise<Item> {
  const team = { school_id: owner.school, owner_id: owner.id, name: title, visibility }
  const { id } = await must(service.from('teams').insert(team).select('id').single())
  return { type: 'team', id, title }
}

type ActionColumns = Pick<Tables['initiatives']['Insert'], 'status' | 'visibility'>
export async function addAction(teacher: Member, title: string, columns: ActionColumns = {}): Promise<Item> {
  const { id } = await createAction({ school_id: teacher.school, teacher, title, ...columns })
  return { type: 'initiative', id, title }
}

/** One of everything with this word in its name, published by the school for everybody, or for its own people. */
export async function addOneOfEach(
  word: string,
  { author, teacher }: { author: Member; teacher: Member },
  visibility: Visibility = 'public',
) {
  const [action, work, hackathon, team] = await Promise.all([
    addAction(teacher, `Субботник ${word}`, { visibility }),
    addWork(author, teacher, { title: `Датчик ${word}`, visibility }),
    addHackathon(teacher, `Хакатон ${word}`, visibility),
    addTeam(author, `Команда ${word}`, visibility),
  ])
  return { action, work, hackathon, team }
}

/** What people write about themselves: they are found by it as well as by their names. */
export const setProfile = async (
  { id }: Member,
  columns: Pick<Tables['profiles']['Update'], 'skills' | 'interests' | 'bio' | 'committee_visible' | 'staff_title'>,
) => void (await must(service.from('profiles').update(columns).eq('id', id)))

/** The searches of a school that have been counted, with everything that was written down about them */
export const countedSearches = (school: string) =>
  must(
    service
      .from('analytics_events')
      .select('props')
      .eq('school_id', school)
      .eq('event', 'search_performed')
      .order('created_at'),
  )

// Certificates -----------------------------------------------------------------------------------------------------

/** Whoever has signed a certificate. Only the school reads the name. */
export const SIGNATORY = 'Подписант Тестовый'
/** What a certificate keeps of its day; the school is among the partners too, for its seal. */
export const issuedBy = (school: string, ...partners: string[]) => ({
  school: { ru: school, kk: `${school} (kk)`, en: `${school} (en)` },
  partners: [school, ...partners].map((name) => ({ name_ru: name, name_kk: `${name} (kk)`, name_en: `${name} (en)` })),
  signatory: { name: SIGNATORY, title: 'Завуч' },
})

/** An action of the school that is over, with its list confirmed: three hours, and the certificate for them */
export async function takePart(student: Member, teacher: Member) {
  const action = await createAction({ school_id: student.school, teacher, startsIn: -5, hours: 3 })
  await addSignup(action, student, 'attended')
  await confirmList(action)
  return action
}

// The seeded school ------------------------------------------------------------------------------------------------

const guests: string[] = []

/** For what names the school: students cannot read the name of one that is switched off, and those of a test are. */
export async function joinBinom(options?: Parameters<typeof join>[1]): Promise<Member> {
  const member = await join(BINOM, options)
  guests.push(member.id)
  return member
}

export async function dropGuests() {
  const ids = guests.splice(0)
  if (ids.length === 0) return
  await must(service.from('certificates').delete().in('recipient_id', ids))
  await must(service.from('initiatives').delete().in('created_by', ids))
  for (const { error } of await Promise.all(ids.map((id) => service.auth.admin.deleteUser(id)))) if (error) throw error
}
