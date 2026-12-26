'use client'
import { useTranslations } from 'next-intl'
import { useId, type ReactNode } from 'react'
import { Glyph } from '@/components/ui/glyph'
import { TextLink } from '@/components/ui/text-link'
import type { ExploreState } from '../state'
import { useExplore } from './explore-controls'

type ExploreSectionProps = {
  title: string
  /** The chosen chip already says it: the heading is there for screen readers only */
  quiet?: boolean
  /** Under «Все»: the view that lists all of this kind */
  all?: ExploreState['chip']
  children: ReactNode
  'data-testid': string
}

/** One kind of the showcase. «Все ›» keeps what is searched for, as the chips do. */
export function ExploreSection({ title, quiet = false, all, children, ...rest }: ExploreSectionProps) {
  const tUi = useTranslations('ui')
  const { state, linkTo } = useExplore()
  const titleId = useId()
  const heading = (
    <h2 id={titleId} className={quiet ? 'sr-only' : 'min-w-0 text-heading'}>
      {title}
    </h2>
  )
  return (
    <section aria-labelledby={titleId} className={quiet ? 'mt-6' : undefined} {...rest}>
      {quiet ? (
        heading
      ) : (
        <div className="mt-8 mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
          {heading}
          {all && (
            <TextLink
              {...linkTo({ ...state, chip: all, page: 1 })}
              aria-describedby={titleId}
              className="min-w-11 shrink-0 justify-end" // «All» is a short word
              data-testid={`explore-all-${all}`}
            >
              {tUi('all')}
              <Glyph name="chevron-right" size={16} />
            </TextLink>
          )}
        </div>
      )}
      {children}
    </section>
  )
}
