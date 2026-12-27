import { useTranslations } from 'next-intl'
import { ListRow } from '@/components/ui/list-row'
import type { ScanTarget } from '../types'

/** «Выбери акцию»: several actions can be marked right now (P3-S15). */
export function ScanTargetPicker({
  targets,
  titled = true,
}: {
  targets: readonly ScanTarget[]
  /** `false` in a sheet that has the title already */
  titled?: boolean
}) {
  const t = useTranslations('scan')
  return (
    <div data-testid="scan-target-picker" className="flex flex-col gap-4">
      {titled && <h1 className="text-title">{t('pick')}</h1>}
      <ul>
        {targets.map(({ id, title, timeLabel, location }) => (
          <ListRow
            key={id}
            as="li"
            data-id={id}
            label={title}
            sublabel={[timeLabel, location].filter(Boolean).join(' · ')}
            href={`/scan?initiative=${id}`}
          />
        ))}
      </ul>
    </div>
  )
}
