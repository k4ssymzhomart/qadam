import { useTranslations } from 'next-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { exploreQuery, type ExploreState } from '../state'
import { NothingFound } from './explore-more'

/** Nothing under this chip, or nothing that fits the search (docs/02 §7.33 rows 16 and 3). */
export function ExploreEmpty({ state }: { state: ExploreState }) {
  const t = useTranslations('explore')
  const tVolunteer = useTranslations('volunteer')
  const tHackathons = useTranslations('hackathons')
  if (exploreQuery(state)) return <NothingFound />
  if (state.chip === 'volunteering')
    return <EmptyState art="megaphone" title={tVolunteer('empty')} body={t('emptyPublicBody')} />
  if (state.chip === 'hackathons')
    return <EmptyState art="trophy" title={tHackathons('empty')} body={t('emptyPublicBody')} />
  return <EmptyState art="book" title={t('empty')} body={t('emptyBody')} />
}
