// The roles of a team. A title is stored raw: the key of a preset, a word of the first teams or a student's own text. Every
// reader gets the preset in their own language (P4 §5.5).

export const ROLE_PRESETS = ['designer', 'developer', 'analyst', 'researcher', 'speaker', 'editor'] as const
export type RolePreset = (typeof ROLE_PRESETS)[number]

const PRESET_WORDS = new Map<string, RolePreset>([
  ...ROLE_PRESETS.map((key) => [key, key] as const),
  ['дизайнер', 'designer'],
  ['разработчик', 'developer'],
  ['аналитик', 'analyst'],
  ['исследователь', 'researcher'],
  ['спикер', 'speaker'],
  ['монтажёр', 'editor'],
  ['монтажер', 'editor'],
])
/** The preset behind a stored title or a typed one; null for a role of one's own */
export const rolePreset = (title: string): RolePreset | null => PRESET_WORDS.get(title.trim().toLowerCase()) ?? null

const LABELS = {
  designer: 'role.designer',
  developer: 'role.developer',
  analyst: 'role.analyst',
  researcher: 'role.researcher',
  speaker: 'role.speaker',
  editor: 'role.editor',
} as const satisfies Record<RolePreset, `role.${RolePreset}`>

/** The translator of 'teams' */
type Translate = (key: (typeof LABELS)[RolePreset] | 'anyRole') => string
/** An application without a role reads «любая роль». */
export function roleLabel(title: string, t: Translate): string {
  const preset = rolePreset(title)
  return preset ? t(LABELS[preset]) : title.trim() || t('anyRole')
}
/** Inside a sentence («Ищут: дизайнер»): a role of our list in small letters, a student's own text as it was typed */
export const roleWord = (title: string, t: Translate, locale: string): string =>
  rolePreset(title) ? roleLabel(title, t).toLocaleLowerCase(locale) : title
