import Link from 'next/link'
import type { HTMLAttributes, MouseEventHandler, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Glyph } from './glyph'

export type ListRowTrailing = 'chevron' | 'toggle' | 'tag' | 'button' | 'none'

type Own = {
  label: ReactNode
  sublabel?: ReactNode
  /** Right-hand value: `text-label text-muted` (default) or `text-body-strong` (summary) */
  value?: ReactNode
  /** Art 28, an `Avatar` 40 or a 24 `Glyph` */
  leading?: ReactNode
  /**
   * chevron (default for links and buttons) · toggle: the row is a <label> for the `Toggle` in `trailingContent`,
   * so the row label names the switch · tag: a `Tag` or `StatusPill` · button: a `Button`, the row's only target
   */
  trailing?: ListRowTrailing
  trailingContent?: ReactNode
  /** The whole row is one link; ignored for toggle and button rows (one target per row) */
  href?: string
  /** false where opening the page leaves a trace: a committee opens a student (P5 §6.2.7) */
  prefetch?: false
  onClick?: MouseEventHandler<HTMLButtonElement>
  /** summary: muted label on the left, `text-body-strong` value on the right (review steps, verify facts) */
  variant?: 'default' | 'summary'
  as?: 'div' | 'li'
  className?: string
}
export type ListRowProps = Own & Omit<HTMLAttributes<HTMLElement>, keyof Own | 'children'>

// The row bleeds 12 px past the column on both sides so the mist hover (radius 16) is inset around aligned text.
const ROW = 'flex items-center gap-3.5 rounded-field px-3'
const PRESSABLE = 'transition-colors duration-(--dur-fast) ease-standard hover:bg-mist active:bg-mist'

/** Fammy settings / plan / session row (docs/02 §5.6.7). */
export function ListRow({
  label,
  sublabel,
  value,
  leading,
  trailing,
  trailingContent,
  href,
  prefetch,
  onClick,
  variant = 'default',
  as: Root = 'div',
  className,
  ...rest
}: ListRowProps) {
  const control = trailing === 'toggle' || trailing === 'button'
  const pressable = !control && (href !== undefined || onClick !== undefined)
  const end = trailing ?? (pressable ? 'chevron' : 'none')
  const summary = variant === 'summary'
  // The room the words keep before a value or a tag moves under them
  const words =
    value != null && sublabel == null ? 'flex-[1_1_6rem]' : end === 'tag' ? 'flex-[1_1_10rem]' : 'flex-[1_1_8rem]'

  // What stands at the end of every row alike stays on its line; a tag or a button may move under a long label.
  const fixed =
    end === 'chevron' ? (
      <Glyph name="chevron-right" size={20} className="shrink-0 text-gray" />
    ) : (
      end === 'toggle' &&
      trailingContent != null && (
        <span className="flex shrink-0 items-center @max-[14rem]:ml-auto">{trailingContent}</span>
      )
    )

  const body = (
    <>
      {leading != null && <span className="flex shrink-0 items-center">{leading}</span>}
      {/* The divider runs from the label's left edge to the right edge; the last row of a group has none. */}
      <span
        className={cn(
          'flex min-w-0 flex-1 items-center gap-3.5 self-stretch border-b border-line py-2.5 group-last/row:border-b-0',
          sublabel != null ? 'min-h-16' : 'min-h-14',
          // very large text on a phone: beside a switch the words would stand letter by letter, so it moves under them
          end === 'toggle' && '@max-[14rem]:flex-wrap @max-[14rem]:gap-y-1',
        )}
      >
        {/* wraps: a value that cannot fit beside the label (a nowrap code at 320 px) moves under it */}
        <span
          className={cn(
            'flex min-w-0 flex-1 flex-wrap items-center gap-x-3.5 gap-y-1',
            end === 'toggle' && '@max-[14rem]:basis-full',
          )}
        >
          <span className={cn('flex min-w-0 flex-col wrap-anywhere @max-[14rem]:hyphens-auto', words)}>
            <span className={cn('text-body', summary && 'text-muted')}>{label}</span>
            {sublabel != null && <span className="text-small text-muted">{sublabel}</span>}
          </span>
          {value != null && (
            <span
              className={cn(
                'ml-auto max-w-full shrink-0 text-right wrap-anywhere',
                summary ? 'text-body-strong' : 'text-label text-muted',
              )}
            >
              {value}
            </span>
          )}
          {(end === 'tag' || end === 'button') && trailingContent != null && (
            <span className="flex max-w-full min-w-0 items-center">{trailingContent}</span>
          )}
        </span>
        {fixed}
      </span>
    </>
  )

  let row: ReactNode
  if (trailing === 'toggle') {
    // A <label> labels its first button descendant: the row text names the switch and a tap anywhere flips it.
    row = <label className={cn(ROW, PRESSABLE, 'cursor-pointer')}>{body}</label>
  } else if (!control && href !== undefined) {
    row = (
      <Link href={href} prefetch={prefetch} className={cn(ROW, PRESSABLE)}>
        {body}
      </Link>
    )
  } else if (!control && onClick !== undefined) {
    row = (
      <button type="button" onClick={onClick} className={cn(ROW, PRESSABLE, 'w-full text-left')}>
        {body}
      </button>
    )
  } else {
    row = <div className={ROW}>{body}</div>
  }

  return (
    <Root className={cn('group/row @container -mx-3', className)} {...rest}>
      {row}
    </Root>
  )
}
