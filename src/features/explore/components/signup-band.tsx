import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

/** For guests only (docs/02 §7.32). `src` tells P2 where the sign-up came from (G3). */
export function SignupBand() {
  const t = useTranslations('explore')
  const tAuth = useTranslations('auth')
  return (
    // 14rem: only text at 200 % on a phone is that narrow. The long word on the button then needs all the room.
    <div className="@container mt-8 lg:mt-12">
      <Card
        as="section"
        tone="violet"
        quiet="bottom"
        pattern="md"
        padding={24}
        radius="sheet"
        className="gap-6 md:flex-row md:flex-wrap md:items-center md:justify-between lg:p-12 @max-[14rem]:p-4.5 @max-[14rem]:hyphens-auto"
      >
        <h2 className="min-w-0 text-title wrap-break-word md:flex-1 lg:text-display-xl">{t('band')}</h2>
        <Button
          href="/signup?role=student&src=showcase"
          variant="white"
          className="shrink-0 @max-[14rem]:px-3"
          data-testid="explore-band-signup"
        >
          {tAuth('signUp')}
        </Button>
      </Card>
    </div>
  )
}
