// Student interests and initiative categories share these keys and their art (docs/02 §4.8). Copy: `categories.<key>`.
import type { ArtName } from './art'

export const categories = [
  { key: 'ecology', art: 'seedling' },
  { key: 'helping', art: 'lifering' },
  { key: 'animals', art: 'medal-heart' }, // interim for `paw`
  { key: 'science', art: 'lightbulb' },
  { key: 'it', art: 'tablet' },
  { key: 'sport', art: 'ball' },
  { key: 'art', art: 'highlighter' },
  { key: 'media', art: 'megaphone' },
  { key: 'health', art: 'stethoscope' },
  { key: 'education', art: 'book' },
  { key: 'city', art: 'globe' },
  { key: 'business', art: 'chart-card' },
] as const satisfies readonly { key: string; art: ArtName }[]
export type Category = (typeof categories)[number]['key']
export const categoryKeys = categories.map((c) => c.key) as [Category, ...Category[]]
export const isCategory = (v: unknown): v is Category => (categoryKeys as readonly unknown[]).includes(v)
