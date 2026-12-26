// The address of /projects and /hackathons (P4 §6). Isomorphic: the page parses, the chips and «Показать ещё» write.
import { WORK_SUBJECTS, type WorkSubject } from '@/config/subjects'

const SEGMENTS = ['works', 'teams', 'hackathons'] as const
const CHIPS = ['all', 'mine', 'project', 'research'] as const

export type ProjectsState = {
  seg: (typeof SEGMENTS)[number]
  /** The chip, the subject and the page belong to the works; the other segments have their defaults. */
  chip: (typeof CHIPS)[number]
  subject: WorkSubject | null
  page: number
}

export const WORKS_PAGE = 24
/** «Показать ещё» ends here: nobody can ask for thousands of cards with one address. */
export const PAGES_MAX = 20

export type SearchParams = Record<string, string | string[] | undefined>
export const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)
export const oneOf = <T extends string>(options: readonly T[], value: string | undefined): T | null =>
  options.find((option) => option === value) ?? null
export const parsePage = (value: string | undefined): number =>
  value && /^[1-9]\d{0,5}$/.test(value) ? Math.min(Number(value), PAGES_MAX) : 1

/** Anything the page did not write itself counts as «not chosen». `seg` is given by /hackathons. */
export function parseProjects(searchParams: SearchParams, seg?: ProjectsState['seg']): ProjectsState {
  const segment = seg ?? oneOf(SEGMENTS, first(searchParams.seg)) ?? 'works'
  if (segment !== 'works') return { seg: segment, chip: 'all', subject: null, page: 1 }
  return {
    seg: segment,
    chip: oneOf(CHIPS, first(searchParams.chip)) ?? 'all',
    subject: oneOf(WORK_SUBJECTS, first(searchParams.subject)),
    page: parsePage(first(searchParams.page)),
  }
}

/** The address of this state; defaults are left out. */
export function projectsHref({ seg, chip, subject, page }: ProjectsState): string {
  if (seg === 'hackathons') return '/hackathons'
  if (seg === 'teams') return '/projects?seg=teams'
  const params = new URLSearchParams()
  if (chip !== 'all') params.set('chip', chip)
  if (subject) params.set('subject', subject)
  if (page > 1) params.set('page', String(page))
  const query = params.toString()
  return query ? `/projects?${query}` : '/projects'
}
