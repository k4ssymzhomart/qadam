import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { Skeleton } from '@/components/ui/skeleton'

/** The title at once, then the button and the partners in their final sizes. */
export default function PartnersLoading() {
  const t = useTranslations('nav')
  return (
    <div className="min-h-[calc(100dvh-var(--tabbar-h))] bg-mist md:min-h-dvh">
      <div className="bg-white lg:bg-transparent">
        <AppHeader variant="root" title={t('partners')} />
      </div>
      <div className="flex flex-col gap-6 px-page py-6 max-[359px]:px-page-sm lg:max-w-app lg:px-page-lg">
        <Skeleton variant="card" tone="white" cardHeight={48} className="w-52" />
        <Skeleton
          variant="card"
          count={4}
          tone="white"
          cardHeight={200}
          className="grid grid-cols-[repeat(auto-fill,minmax(min(22rem,100%),1fr))] gap-4 lg:hidden"
        />
        <Skeleton variant="card" tone="white" cardHeight={364} className="hidden lg:flex" />
      </div>
    </div>
  )
}
