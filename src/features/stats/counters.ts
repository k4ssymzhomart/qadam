import type { PortalCounters } from './types'

const ENOUGH = 10

/** The strip on the portal appears only when it has something to show: ten of everything (US-SRCH-05, docs/02 §7.1). */
export const shouldShowCounters = ({ hours, works, actions }: PortalCounters): boolean =>
  [hours, works, actions].every((n) => n >= ENOUGH)
