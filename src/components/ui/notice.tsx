import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import type { ArtName } from '@/config/art'
import { cn } from '@/lib/cn'
import { Art } from './art'
import { Glyph, type GlyphName } from './glyph'

export type NoticeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

type NoticeProps = Omit<ComponentPropsWithoutRef<'div'>, 'title' | 'role'> & {
  tone?: NoticeTone
  title?: ReactNode
  children?: ReactNode
  /** e.g. a soft `Button` (retry) or a `TextLink` */
  action?: ReactNode
  /** 40 px art instead of the 20 px glyph */
  art?: ArtName
  /** `alert` when the notice appears after a submit (server errors in forms) */
  live?: 'status' | 'alert'
}

// Soft fills take only their own *-ink text (docs/02 §2.3 rule 2); info = lilac with a violet-press title.
const TONE: Record<NoticeTone, { box: string; title: string; body: string; glyph: GlyphName }> = {
  neutral: { box: 'bg-mist text-ink', title: 'text-ink', body: 'text-ink', glyph: 'info' },
  info: { box: 'bg-lilac text-violet-press', title: 'text-violet-press', body: 'text-ink', glyph: 'info' },
  success: {
    box: 'bg-success-soft text-success-ink',
    title: 'text-success-ink',
    body: 'text-success-ink',
    glyph: 'check-circle',
  },
  warning: {
    box: 'bg-warning-soft text-warning-ink',
    title: 'text-warning-ink',
    body: 'text-warning-ink',
    glyph: 'alert',
  },
  danger: { box: 'bg-danger-soft text-danger-ink', title: 'text-danger-ink', body: 'text-danger-ink', glyph: 'alert' },
}

/** Notice (docs/02 §5.4.6): teacher feedback, pending accounts, privacy explanations, server errors in forms. */
export function Notice({
  tone = 'neutral',
  title,
  children,
  action,
  art,
  live = 'status',
  className,
  ...rest
}: NoticeProps) {
  const style = TONE[tone]
  return (
    <div role={live} data-tone={tone} className={cn('flex gap-3 rounded-option p-4', style.box, className)} {...rest}>
      {art ? (
        <Art name={art} size={40} className="self-start" />
      ) : (
        <Glyph name={style.glyph} size={20} className={cn('shrink-0', title ? 'mt-0.5' : undefined)} />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {title && <p className={cn('text-body-strong', style.title)}>{title}</p>}
        {children && <div className={cn('text-label', style.body)}>{children}</div>}
        {action && <div className="mt-2 flex flex-wrap items-center gap-2">{action}</div>}
      </div>
    </div>
  )
}
