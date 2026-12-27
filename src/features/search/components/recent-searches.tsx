import { useTranslations } from 'next-intl'
import { useId } from 'react'
import { Button } from '@/components/ui/button'
import { Glyph } from '@/components/ui/glyph'
import { ListRow } from '@/components/ui/list-row'

type RecentSearchesProps = { searches: string[]; onPick: (search: string) => void; onClear: () => void }

/** «Недавние», the last eight on this device */
export function RecentSearches({ searches, onPick, onClear }: RecentSearchesProps) {
  const t = useTranslations('search')
  const tUi = useTranslations('ui')
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="mt-6 first:mt-4" data-testid="search-recent">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 id={titleId} className="text-heading">
          {t('recent')}
        </h2>
        <Button
          variant="ghost"
          onClick={onClear}
          aria-label={t('clearRecent')}
          className="-mr-4"
          data-testid="search-recent-clear"
        >
          {tUi('clear')}
        </Button>
      </div>
      <ul>
        {searches.map((search) => (
          <ListRow
            key={search}
            as="li"
            leading={<Glyph name="clock" size={24} className="text-muted" />}
            label={search}
            trailing="none"
            onClick={() => onPick(search)}
            data-testid="search-recent-item"
          />
        ))}
      </ul>
      <p className="mt-3 text-small text-muted">{t('recentNote')}</p>
    </section>
  )
}
