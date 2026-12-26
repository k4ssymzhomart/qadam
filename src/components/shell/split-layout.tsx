import type { ReactNode } from 'react'
import { Art } from '@/components/ui/art'
import { RepsPattern } from '@/components/ui/reps-pattern'
import { assertArtOnViolet, type ArtName } from '@/config/art'
import { cn } from '@/lib/cn'

type SplitLayoutProps = {
  art: ArtName
  /** up to two support objects at 96 in the panel's upper corners */
  supports?: [ArtName, ArtName?]
  anchor?: 'center' | 'bottom'
  /** `fixed` 472 beside the rail · `half` 50 % (max 720) on public pages */
  panel: 'fixed' | 'half'
  /** the panel starts below a public top bar (80 px) */
  belowTopBar?: boolean
  /** shown below 1200 px above the column: a HeroBlock (mobile) or the tablet hero card */
  hero?: ReactNode
  /** extra content inside the panel's quiet zone (e.g. P5's counter line) */
  panelFooter?: ReactNode
  children: ReactNode
  /** the words need more room beside the panel (files and links, docs/02 §7.10) */
  wide?: boolean
  /** the picture is not known yet: the circle of `HeroBlock` */
  loading?: boolean
  className?: string
}

/** Fammy desktop "Today" (docs/02 §6.5): violet picture panel + the words column. */
export function SplitLayout({
  art,
  supports,
  anchor = 'center',
  panel,
  belowTopBar,
  hero,
  panelFooter,
  children,
  wide = false,
  loading = false,
  className,
}: SplitLayoutProps) {
  assertArtOnViolet(art, 420)
  for (const s of supports ?? []) if (s) assertArtOnViolet(s, 96)
  return (
    <div className={cn('lg:flex', className)}>
      {hero && <div className="lg:hidden">{hero}</div>}
      <div
        data-surface="violet"
        className={cn(
          'relative isolate hidden overflow-hidden bg-violet lg:sticky lg:flex lg:shrink-0',
          belowTopBar ? 'lg:top-20 lg:h-[calc(100dvh-5rem)]' : 'lg:top-0 lg:h-dvh',
          panel === 'fixed' ? 'lg:w-panel' : 'lg:w-1/2 lg:max-w-detail',
          anchor === 'bottom' ? 'items-end justify-center' : 'items-center justify-center',
        )}
      >
        <RepsPattern scale="lg" quiet={panelFooter ? 'bottom' : 'none'} />
        {supports?.[0] && <Art name={supports[0]} size={96} className="absolute left-10 top-[90px]" />}
        {supports?.[1] && <Art name={supports[1]} size={96} className="absolute left-[340px] top-[150px]" />}
        {loading ? (
          <div aria-hidden="true" className="size-64 rounded-full bg-violet-tint motion-safe:animate-pulse-soft" />
        ) : (
          <Art name={art} size={420} priority />
        )}
        {panelFooter && <div className="absolute inset-x-0 bottom-0 px-12 pb-12">{panelFooter}</div>}
      </div>
      <div className="flex flex-1 justify-center">
        <div
          className={cn(
            'w-full max-w-column px-page py-8 md:px-0 lg:flex lg:min-h-[calc(100dvh-5rem)] lg:flex-col lg:justify-center lg:py-24',
            wide && 'lg:max-w-reading',
          )}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
