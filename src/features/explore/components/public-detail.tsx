import type { ReactNode } from 'react'
import { DetailLayout } from '@/components/shell/detail-layout'
import { HeroBlock } from '@/components/ui/hero-block'
import type { ArtName } from '@/config/art'
import { BackToShowcase } from './back-to-showcase'

type PublicDetailProps = {
  art: ArtName
  /** White words on the violet card from 1200 px; the phone has them in `aside` */
  heroContent: ReactNode
  aside: ReactNode
  children: ReactNode
}

/** The page of one public item: `DetailLayout` below the bar of the public shell, which stays at the top. */
export function PublicDetail({ art, heroContent, aside, children }: PublicDetailProps) {
  return (
    <div className="lg:[&_aside]:top-26">
      <DetailLayout
        art={art}
        hero={
          <div className="md:px-5 md:pt-6">
            <HeroBlock
              art={art}
              size="hero"
              header={
                <div className="flex min-h-header items-center px-3">
                  <BackToShowcase />
                </div>
              }
              className="min-h-hero md:mx-auto md:max-w-reading"
            />
          </div>
        }
        heroContent={
          <div className="flex flex-col gap-3 wrap-anywhere">
            <BackToShowcase className="-ml-2.5" />
            {heroContent}
          </div>
        }
        aside={aside}
      >
        {children}
      </DetailLayout>
    </div>
  )
}
