'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { BentoCard } from '@/components/shell/bento-grid'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { ListRow } from '@/components/ui/list-row'
import { SearchField } from '@/components/ui/search-field'
import { Sheet } from '@/components/ui/sheet'
import { Tag } from '@/components/ui/tag'
import { searchStudents } from '@/features/admin/actions'
import { ActionButton } from '@/features/admin/components/action-button'
import { useStudentMeta } from '@/features/admin/components/student-meta'
import type { StudentRow } from '@/features/admin/types'
import { cn } from '@/lib/cn'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { grantCampaignCoordinator, revokeCampaignCoordinator } from '../../actions'
import { COORDINATORS_WANTED } from '../../config'
import { formatClock } from '../../time'
import type { CampaignCoordinator } from '../../types'
import { useLive } from './live-campaign'
import { useSearch } from './use-search'

type CoordinatorsCardProps = { campaignId: string; schoolId: string; coordinators: CampaignCoordinator[] }

/** «Координаторы» (P6-S2): who may scan, how it goes for them, and who else could. */
export function CoordinatorsCard({ campaignId, schoolId, coordinators }: CoordinatorsCardProps) {
  const t = useTranslations('launch.admin')
  const tSchool = useTranslations('teacher.school')
  const { value, show, sheet } = useSheet<true>()
  return (
    <BentoCard
      span={8}
      title={`${t('cardCoordinators')} · ${coordinators.length}`}
      className="md:col-span-2"
      data-testid="campaign-coordinators"
    >
      {coordinators.length < COORDINATORS_WANTED && (
        <p className="text-body text-muted" data-testid="campaign-coordinators-hint">
          {t('coordHint')}
        </p>
      )}
      {coordinators.length === 0 ? (
        <EmptyState size="section" art="pegboard" title={tSchool('noGrants')} />
      ) : (
        <ul>
          {coordinators.map((coordinator) => (
            <CoordinatorRow key={coordinator.grantId} campaignId={campaignId} coordinator={coordinator} />
          ))}
        </ul>
      )}
      <Button
        variant="soft"
        size="md"
        className="self-start"
        onClick={() => show(true)}
        data-testid="campaign-add-coordinator"
      >
        {t('addCoord')}
      </Button>
      {value && (
        <AddSheet campaignId={campaignId} schoolId={schoolId} taken={coordinators.map((c) => c.userId)} sheet={sheet} />
      )}
    </BentoCard>
  )
}

type CoordinatorRowProps = { campaignId: string; coordinator: CampaignCoordinator }

function CoordinatorRow({
  campaignId,
  coordinator: { grantId, userId, name, grade, until, endsEarly },
}: CoordinatorRowProps) {
  const t = useTranslations('launch.admin')
  const tSchool = useTranslations('teacher.school')
  const tUi = useTranslations('ui')
  const tShift = useTranslations('launch.shift')
  const { stats } = useLive()
  const own = stats?.per_coordinator.find((one) => one.user_id === userId)
  const who = name ?? tSchool('notOurs')
  const facts = [
    own ? t('lastScan', { time: formatClock(own.last_scan_at) }) : tShift('recentEmpty'),
    own && t('scansCount', { n: own.redeemed }),
  ]
  return (
    <ListRow
      as="li"
      data-id={userId}
      data-testid="campaign-coordinator"
      label={[who, grade].filter(Boolean).join(' · ')}
      sublabel={
        <>
          <span className="block">{facts.filter(Boolean).join(' · ')}</span>
          {until && (
            <span className={cn('block', endsEarly && 'text-warning-ink')}>
              {endsEarly ? t('endsEarly', { time: until }) : tSchool('untilDate', { date: until })}
            </span>
          )}
        </>
      }
      trailing="button"
      trailingContent={
        <span className="flex flex-col items-end">
          {endsEarly && (
            <ActionButton
              variant="soft"
              label={t('extend')}
              action={grantCampaignCoordinator.bind(null, { campaignId, userId })}
              done={tUi('done')}
              aria-label={t('extendNamed', { name: who })}
              data-testid="campaign-extend"
            />
          )}
          <ActionButton
            label={t('revoke')}
            action={revokeCampaignCoordinator.bind(null, { grantId })}
            done={tUi('done')}
            confirm={{
              art: 'pegboard',
              title: name ? t('revokeTitle', { name }) : tSchool('revokeGrantTitle'),
              body: tSchool('revokeGrantBody'),
              guarded: true,
            }}
            aria-label={t('revokeNamed', { name: who })}
            data-testid="campaign-revoke"
          />
        </span>
      }
    />
  )
}

type AddSheetProps = { campaignId: string; schoolId: string; taken: string[]; sheet: SheetState }

/** Finds by the full name, which staff of the school see anyway: display names of one grade repeat («Айгерим К.»). */
function AddSheet({ campaignId, schoolId, taken, sheet }: AddSheetProps) {
  const t = useTranslations('launch.admin')
  const tSchool = useTranslations('teacher.school')
  const meta = useStudentMeta()
  const [query, setQuery] = useState('')
  const { found, searching, search, again } = useSearch<StudentRow>(async (next) => {
    const result = await searchStudents({ query: next, offset: 0, schoolId })
    return result.ok ? { ok: true, data: result.data.rows } : result
  })
  return (
    <Sheet
      {...sheet}
      size="tall"
      title={t('addCoord')}
      description={t('grantHint')}
      data-testid="campaign-coordinator-sheet"
    >
      <SearchField
        value={query}
        onChange={setQuery}
        onDebouncedChange={search}
        onSubmit={again}
        placeholder={t('studentSearch')}
        aria-label={t('studentSearch')}
        maxLength={80}
        resultCount={found?.rows.length}
        data-testid="campaign-student-search"
      />
      {found?.rows.length === 0 && <p className="py-3 text-label text-muted">{tSchool('nobodyFound')}</p>}
      <ul aria-busy={searching || undefined} className="mt-2">
        {found?.rows.map((student) => (
          <ListRow
            key={student.id}
            as="li"
            data-id={student.id}
            data-testid="campaign-student"
            label={student.name}
            sublabel={meta(student)}
            trailing={taken.includes(student.id) || !student.via ? 'tag' : 'button'}
            trailingContent={
              taken.includes(student.id) ? (
                <Tag tone="quiet" label={t('alreadyCoord')} />
              ) : student.via ? (
                <Grant campaignId={campaignId} student={student} />
              ) : (
                <Tag
                  tone="quiet"
                  label={student.declined ? tSchool('declinedTag', { date: student.declined }) : tSchool('waitingTag')}
                />
              )
            }
          />
        ))}
      </ul>
    </Sheet>
  )
}

/** The row turns into «Уже координатор»; the sheet stays open for the other five. */
function Grant({ campaignId, student }: { campaignId: string; student: StudentRow }) {
  const t = useTranslations('launch.admin')
  const tSchool = useTranslations('teacher.school')
  const [pending, act] = useAct()
  return (
    <Button
      variant="soft"
      size="sm"
      loading={pending}
      onClick={() =>
        void act(() => grantCampaignCoordinator({ campaignId, userId: student.id }), { done: tSchool('granted') })
      }
      aria-label={t('grantNamed', { name: student.name })}
      data-testid="campaign-grant"
    >
      {tSchool('grant')}
    </Button>
  )
}
