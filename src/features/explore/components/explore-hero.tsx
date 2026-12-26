import { useTranslations } from 'next-intl'
import { Art } from '@/components/ui/art'
import { HeroBlock } from '@/components/ui/hero-block'
import { RepsPattern } from '@/components/ui/reps-pattern'

/** docs/02 §7.32: the picture above the words, and from 1200 px one violet band with both. */
export function ExploreHero() {
  const t = useTranslations('explore')
  return (
    <div className="lg:relative lg:isolate lg:overflow-hidden lg:bg-violet lg:text-white">
      <RepsPattern scale="lg" quiet="start" className="hidden lg:block" />
      <div className="md:px-page md:pt-6 lg:hidden">
        {/* The bar of the page above it already keeps clear of the notch */}
        <HeroBlock art="compass" size="compact" header={<></>} className="min-h-hero-compact" />
      </div>
      <div className="mx-auto flex max-w-landing items-center justify-between gap-6 px-page pt-6 max-[359px]:px-page-sm lg:min-h-105 lg:px-page-lg lg:pt-0">
        <div className="flex min-w-0 flex-col gap-2 lg:gap-4">
          <h1 className="text-title wrap-break-word lg:text-display-xl">{t('title')}</h1>
          <p className="max-w-reading text-body text-muted lg:text-lead lg:text-white">{t('lead')}</p>
        </div>
        <Art name="compass" size={420} priority className="hidden lg:block" />
      </div>
    </div>
  )
}
