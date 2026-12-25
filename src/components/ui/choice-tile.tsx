import type { ComponentProps, ReactNode } from 'react'
import type { ArtName } from '@/config/art'
import { cn } from '@/lib/cn'
import { Art } from './art'
import { Glyph } from './glyph'

type Own = {
  /** `row`: art 28 + text-label, min-h 60 · `stack`: art 40 top-left, text-body-strong bottom-left, min-h 120. */
  variant: 'row' | 'stack'
  label: ReactNode
  art: ArtName
  /** Maps to the native `checked`. */
  selected?: boolean
  /** Checkbox semantics plus the 20 px check badge; otherwise a radio. */
  multi?: boolean
  /** Layout only; applied to the tile. */
  className?: string
}
/** Native input props (name, value, onChange, disabled, data-testid, ref…). Lay tiles out in two columns. */
export type ChoiceTileProps = Own & Omit<ComponentProps<'input'>, keyof Own | 'type' | 'size' | 'children'>

const VARIANT = {
  row: 'min-h-15 items-center gap-3 px-3.5 py-2',
  stack: 'min-h-30 flex-col items-start justify-between gap-3 p-4',
} as const

/** Fammy choice tile (docs/02 §5.5.11): the whole tile is the target of a real radio or checkbox input. */
export function ChoiceTile({
  variant,
  label,
  art,
  selected,
  multi = false,
  className,
  checked,
  ...rest
}: ChoiceTileProps) {
  return (
    <label
      className={cn(
        'group/tile relative flex cursor-pointer rounded-option bg-white inset-ring inset-ring-line',
        'transition-[background-color,box-shadow] duration-(--dur-fast) ease-standard',
        'hover:bg-mist has-checked:bg-lilac has-checked:inset-ring-2 has-checked:inset-ring-violet',
        'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)',
        'has-disabled:pointer-events-none has-disabled:opacity-40',
        VARIANT[variant],
        className,
      )}
    >
      <input
        {...rest}
        type={multi ? 'checkbox' : 'radio'}
        checked={selected ?? checked}
        className="absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-option opacity-0"
      />
      <Art name={art} size={variant === 'row' ? 28 : 40} />
      <span
        className={cn(
          // overflow-wrap: anywhere also lowers the min-content size, so a long single word cannot widen the grid column
          'min-w-0 hyphens-auto wrap-anywhere text-ink',
          variant === 'row' ? 'flex-1 text-label' : 'text-body-strong',
          multi && variant === 'row' && 'pr-4',
        )}
      >
        {label}
      </span>
      {multi && (
        <span
          aria-hidden="true"
          className="absolute top-2 right-2 hidden size-5 place-items-center rounded-full bg-violet text-white group-has-checked/tile:grid"
        >
          <Glyph name="check" size={16} className="size-3.5" />
        </span>
      )}
    </label>
  )
}
