import Link from 'next/link'
import { useTranslations } from 'next-intl'
import type { ComponentProps, ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/cn'
import { Glyph, type GlyphName } from './glyph'
import { HIT_AREA } from './hit-area'

type Base = {
  label: string
  /** toggle: aria-pressed · radio: checked · link: aria-current="page" · removable: ink fill. */
  selected?: boolean
  count?: number
  /** 16 px leading glyph. */
  glyph?: GlyphName
  /** Layout only. */
  className?: string
}
type ButtonRest = Omit<ComponentPropsWithoutRef<'button'>, keyof Base | 'type' | 'children'>

/** A filter that switches on and off (`aria-pressed`), or without `selected` a plain button. The default `as`. */
type ToggleChip = Base & ButtonRest & { as?: 'toggle'; removable?: false }
/** An active filter: the whole chip is the button that removes it, named with ui.removeFilter or `removeLabel`. */
type RemovableChip = Base & ButtonRest & { as?: 'toggle'; removable: true; removeLabel?: string }
/** One option of a single-select ChipGroup: a real radio inside a label (name, value, checked, onChange…). */
type RadioChip = Base &
  Omit<ComponentProps<'input'>, keyof Base | 'type' | 'size' | 'children'> & { as: 'radio'; removable?: false }
/** Navigation to a filtered view. */
type LinkChip = Base &
  Omit<ComponentPropsWithoutRef<typeof Link>, keyof Base | 'children'> & { as: 'link'; href: string; removable?: false }
/** Opens the filter sheet: filter glyph + ui.filters; ink with a count in a white circle while filters are active. */
type FilterTriggerChip = Omit<Base, 'label' | 'selected'> &
  ButtonRest & { as: 'filterTrigger'; label?: string; selected?: never; removable?: false }
/**
 * One filter with a `Menu` of its values: its name, or with `selected` the chosen value on ink. Pass an `aria-label` with
 * both then («Класс: 9 класс»).
 */
type PickerChip = Base & ButtonRest & { as: 'picker'; removable?: false }

export type ChipProps = ToggleChip | RemovableChip | RadioChip | LinkChip | FilterTriggerChip | PickerChip

const OWN_KEYS = ['as', 'removable', 'removeLabel', 'label', 'selected', 'count', 'glyph', 'className'] as const
type OwnKey = (typeof OWN_KEYS)[number]

/** The native props of a chip variant: everything except the chip's own keys. */
function nativeProps<T extends object>(props: T): Omit<T, OwnKey> {
  const native = { ...props } as Record<string, unknown>
  for (const key of OWN_KEYS) delete native[key]
  return native as Omit<T, OwnKey>
}

// `py`: two lines keep clear of the round edge; one line stands in the minimum height
const SHAPE = cn(
  HIT_AREA,
  'inline-flex min-h-9 max-w-full items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-center text-label select-none',
  'transition-[background-color,color,scale] duration-(--dur-fast) ease-standard motion-safe:active:scale-[.98]',
  'disabled:pointer-events-none disabled:opacity-40',
)
const TONE = {
  off: 'bg-mist text-ink hover:bg-line',
  on: 'bg-ink text-white hover:bg-ink-hover',
} as const

function Content({ label, count, glyph }: { label: string; count?: number; glyph?: GlyphName }) {
  return (
    <>
      {glyph && <Glyph name={glyph} size={16} className="shrink-0" />}
      <span className="min-w-0 wrap-break-word">{label}</span>
      {count !== undefined && <span className="tabular-nums">{count}</span>}
    </>
  )
}

/** Fammy chip (docs/02 §5.5.13): min-h 36 with a 44 px hit area; default mist / ink, selected ink / white. */
export function Chip(props: ChipProps) {
  const t = useTranslations('ui')

  if (props.as === 'radio') {
    const { label, selected, count, glyph, className, checked } = props
    return (
      <label
        className={cn(
          SHAPE,
          TONE.off,
          'cursor-pointer has-checked:bg-ink has-checked:text-white',
          'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)',
          'has-disabled:pointer-events-none has-disabled:opacity-40',
          className,
        )}
      >
        <input
          {...nativeProps(props)}
          type="radio"
          checked={selected ?? checked}
          className="absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-full opacity-0"
        />
        <Content label={label} count={count} glyph={glyph} />
      </label>
    )
  }

  if (props.as === 'link') {
    const { label, selected, count, glyph, className } = props
    return (
      <Link
        {...nativeProps(props)}
        aria-current={selected ? 'page' : undefined}
        className={cn(SHAPE, TONE[selected ? 'on' : 'off'], className)}
      >
        <Content label={label} count={count} glyph={glyph} />
      </Link>
    )
  }

  if (props.as === 'filterTrigger') {
    const { label, count, className } = props
    const active = count !== undefined && count > 0
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        {...nativeProps(props)}
        className={cn(SHAPE, TONE[active ? 'on' : 'off'], className)}
      >
        <Glyph name="filter" size={16} className="shrink-0" />
        <span>{label ?? t('filters')}</span>
        {active && (
          <span className="inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-small-strong text-ink tabular-nums">
            {count}
          </span>
        )}
      </button>
    )
  }

  if (props.as === 'picker') {
    const { label, selected, count, glyph, className } = props
    return (
      <button
        type="button"
        {...nativeProps(props)}
        className={cn(SHAPE, TONE[selected ? 'on' : 'off'], 'pr-2.5', className)}
      >
        <Content label={label} count={count} glyph={glyph} />
        <Glyph name="chevron-down" size={16} className="shrink-0" />
      </button>
    )
  }

  const { label, selected, count, glyph, className } = props
  if (props.removable) {
    return (
      <button
        type="button"
        {...nativeProps(props)}
        aria-label={props.removeLabel ?? t('removeFilter', { name: label })}
        className={cn(SHAPE, TONE[selected ? 'on' : 'off'], 'pr-2.5', className)}
      >
        <Content label={label} count={count} glyph={glyph} />
        <Glyph name="close" size={16} className="shrink-0" />
      </button>
    )
  }
  return (
    <button
      type="button"
      {...nativeProps(props)}
      aria-pressed={selected}
      className={cn(SHAPE, TONE[selected ? 'on' : 'off'], className)}
    >
      <Content label={label} count={count} glyph={glyph} />
    </button>
  )
}
