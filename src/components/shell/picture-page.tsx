import type { ReactNode } from 'react'
import { HeroBlock } from '@/components/ui/hero-block'
import type { ArtName } from '@/config/art'
import { AppHeader } from './app-header'
import { SplitLayout } from './split-layout'

type PicturePageProps = {
  art: ArtName
  supports?: [ArtName, ArtName?]
  /** Names the page in the header; the visible h1 belongs to the words block. */
  title: string
  /** While it is not known which picture comes (`loading.tsx`) */
  loading?: boolean
  children: ReactNode
  'data-testid'?: string
}

/** A tab root of archetype A (docs/02 §7.4, §7.5): the violet picture with the root header, then the words. */
export function PicturePage({ art, supports, title, loading, children, ...rest }: PicturePageProps) {
  return (
    <SplitLayout
      art={art}
      supports={supports}
      panel="fixed"
      loading={loading}
      hero={
        <div className="md:px-page md:pt-6">
          <HeroBlock
            art={art}
            size="hero"
            loading={loading}
            className="md:mx-auto md:max-w-column"
            header={<AppHeader variant="root" tone="violet" title={title} hideTitle />}
          />
        </div>
      }
    >
      <div className="flex flex-col gap-6" {...rest}>
        {children}
      </div>
    </SplitLayout>
  )
}
