import { useTranslations } from 'next-intl'
import { useId } from 'react'
import { useStudentLink } from '@/components/committee/student-link'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { ListRow, type ListRowProps } from '@/components/ui/list-row'
import type { ArtName } from '@/config/art'
import type { SearchGroup, SearchSection } from '../types'

const ART: Record<SearchSection, ArtName> = {
  initiatives: 'megaphone',
  works: 'document',
  hackathons: 'trophy',
  teams: 'blocks',
  profiles: 'nametag',
}
/** Of each section under «Всё», so that the next one is not a long way down; its chip has the rest of what came. */
const FEW = 5

type SearchResultsProps = {
  groups: SearchGroup[]
  /** One section, under its chip: everything that came */
  whole: boolean
  onSection: (section: SearchSection) => void
}

/** What was found, by section (P5-S14). A row without an address is no link: this role has no screen for it. */
export function SearchResults({ groups, whole, onSection }: SearchResultsProps) {
  return groups.map((group) => (
    <Group
      key={group.section}
      {...group}
      hits={whole ? group.hits : group.hits.slice(0, FEW)}
      onMore={!whole && group.hits.length > FEW ? () => onSection(group.section) : undefined}
    />
  ))
}

function Group({ section, hits, onMore }: SearchGroup & { onMore?: () => void }) {
  const t = useTranslations('search')
  const titleId = useId()
  const name = t(`sections.${section}`)
  return (
    <section aria-labelledby={titleId} className="mt-6 first:mt-4" data-testid={`search-group-${section}`}>
      <h2 id={titleId} className="mb-1 text-heading wrap-break-word @max-[16rem]:hyphens-auto">
        {name}
      </h2>
      <ul>
        {hits.map(({ id, title, subtitle, href }) => {
          const row = {
            as: 'li',
            leading: <Art name={ART[section]} size={28} />,
            label: title,
            sublabel: subtitle && <span className="line-clamp-2">{subtitle}</span>,
            'data-testid': 'search-result',
            'data-id': id,
          } as const
          if (href?.startsWith('/committee/students/')) return <StudentRow key={id} studentId={id} {...row} />
          // Another list with every word: nothing is fetched ahead of time
          return <ListRow key={id} {...row} href={href ?? undefined} prefetch={false} />
        })}
      </ul>
      {onMore && (
        <Button variant="ghost" onClick={onMore} className="-ml-4" data-testid={`search-more-${section}`}>
          {t('showMore', { section: name })}
        </Button>
      )}
    </section>
  )
}

/** A committee that opens a student leaves a line the student reads: one, however often the row is tapped. */
function StudentRow({ studentId, ...row }: { studentId: string } & ListRowProps) {
  return <ListRow {...row} {...useStudentLink(studentId)} />
}
