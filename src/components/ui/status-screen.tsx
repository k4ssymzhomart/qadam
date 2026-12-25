import { useTranslations } from 'next-intl'
import type { ComponentPropsWithoutRef } from 'react'
import type { ArtName } from '@/config/art'
import { cn } from '@/lib/cn'
import type { ButtonProps } from './button'
import { EmptyState } from './empty-state'

export type StatusKind = 'offline' | 'error' | 'notFound' | 'noAccess' | 'pending'

type Base = Omit<ComponentPropsWithoutRef<'div'>, 'title'> & {
  /** Ink `lg` by default; soft for `offline` (docs/02 §7.33 row 17). */
  action?: ButtonProps
  /** h1 by default: the state is the page's main heading. */
  headingLevel?: 'h1' | 'h2' | 'h3'
}
type StatusScreenProps = Base &
  (
    | { kind: 'offline' | 'error' | 'notFound'; title?: string; body?: string; reason?: undefined }
    /** `reason` is the body line (docs/02 §7.33 row 20) */
    | { kind: 'noAccess'; reason?: string; title?: string; body?: string }
    /** P2 fills the copy of the teacher pending state */
    | { kind: 'pending'; title: string; body: string; reason?: undefined }
  )

// docs/02 §7.33 rows 17–20 (+ hourglass for the pending teacher, docs/02 §4.11)
const ART: Record<StatusKind, ArtName> = {
  offline: 'cloud',
  error: 'lifering',
  notFound: 'compass',
  noAccess: 'lock',
  pending: 'hourglass',
}

/**
 * Full-page system states that keep the caller's shell (docs/02 §5.4.13): an `EmptyState size="screen"` with the
 * fixed art and copy. Guests get `notFound` for hidden records, so a private record never leaks.
 */
export function StatusScreen({
  kind,
  reason,
  title,
  body,
  action,
  headingLevel = 'h1',
  className,
  ...rest
}: StatusScreenProps) {
  const t = useTranslations('errors')
  const copy: Record<StatusKind, () => [string | undefined, string | undefined]> = {
    offline: () => [t('offline'), t('offlineBody')],
    error: () => [t('serverTitle'), t('serverBody')],
    notFound: () => [t('notFound'), t('notFoundBody')],
    noAccess: () => [t('noAccess'), reason],
    pending: () => [undefined, undefined],
  }
  const [defaultTitle, defaultBody] = copy[kind]()
  return (
    <EmptyState
      data-testid="status-screen"
      data-kind={kind}
      size="screen"
      art={ART[kind]}
      title={title ?? defaultTitle}
      body={body ?? defaultBody}
      action={action && ({ variant: kind === 'offline' ? 'soft' : 'ink', ...action } as ButtonProps)}
      headingLevel={headingLevel}
      className={cn('flex-1 px-page max-[359px]:px-page-sm md:px-0', className)}
      {...rest}
    />
  )
}
