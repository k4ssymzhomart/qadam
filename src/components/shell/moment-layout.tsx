import type { ReactNode } from 'react'
import { Art } from '@/components/ui/art'
import { RepsPattern } from '@/components/ui/reps-pattern'
import { assertArtOnViolet, type ArtName } from '@/config/art'

type MomentLayoutProps = {
  /** `AppHeader variant="focused" tone="violet"` */
  header?: ReactNode
  art?: ArtName
  artSize?: 124 | 212 | 280
  /** instead of art, e.g. a QRCard (P3) */
  picture?: ReactNode
  title: string
  body?: string
  /** a white `lg` Button */
  primary?: ReactNode
  /** a ghost Button with tone="onViolet" */
  secondary?: ReactNode
  'data-testid'?: string
}

/** Archetype C (docs/02 §6.10): violet everywhere, white type, a white action; the status bar stays white. */
export function MomentLayout({
  header,
  art,
  artSize = 280,
  picture,
  title,
  body,
  primary,
  secondary,
  ...rest
}: MomentLayoutProps) {
  if (art) assertArtOnViolet(art, artSize)
  return (
    <div
      data-surface="violet"
      data-moment
      className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-violet text-white"
      {...rest}
    >
      <RepsPattern scale="md" quiet="bottom" className="lg:hidden" />
      <RepsPattern scale="lg" quiet="bottom" className="hidden lg:block" />
      {header}
      {/* On a phone a message fits under the last button: this page has no bar for it to stand on (FocusedShell) */}
      <div className="mx-auto flex w-full max-w-column flex-1 flex-col items-center justify-center gap-6 px-page py-8 text-center max-md:pb-[calc(var(--safe-bottom)+4.5rem)]">
        {picture ?? (art && <Art name={art} size={artSize} priority />)}
        <h1 className="max-w-full text-title-l wrap-break-word max-[359px]:text-title">{title}</h1>
        {body && <p className="text-body">{body}</p>}
        {(primary || secondary) && (
          <div className="flex w-full flex-col gap-3">
            {primary}
            {secondary}
          </div>
        )}
      </div>
    </div>
  )
}
