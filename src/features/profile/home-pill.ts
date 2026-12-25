// The one ink action of /home (docs/02 §7.5). P2 owns rules 1, 4 and 7; P3 adds 3, P4 adds 5 and 6, P6 adds 2.
import type { ArtName } from '@/config/art'

export type HomePill =
  | { kind: 'scanner'; href: '/scan'; art: ArtName }
  | { kind: 'confirmSchool'; art: ArtName } // opens ConfirmSchoolSheet
  | { kind: 'findAction'; href: '/volunteer'; art: ArtName }

export function pickHomePill(input: { liveGrantToday: boolean; membershipUnconfirmed: boolean }): HomePill {
  if (input.liveGrantToday) return { kind: 'scanner', href: '/scan', art: 'pegboard' }
  if (input.membershipUnconfirmed) return { kind: 'confirmSchool', art: 'gradcap' }
  return { kind: 'findAction', href: '/volunteer', art: 'compass' }
}
