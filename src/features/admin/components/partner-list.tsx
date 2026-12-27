import { useTranslations } from 'next-intl'
import { DataTable, type DataColumn } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { ListRow } from '@/components/ui/list-row'
import type { PartnersPage } from '../partners'
import type { PartnerRow } from '../partner-rules'
import { EditPartner } from './partner-form'
import { PartnerPicture } from './partner-picture'
import { PartnerSwitch } from './partner-switch'

type PartnerListProps = Pick<PartnersPage, 'partners' | 'schools'>

/** The partners in the order of their seals: cards up to 1200 px, a table from there (P7-S3) [F4.2]. */
export function PartnerList({ partners, schools }: PartnerListProps) {
  const t = useTranslations('admin.partners')
  if (partners.length === 0)
    return (
      <div className="w-full rounded-card bg-white p-6">
        <EmptyState size="section" art="card" title={t('empty')} data-testid="partners-empty" />
      </div>
    )
  return (
    <>
      <ul className="grid w-full grid-cols-[repeat(auto-fill,minmax(min(22rem,100%),1fr))] gap-4 lg:hidden">
        {partners.map((partner) => (
          <PartnerCard key={partner.id} partner={partner} schools={schools} />
        ))}
      </ul>
      <PartnerTable partners={partners} schools={schools} />
      <p className="text-small text-muted">{t('snapshotNote')}</p>
    </>
  )
}

function Seal({ partner }: { partner: PartnerRow }) {
  const t = useTranslations('admin.partners')
  const tUi = useTranslations('ui')
  return <PartnerPicture src={partner.sealUrl} alt={tUi('partnerSeal', { name: partner.name })} none={t('noSeal')} />
}

function PartnerCard({ partner, schools }: { partner: PartnerRow; schools: PartnerListProps['schools'] }) {
  const t = useTranslations('admin.partners')
  return (
    <li className="@container rounded-card bg-white" data-testid="partner-row" data-id={partner.id}>
      <div className="px-5 py-3 @max-[16rem]:px-3">
        <EditPartner
          partner={partner}
          row={{
            leading: <Seal partner={partner} />,
            sublabel: `${t(`kind.${partner.kind}`)} · ${t('order')}: ${partner.order}`,
          }}
        />
        <ListRow
          label={t('active')}
          trailing="toggle"
          trailingContent={<PartnerSwitch partnerId={partner.id} on={partner.isActive} />}
        />
        {schools.map((school) => (
          <ListRow
            key={school.id}
            label={t('onCertificates', { school: school.name })}
            trailing="toggle"
            trailingContent={
              <PartnerSwitch
                partnerId={partner.id}
                schoolId={school.id}
                on={partner.onCertificatesOf.includes(school.id)}
                disabled={!partner.isActive} // certificates leave it out until it is active again
              />
            }
          />
        ))}
      </div>
    </li>
  )
}

function PartnerTable({ partners, schools }: PartnerListProps) {
  const t = useTranslations('admin.partners')
  const tAdmin = useTranslations('admin')
  const columns: DataColumn<PartnerRow>[] = [
    {
      key: 'name',
      header: tAdmin('schools.name'),
      rowHeader: true,
      className: 'min-w-60',
      cell: (partner) => (
        <span className="flex items-center gap-4">
          <Seal partner={partner} />
          <span className="min-w-0 wrap-break-word">{partner.name}</span>
        </span>
      ),
    },
    { key: 'kind', header: t('kindLabel'), cell: ({ kind }) => t(`kind.${kind}`) },
    { key: 'order', header: t('order'), numeric: true, cell: ({ order }) => order },
    {
      key: 'active',
      header: t('active'),
      cell: ({ id, name, isActive }) => (
        <PartnerSwitch partnerId={id} on={isActive} label={`${t('active')}, ${name}`} />
      ),
    },
    ...schools.map((school) => ({
      key: school.id,
      header: t('onCertificates', { school: school.name }),
      cell: ({ id, name, isActive, onCertificatesOf }: PartnerRow) => (
        <PartnerSwitch
          partnerId={id}
          schoolId={school.id}
          on={onCertificatesOf.includes(school.id)}
          disabled={!isActive}
          label={`${t('onCertificates', { school: school.name })}, ${name}`}
        />
      ),
    })),
    {
      key: 'actions',
      header: tAdmin('actions'),
      actions: true,
      className: 'text-right',
      cell: (partner) => <EditPartner partner={partner} />,
    },
  ]
  return (
    <DataTable
      caption={t('title')}
      columns={columns}
      rows={partners}
      rowKey={({ id }) => id}
      rowTestId="partner-row"
      empty={null}
      className="hidden w-full lg:block"
      data-testid="partners-table"
    />
  )
}
