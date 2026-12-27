// src/config/art.ts — the only 3D art the app may reference (docs/02 §4). Classes measured on #5B52FF (§4.3).
export type OnViolet = 'safe' | 'moderate' | 'unsafe'
const SAFE = ['alarm', 'blocks', 'book', 'cake', 'chart-card', 'clipboard', 'cloud', 'compass', 'document', 'envelope', 'lifering', 'lightbulb', 'megaphone', 'nametag', 'party', 'pegboard', 'phone', 'plan', 'rocket', 'scales', 'search-speech', 'sneaker', 'stopwatch', 'summit', 'sun', 'tablet', 'target', 'toggle', 'tab-home', 'tab-practice', 'tab-profile', 'tab-progress'] as const
const MODERATE = ['ball', 'bell', 'card', 'door', 'gear', 'gem', 'gift', 'globe', 'gradcap', 'highlighter', 'hourglass', 'lock', 'medal', 'medal-check', 'medal-flame', 'medal-heart', 'medal-star', 'mug', 'plant', 'progress', 'rosette', 'seedling', 'stairs', 'stethoscope', 'streak', 'trash', 'trophy', 'wand'] as const
const UNSAFE = ['badge', 'crown', 'heart', 'key', 'play', 'puzzle', 'rings', 'shield', 'sparkle', 'tree'] as const
export type ArtName = (typeof SAFE)[number] | (typeof MODERATE)[number] | (typeof UNSAFE)[number]
export const isArtName = (v: unknown): v is ArtName => ([...SAFE, ...MODERATE, ...UNSAFE] as readonly unknown[]).includes(v)
export type ArtSize = 24 | 28 | 40 | 64 | 96 | 124 | 212 | 280 | 420
const HAS_OFF_FILE = new Set<ArtName>(['tab-home', 'tab-practice', 'tab-profile', 'tab-progress'])
/** 120 px wide, for what is shown at 40 px or less (scripts/convert-art.mjs) */
const HAS_SMALL_FILE = new Set<ArtName>(['key', 'nametag'])
export const onViolet = (n: ArtName): OnViolet =>
  (SAFE as readonly string[]).includes(n) ? 'safe' : (MODERATE as readonly string[]).includes(n) ? 'moderate' : 'unsafe'
export const artSrc = (n: ArtName, off = false, size?: ArtSize) =>
  `/art/${n}${off && HAS_OFF_FILE.has(n) ? '-off' : size && size <= 40 && HAS_SMALL_FILE.has(n) ? '-120' : ''}.webp`
export const usesOffFilter = (n: ArtName, off: boolean) => off && !HAS_OFF_FILE.has(n)
/** Called by every violet container (§5.0 rule 9): safe at any size, moderate from 64 px, unsafe never. */
export function assertArtOnViolet(n: ArtName, size: number) {
  const c = onViolet(n)
  if (c === 'safe' || (c === 'moderate' && size >= 64)) return
  const msg = `Art "${n}" (${c}) at ${size}px is not allowed on violet (docs/02 §4.3)`
  if (process.env.NODE_ENV !== 'production') throw new Error(msg)
  console.warn(msg)
}
