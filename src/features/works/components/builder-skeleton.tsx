import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedPage } from '@/components/shell/focused-page'
import { SplitLayout } from '@/components/shell/split-layout'
import { HeroBlock } from '@/components/ui/hero-block'
import { Skeleton } from '@/components/ui/skeleton'
import { MY_WORKS } from './work-sent'

/** A step of the builder before anybody knows which one it is: the draft, or the device, has to say it first. */
export function BuilderSkeleton() {
  const t = useTranslations('projects')
  return (
    <Frame title={t('new')} close="/projects">
      <Skeleton variant="line" />
      <Skeleton variant="card" cardHeight={120} />
      <Skeleton variant="row" count={2} />
    </Frame>
  )
}

/** The editor until the work is read, and until the device has added what it still keeps of it. */
export function EditorSkeleton() {
  const t = useTranslations('projects')
  return (
    <Frame title={t('editTitle')} close={MY_WORKS} wide>
      <h1 className="text-title wrap-break-word">{t('editTitle')}</h1>
      <Skeleton variant="line" />
      <Skeleton variant="row" count={1} />
      <Skeleton variant="card" cardHeight={120} />
      <Skeleton variant="row" count={4} />
    </Frame>
  )
}

function Frame({
  title,
  close,
  wide,
  children,
}: {
  title: string
  close: string
  wide?: boolean
  children: ReactNode
}) {
  const header = { variant: 'focused', title, close } as const
  return (
    <FocusedPage>
      <SplitLayout
        art="lightbulb"
        panel="fixed"
        loading
        wide={wide}
        hero={
          <div className="md:px-page md:pt-6">
            <HeroBlock
              art="lightbulb"
              size="compact"
              loading
              className="md:mx-auto md:max-w-column"
              header={<AppHeader {...header} tone="violet" />}
            />
          </div>
        }
      >
        <div className="-mx-3 mb-6 hidden lg:block">
          <AppHeader {...header} />
        </div>
        <div className="flex flex-col gap-6">{children}</div>
      </SplitLayout>
    </FocusedPage>
  )
}
