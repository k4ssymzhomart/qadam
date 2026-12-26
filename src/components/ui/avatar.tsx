import { useTranslations } from 'next-intl'
import type { ComponentPropsWithoutRef } from 'react'
import { assertArtOnViolet, type ArtName, type ArtSize } from '@/config/art'
import { cn } from '@/lib/cn'
import { Art } from './art'

export type AvatarSize = 24 | 32 | 40 | 56 | 96 | 160

// Circle, the art's intrinsic size (CSS draws the preset at 72 % of the circle) and the initials at about 36 % of
// the diameter (docs/02 §5.6.12). Like the logo (§3.3), initials are a graphic, so their px sizes sit outside §2.5.
const SIZE: Record<AvatarSize, { box: string; art: ArtSize; font: number }> = {
  24: { box: 'size-6', art: 24, font: 9 },
  32: { box: 'size-8', art: 24, font: 12 },
  40: { box: 'size-10', art: 28, font: 14 },
  56: { box: 'size-14', art: 40, font: 20 },
  96: { box: 'size-24', art: 64, font: 34 },
  160: { box: 'size-40', art: 124, font: 58 },
}

/** First letters of up to two words: «Аружан С.» → «АС», «Г. Сериковна» → «ГС». */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((word) => word.match(/[\p{L}\p{N}]/u)?.[0] ?? '')
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

type AvatarOwn = {
  /** The display name: the accessible name, and the source of the initials */
  name: string
  /** One of the `safe` presets (docs/02 §4.9); without it the circle shows initials */
  preset?: ArtName
  size: AvatarSize
  /** The name is printed next to the avatar: hide it from assistive technology */
  decorative?: boolean
  className?: string
}
type AvatarProps = AvatarOwn &
  Omit<ComponentPropsWithoutRef<'span'>, keyof AvatarOwn | 'children' | 'role' | 'aria-label' | 'aria-hidden'>

/** A violet circle with a 3D preset or white initials (docs/02 §5.6.12); no photos for anyone [N9]. */
export function Avatar({ name, preset, size, decorative = false, className, ...rest }: AvatarProps) {
  const s = SIZE[size]
  // Small violet circle: presets must pass the on-violet check (§4.3, §5.0 rule 9); it throws in development.
  if (preset) assertArtOnViolet(preset, Math.round(size * 0.72))
  const a11y = decorative ? { 'aria-hidden': true as const } : { role: 'img', 'aria-label': name }
  return (
    <span
      data-surface="violet"
      className={cn(
        // Not positioned: AvatarStack paints each next ring over the previous avatar in tree order.
        'inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-violet text-white',
        s.box,
        className,
      )}
      {...a11y}
      {...rest}
    >
      {preset ? (
        <Art name={preset} size={s.art} className="size-[72%]" />
      ) : (
        <span aria-hidden="true" className="font-semibold leading-none" style={{ fontSize: s.font }}>
          {initials(name)}
        </span>
      )}
    </span>
  )
}

type StackPerson = { name: string; preset?: ArtName }
type AvatarStackOwn = {
  people: StackPerson[]
  /** Everyone in the group when only the first few were loaded; defaults to people.length */
  total?: number
  size?: 24 | 32 | 40
  className?: string
}
type AvatarStackProps = AvatarStackOwn &
  Omit<ComponentPropsWithoutRef<'div'>, keyof AvatarStackOwn | 'children' | 'role' | 'aria-label'>

const MAX_SHOWN = 4
const PLUS: Record<NonNullable<AvatarStackOwn['size']>, string> = {
  24: 'min-h-6 min-w-6',
  32: 'min-h-8 min-w-8',
  40: 'min-h-10 min-w-10',
}

/** Up to four avatars overlapping by 8 with a 2 px white ring, then a mist «+N» (docs/02 §5.6.13). */
export function AvatarStack({ people, total = people.length, size = 32, className, ...rest }: AvatarStackProps) {
  const t = useTranslations('ui')
  const shown = people.slice(0, MAX_SHOWN)
  const extra = Math.max(total - shown.length, 0)
  return (
    <div
      role="img"
      aria-label={t('membersShown', { shown: shown.length, total: Math.max(total, shown.length) })}
      className={cn('inline-flex items-center', className)}
      {...rest}
    >
      {shown.map((person, i) => (
        <span
          key={`${i}:${person.name}`}
          className={cn('inline-flex rounded-full ring-2 ring-white', i > 0 && '-ml-2')}
        >
          <Avatar name={person.name} preset={person.preset} size={size} decorative />
        </span>
      ))}
      {extra > 0 && (
        <span
          aria-hidden="true"
          className={cn(
            'inline-flex items-center justify-center rounded-full bg-mist px-1 text-small-strong tabular-nums text-ink ring-2 ring-white',
            shown.length > 0 && '-ml-2',
            PLUS[size],
          )}
        >
          +{extra}
        </span>
      )}
    </div>
  )
}
