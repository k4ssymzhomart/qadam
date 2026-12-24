// Pictures a person can choose for their avatar (docs/02 §4.9). There is no photo upload (docs/03 R29) [N9].
import type { ArtName } from './art'

export const avatarPresets = [
  'rocket',
  'lightbulb',
  'compass',
  'sneaker',
  'sun',
  'cloud',
  'summit',
  'party',
  'blocks',
  'target',
  'book',
  'cake',
] as const satisfies readonly ArtName[]
export type AvatarPreset = (typeof avatarPresets)[number]
