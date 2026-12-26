import type { ComponentProps, ReactNode } from 'react'
import type { ArtName } from '@/config/art'
import { cn } from '@/lib/cn'
import { Art } from './art'
import { Glyph } from './glyph'

type Own = {
  type: 'radio' | 'checkbox'
  label: ReactNode
  description?: ReactNode
  /** 40 px art on the left. */
  art?: ArtName
  /** Text on the right (docs/02 names it `value`); the input's own value attribute is `inputValue`. */
  value?: ReactNode
  /** e.g. a "recommended" tag after the text. */
  tag?: ReactNode
  /** The native `value` attribute submitted with the form. */
  inputValue?: string
  /** Layout only; applied to the row. */
  className?: string
}
/** Native input props (name, checked, defaultChecked, onChange, disabled, required, data-testid, ref…). */
export type OptionRowProps = Own & Omit<ComponentProps<'input'>, keyof Own | 'size' | 'children'>

const CONTROL = {
  radio: 'rounded-full',
  checkbox: 'rounded-check',
} as const
const CHECK = { radio: 'size-3.5', checkbox: '' } as const

/**
 * Fammy option row (docs/02 §5.5.10): a real radio or checkbox inside a `<label>`. Selected = lilac with a 2 px violet
 * border; default = white with a 1 px line border. Both are inset rings, so nothing shifts. Group rows in a
 * `<fieldset>` whose `<legend>` is the question.
 */
export function OptionRow({
  type,
  label,
  description,
  art,
  value,
  tag,
  inputValue,
  className,
  ...rest
}: OptionRowProps) {
  return (
    <label
      className={cn(
        'group/option @container relative flex min-h-17 cursor-pointer items-center gap-3.5 rounded-option bg-white py-3 pr-4 pl-3.5',
        'inset-ring inset-ring-line transition-[background-color,box-shadow] duration-(--dur-fast) ease-standard',
        'hover:bg-mist has-checked:bg-lilac has-checked:inset-ring-2 has-checked:inset-ring-violet',
        'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)',
        'has-disabled:pointer-events-none has-disabled:opacity-40',
        className,
      )}
    >
      {art && <Art name={art} size={40} />}
      {/* wraps: a tag that cannot stay beside the words moves under them */}
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3.5 gap-y-1">
        <span className="flex min-w-0 flex-[1_1_8rem] flex-col gap-0.5 wrap-anywhere @max-[14rem]:hyphens-auto">
          <span className="text-body-strong text-ink">{label}</span>
          {description && <span className="text-small text-muted">{description}</span>}
        </span>
        {tag && (
          <span className="inline-flex min-h-6.5 max-w-full items-center rounded-full bg-lilac px-2.5 text-small-strong text-violet-press group-has-checked/option:bg-white">
            <span className="min-w-0 wrap-break-word hyphens-auto">{tag}</span>
          </span>
        )}
      </span>
      {value !== undefined && value !== null && (
        <span className="shrink-0 text-label text-muted tabular-nums">{value}</span>
      )}
      <span
        className={cn(
          'relative grid size-6 shrink-0 place-items-center border-[1.5px] border-gray bg-white',
          'transition-colors duration-(--dur-fast) ease-standard group-has-checked/option:border-violet group-has-checked/option:bg-violet',
          CONTROL[type],
        )}
      >
        <input
          {...rest}
          type={type}
          value={inputValue}
          className={cn('peer absolute inset-0 m-0 size-full cursor-pointer appearance-none opacity-0', CONTROL[type])}
        />
        <Glyph name="check" size={16} className={cn('hidden text-white peer-checked:block', CHECK[type])} />
      </span>
    </label>
  )
}
