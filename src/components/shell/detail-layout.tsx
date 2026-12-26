import type { ReactNode } from 'react'
import { Art } from '@/components/ui/art'
import { RepsPattern } from '@/components/ui/reps-pattern'
import { assertArtOnViolet, type ArtName } from '@/config/art'

type DetailLayoutProps = {
  art: ArtName
  /** below 1200 px: the HeroBlock (mobile) or hero card (tablet) */
  hero?: ReactNode
  /** white words on the desktop hero card (title, pills) */
  heroContent?: ReactNode
  /** status pills, the ink primary, Ring or facts, secondary actions */
  aside: ReactNode
  children: ReactNode
}

/** Detail pages (docs/02 §6.7): desktop hero card + main 720 + sticky aside 360; stacked below 1200. */
export function DetailLayout({ art, hero, heroContent, aside, children }: DetailLayoutProps) {
  assertArtOnViolet(art, 212)
  return (
    <div className="lg:px-page-lg lg:py-12">
      {hero && <div className="lg:hidden">{hero}</div>}
      <div
        data-surface="violet"
        className="relative isolate mx-auto hidden min-h-70 max-w-[69rem] items-center justify-between gap-6 overflow-hidden rounded-sheet bg-violet px-12 text-white lg:flex"
      >
        <RepsPattern scale="lg" quiet="start" />
        {/* `min-w-0`: one very long word breaks instead of pushing the picture out of the card */}
        <div className="flex min-w-0 flex-col gap-3 py-8">{heroContent}</div>
        <Art name={art} size={212} priority />
      </div>
      <div className="mx-auto flex max-w-[69rem] flex-col gap-6 px-page py-8 md:max-w-reading md:px-0 lg:max-w-[69rem] lg:flex-row-reverse lg:items-start lg:justify-between lg:py-6">
        <aside className="flex w-full flex-col gap-4 lg:sticky lg:top-6 lg:w-90">{aside}</aside>
        <div className="flex w-full max-w-detail flex-col gap-8">{children}</div>
      </div>
    </div>
  )
}
