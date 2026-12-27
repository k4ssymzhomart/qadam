import { useTranslations } from 'next-intl'
import type { PortalCounters as Counters } from '../types'

/** «1 240 часов · 86 работ · 34 акции» in the violet panel of the portal (docs/02 §7.1, P5-S18) [F5.3, G3]. */
export function PortalCounters({ counters: { hours, works, actions } }: { counters: Counters }) {
  const t = useTranslations('portal.stats')
  return (
    <p className="text-heading text-white" data-testid="portal-counters">
      {/* Half an hour says nothing here: only the full ones are told */}
      {[t('hours', { n: Math.floor(hours) }), t('works', { n: works }), t('actions', { n: actions })].join(' · ')}
    </p>
  )
}
