import { useTranslations } from 'next-intl'

type PlaceRowProps = {
  place: number | string
  /** The name of the team, never its people */
  team: string
  /** `span`: inside a paragraph, such as the question of a `ConfirmSheet` */
  as?: 'li' | 'span'
}

/** «1 место  Команда»: the names stand in one column; under the place only when the text is very large. */
export function PlaceRow({ place, team, as: Tag = 'li' }: PlaceRowProps) {
  const t = useTranslations('hackathons')
  return (
    <Tag className="flex flex-wrap items-baseline gap-x-3 text-body">
      <span className="min-w-16 text-small-strong text-muted">{t('place', { n: place })}</span>
      <span className="min-w-0 flex-[1_1_8rem] wrap-anywhere">{team}</span>
    </Tag>
  )
}
