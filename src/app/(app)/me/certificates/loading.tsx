import { useTranslations } from 'next-intl'
import { CERTIFICATE_GRID } from '@/components/certificates/certificate-card'
import { AppHeader } from '@/components/shell/app-header'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/cn'

/** The title, the segments and the cards where the page puts them (docs/02 §7.15). */
export default function CertificatesLoading() {
  const t = useTranslations('certificates')
  return (
    <div className="lg:min-h-dvh lg:bg-mist">
      <div className="mx-auto max-w-app">
        <AppHeader variant="pushed" onMist title={t('title')} back="/me" />
        <div className="px-page pt-2 max-[359px]:px-page-sm lg:px-page-lg lg:pt-4">
          {(['mist', 'white'] as const).map((tone) => (
            <div key={tone} className={tone === 'mist' ? 'lg:hidden' : 'max-lg:hidden'}>
              <Skeleton variant="card" count={1} cardHeight={44} tone={tone} className="lg:max-w-reading" />
              <Skeleton
                variant="card"
                count={4}
                cardHeight={148}
                tone={tone}
                className={cn(CERTIFICATE_GRID, 'mt-6')}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
