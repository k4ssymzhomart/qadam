import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { Skeleton } from '@/components/ui/skeleton'

export default function CertificatesLoading() {
  const t = useTranslations('certificates')
  return (
    <div className="mx-auto max-w-reading">
      <AppHeader variant="pushed" title={t('title')} back="/me" />
      <Skeleton variant="row" count={4} className="px-page lg:px-page-lg pt-2" />
    </div>
  )
}
