import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'

type Own = {
  /** Shown in the tile and submitted as the radio value. */
  value: number | string
  /** Maps to the native `checked`. */
  selected?: boolean
  /** `lg`: marks 1–5 in a row of five (62 × 62) · `sm`: 44 × 44, grades 5–11 in one row of seven. */
  size?: 'lg' | 'sm'
  /** The radio's accessible name, e.g. a mark or a grade label (docs/02 §8.4). */
  ariaLabel: string
  /** Layout only; applied to the tile. */
  className?: string
}
/** Native radio props (name, onChange, disabled, data-testid, ref…). Put the tiles in a radiogroup with a legend. */
export type NumberTileProps = Own & Omit<ComponentProps<'input'>, keyof Own | 'type' | 'children'>

const SIZE = {
  lg: 'min-h-15.5 rounded-field text-title',
  sm: 'min-h-11 min-w-11 rounded-tile text-body-strong max-[359px]:min-w-0',
} as const

/** Fammy number tile (docs/02 §5.5.12): one radio; selected = ink fill with a white number, hover = line. */
export function NumberTile({ value, selected, size = 'lg', ariaLabel, className, checked, ...rest }: NumberTileProps) {
  return (
    <label
      className={cn(
        'relative flex cursor-pointer items-center justify-center bg-mist text-ink tabular-nums',
        'transition-colors duration-(--dur-fast) ease-standard',
        'hover:bg-line has-checked:bg-ink has-checked:text-white',
        'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)',
        'has-disabled:pointer-events-none has-disabled:opacity-40',
        SIZE[size],
        className,
      )}
    >
      <input
        {...rest}
        type="radio"
        value={String(value)}
        checked={selected ?? checked}
        aria-label={ariaLabel}
        className={cn(
          'absolute inset-0 m-0 size-full cursor-pointer appearance-none opacity-0',
          size === 'lg' ? 'rounded-field' : 'rounded-tile',
        )}
      />
      <span aria-hidden="true">{value}</span>
    </label>
  )
}
