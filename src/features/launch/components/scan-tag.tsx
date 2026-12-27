import { useTranslations } from 'next-intl'
import { StatusPill, type StatusValue } from '@/components/ui/status-pill'
import type { ResultScreen } from '../scan-contract'

/** What a scan came to, in a word and in the colour its screen had: a row of «Последние сканы». */
export function ScanTag({ screen }: { screen: ResultScreen }) {
  const t = useTranslations('launch.shift')
  const [status, label] = ((): [StatusValue<'scan_result'>, string] => {
    switch (screen) {
      case 'valid':
        return ['redeemed', t('tagRedeemed')]
      case 'givenByYou':
        return ['redeemed', t('tagMine')]
      case 'used':
        return ['already_used', t('tagRepeat')]
      case 'void':
        return ['invalid', t('tagVoid')]
      case 'unknown':
      case 'registrationQr':
        return ['invalid', t('tagUnknown')]
      case 'closed':
        return ['campaign_closed', t('tagClosed')]
      case 'slowDown':
        return ['campaign_closed', t('tagSlow')]
      case 'noAccess':
        return ['not_authorized', t('tagNoAccess')]
    }
  })()
  return <StatusPill kind="scan_result" status={status} label={label} />
}
