// Numbers of a school (P5) [F5.3]: what `stats()` returns, never about one person.
export type SchoolStats = {
  totals: {
    students: number
    teachers: number
    participants: number
    volunteer_hours: number
    initiatives: number
    projects: number
    research: number
    certificates: number
    hackathons: number
  }
  active: { dau: number; wau: number; mau: number }
  queues: { works: number; teachers: number; students: number; proposals: number; reports: number }
}
/** The strip on the portal; null while a number is still below ten */
export type PortalCounters = { hours: number; works: number; actions: number }
