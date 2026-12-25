import { cn } from '@/lib/cn'
import { TextField, type TextFieldProps } from './text-field'

/** One native date or time input, styled as TextField size="md" (native pickers are localised and accessible). */
type DateTimeInputProps = Omit<TextFieldProps, 'type' | 'size' | 'prefix' | 'suffix' | 'counter'> & {
  type: 'date' | 'time'
}

type SingleProps = DateTimeInputProps & { start?: never; end?: never; legend?: never }
type RangeProps = {
  /** Left field (e.g. start date, or the date of a date + time pair). */
  start: DateTimeInputProps
  /** Right field. */
  end: DateTimeInputProps
  /** Groups the pair in a fieldset; read by screen readers only (each field keeps its visible label). */
  legend?: string
  /** Layout only. */
  className?: string
  'data-testid'?: string
}
export type DateTimeFieldProps = SingleProps | RangeProps

// In `rem`: with text at 200 % a half of the column shows only the icon of the picker, so the fields stack there too
const PAIR = 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] items-start gap-3'

/**
 * Native `type="date"` / `type="time"` fields (docs/02 §5.5.6). Values are ISO strings; callers format defaults on the
 * server in Asia/Almaty. A range is two fields side by side (gap 12), stacked where they are too narrow (below 360 px).
 */
export function DateTimeField(props: DateTimeFieldProps) {
  if (props.start === undefined) return <TextField {...props} size="md" />

  const { start, end, legend, className, ...rest } = props
  const fields = (
    <>
      <TextField {...start} size="md" />
      <TextField {...end} size="md" />
    </>
  )
  if (!legend) {
    return (
      <div className={cn(PAIR, className)} {...rest}>
        {fields}
      </div>
    )
  }
  return (
    <fieldset className={cn('min-w-0', PAIR, className)} {...rest}>
      <legend className="sr-only">{legend}</legend>
      {fields}
    </fieldset>
  )
}
