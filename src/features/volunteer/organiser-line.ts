import type { OrganiserLine } from './types'

/**
 * Who organises an action (docs/03 §6.8). A student organiser is never named (P3-S8), so `organizerLabel` counts only
 * when no student proposed it, whatever the database holds.
 */
export function organiserLine(input: {
  organizedBySchool: boolean
  schoolName: string | null
  proposedByStudent: boolean
  curatorLabel: string | null
  organizerLabel: string | null
}): OrganiserLine {
  const school = input.schoolName?.trim()
  if (input.organizedBySchool && school) return { kind: 'school', name: school }
  if (input.proposedByStudent) return { kind: 'student', curator: input.curatorLabel?.trim() || null }
  const name = input.organizerLabel?.trim()
  return name ? { kind: 'person', name } : { kind: 'none' }
}
