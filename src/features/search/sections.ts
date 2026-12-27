// Where somebody can find anything, by role (P5 §0 item 2, docs/03 §5.13). Pure.
import type { Viewer } from '@/lib/auth/viewer'
import { SEARCH_SECTIONS, type SearchSection } from './types'

type Who = Pick<Viewer, 'role' | 'isStaff' | 'isCommittee' | 'isAdmin'>

/** «Люди» are for those who work with students, never for students (N9). */
export const seesPeople = (viewer: Who): boolean => viewer.isStaff || viewer.isCommittee || viewer.isAdmin

/** The chips of /search beside «Всё». The teams of a school never open for a committee, so it has no chip for them. */
export const sectionsFor = (viewer: Who): SearchSection[] =>
  SEARCH_SECTIONS.filter((section) =>
    section === 'profiles' ? seesPeople(viewer) : section !== 'teams' || viewer.role !== 'committee',
  )
