import { useTranslations } from 'next-intl'
import { DataTable, type DataColumn } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { ListRow } from '@/components/ui/list-row'
import { TextLink } from '@/components/ui/text-link'
import type { CampaignListItem } from '../../types'
import { CampaignPills, useStateWord } from './campaign-pills'

const href = ({ slug }: CampaignListItem) => `/admin/campaigns/${slug}`
/** What stands in the link of the students */
const address = ({ slug }: CampaignListItem) => `/go/${slug}`

type CampaignListProps = {
  campaigns: CampaignListItem[]
  /** Under «Кампаний пока нет.»: who can make one */
  hint?: string
}

/** Rows up to 1200 px, a table from there, both on the white ground of the caller (P6-S1). */
export function CampaignList({ campaigns, hint }: CampaignListProps) {
  const t = useTranslations('launch.admin')
  const tShift = useTranslations('launch.shift')
  const tProfile = useTranslations('launch.profile')
  const word = useStateWord()
  if (campaigns.length === 0)
    return <EmptyState size="section" art="megaphone" title={t('empty')} body={hint} data-testid="campaigns-empty" />

  const issued = ({ issued: n, max }: CampaignListItem) => (max === null ? n : `${n}\u00a0/\u00a0${max}`)
  const columns: DataColumn<CampaignListItem>[] = [
    {
      key: 'title',
      header: t('fieldTitle'),
      rowHeader: true,
      className: 'min-w-60',
      cell: (campaign) => (
        <TextLink href={href(campaign)} className="wrap-anywhere">
          {campaign.title}
        </TextLink>
      ),
    },
    { key: 'address', header: t('goUrl'), cell: address },
    { key: 'school', header: tProfile('school'), cell: ({ school }) => school },
    {
      key: 'status',
      header: t('cardStatus'),
      className: 'min-w-52',
      cell: ({ status, mode, state }) => (
        <span className="flex flex-col gap-1">
          <CampaignPills status={status} mode={mode} />
          {word(state)}
        </span>
      ),
    },
    { key: 'issued', header: tShift('issued'), numeric: true, cell: issued },
  ]
  return (
    <>
      <ul className="lg:hidden">
        {campaigns.map((campaign) => (
          <ListRow
            key={campaign.id}
            as="li"
            href={href(campaign)}
            label={<span className="text-body-strong">{campaign.title}</span>}
            sublabel={
              <>
                <span className="block">{`${address(campaign)} · ${campaign.school}`}</span>
                <span className="block">
                  {[word(campaign.state), `${tShift('issued')}: ${issued(campaign)}`].filter(Boolean).join(' · ')}
                </span>
              </>
            }
            trailing="tag"
            trailingContent={
              // On a phone below the words in every row, not only where the two pills happen to be long
              <span className="w-64 md:w-auto">
                <CampaignPills status={campaign.status} mode={campaign.mode} />
              </span>
            }
            data-id={campaign.id}
            data-testid="campaign-row"
          />
        ))}
      </ul>
      <DataTable
        flush
        caption={t('listTitle')}
        columns={columns}
        rows={campaigns}
        rowKey={({ id }) => id}
        rowTestId="campaign-row"
        empty={null}
        className="hidden lg:block"
        data-testid="campaigns-table"
      />
    </>
  )
}
