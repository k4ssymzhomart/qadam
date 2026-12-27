import { useTranslations } from 'next-intl'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import type { ArtName } from '@/config/art'
import { cn } from '@/lib/cn'
import { Art } from './art'
import { IconButton } from './icon-button'
import { TextLink } from './text-link'

export type PromoAction = { label: string; href?: string; onClick?: () => void; external?: boolean; testId?: string }

type PromoCardProps = Omit<ComponentPropsWithoutRef<'div'>, 'title'> & {
  art: ArtName
  title: ReactNode
  body?: ReactNode
  /** A link with `href`, otherwise a button styled the same; never an ink button. */
  action: PromoAction
  /** Shows the dismiss button (`ui.dismiss`); the caller stores the dismissal per device. */
  onDismiss?: () => void
}

// The TextLink look (docs/02 §5.2.3) in violet-press, for the button form of the action.
const ACTION_BUTTON =
  'inline-flex min-h-11 items-center gap-1 text-left text-label font-semibold text-violet-press underline-offset-4 hover:underline focus-visible:underline'

/** PromoCard (docs/02 §5.4.7): Telegram linking, PWA install, profile nudges, coordinator notes. */
export function PromoCard({ art, title, body, action, onDismiss, className, ...rest }: PromoCardProps) {
  const t = useTranslations('ui')
  return (
    <div className={cn('@container rounded-card bg-lilac p-4.5', className)} {...rest}>
      {/* Very large text on a phone: beside the picture there is no room for a word, so the words go under it */}
      <div className="flex items-start gap-3.5 @max-[12rem]:flex-wrap @max-[12rem]:gap-y-2">
        <Art name={art} size={40} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 wrap-anywhere @max-[12rem]:order-last @max-[12rem]:basis-full">
          <p className="text-body-strong text-ink @max-[12rem]:hyphens-auto">{title}</p>
          {body && <p className="text-small text-muted">{body}</p>}
          {action.href !== undefined ? (
            <TextLink
              href={action.href}
              tone="violet-press"
              external={action.external}
              onClick={action.onClick}
              data-testid={action.testId}
              className="-mb-3 self-start"
            >
              {action.label}
            </TextLink>
          ) : (
            <button
              type="button"
              onClick={action.onClick}
              data-testid={action.testId}
              className={cn(ACTION_BUTTON, '-mb-3 self-start')}
            >
              {action.label}
            </button>
          )}
        </div>
        {onDismiss && (
          <IconButton
            glyph="close"
            label={t('dismiss')}
            variant="lilac"
            size="sm"
            className="-mt-2.5 -mr-2.5 @max-[12rem]:ml-auto"
            onClick={onDismiss}
          />
        )}
      </div>
    </div>
  )
}
