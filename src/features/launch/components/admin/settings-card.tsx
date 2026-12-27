import { useLocale, useTranslations } from 'next-intl'
import { BentoCard } from '@/components/shell/bento-grid'
import { ListRow } from '@/components/ui/list-row'
import type { Locale } from '@/i18n/locales'
import { formatNumber, formatShortDateTime, parseAlmatyLocal } from '@/lib/dates'
import type { CampaignFormOptions, CampaignFormValues } from '../../types'
import { EditCampaign } from './campaign-form'

type SettingsCardProps = { campaignId: string; settings: CampaignFormValues; options: CampaignFormOptions }

/** «Настройки» (P6-S1), only for the admin: what is set, to be read before the start, and the form behind «Изменить». */
export function SettingsCard({ campaignId, settings, options }: SettingsCardProps) {
  const t = useTranslations('launch.admin')
  const tCommon = useTranslations('common')
  const locale = useLocale() as Locale
  const moment = (at: string) => {
    const time = parseAlmatyLocal(at)
    return time ? formatShortDateTime(time, locale) : '—'
  }
  const words = ({ ru, kk, en }: CampaignFormValues['prize_label']) => (
    <span className="flex flex-col">
      {[ru, kk, en].filter(Boolean).map((text, i) => (
        <span key={i}>{text}</span>
      ))}
    </span>
  )
  const initiative = options.initiatives.find(({ id }) => id === settings.initiative_id)
  const facts = [
    [t('fieldTitle'), settings.title],
    [t('fieldPrize'), words(settings.prize_label)],
    [t('fieldLocation'), words(settings.redeem_location)],
    [t('fieldRegistration'), `${moment(settings.registration_starts_at)} — ${moment(settings.registration_ends_at)}`],
    [t('fieldRedeem'), `${moment(settings.redeem_starts_at)} — ${moment(settings.redeem_ends_at)}`],
    [t('fieldStock'), settings.max_coupons ? formatNumber(Number(settings.max_coupons), locale) : '—'],
    [
      t('fieldRoles'),
      (['student', 'teacher'] as const)
        .filter((role) => settings.eligible_roles.includes(role))
        .map((role) => tCommon(`role.${role}`))
        .join(', '),
    ],
    [t('fieldInitiative'), initiative?.title ?? t('noInitiative')],
  ] as const
  return (
    <BentoCard
      span={8}
      title={t('cardSettings')}
      className="md:col-span-2 lg:row-span-2"
      data-testid="campaign-settings"
    >
      <div>
        {facts.map(([label, value]) => (
          <ListRow key={label} variant="summary" label={label} value={value} />
        ))}
        {settings.require_telegram && <ListRow label={t('fieldTelegram')} sublabel={t('telegramHint')} />}
      </div>
      <EditCampaign campaign={{ id: campaignId, settings }} options={options} />
    </BentoCard>
  )
}
