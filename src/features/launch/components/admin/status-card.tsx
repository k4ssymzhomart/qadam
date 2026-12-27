'use client'
import { useTranslations } from 'next-intl'
import { createPortal } from 'react-dom'
import { BentoCard } from '@/components/shell/bento-grid'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { IconButton } from '@/components/ui/icon-button'
import { TextLink } from '@/components/ui/text-link'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { ArtName } from '@/config/art'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { setCampaignSwitches } from '../../actions'
import type { CampaignAdmin } from '../../types'
import { CampaignPills, useStateWord } from './campaign-pills'
import { useLive } from './live-campaign'

type Switch = 'start' | 'pause' | 'resume' | 'stop' | 'reopen'
const SWITCH: Record<Switch, { art: ArtName; to: { status: 'live' | 'closed' } | { issuancePaused: boolean } }> = {
  start: { art: 'rocket', to: { status: 'live' } },
  pause: { art: 'hourglass', to: { issuancePaused: true } },
  resume: { art: 'rocket', to: { issuancePaused: false } },
  stop: { art: 'alarm', to: { status: 'closed' } },
  reopen: { art: 'rocket', to: { status: 'live' } },
}

/** 12rem: only text at 200 % on a phone leaves so little. The words then need all the room */
const NARROW = '@max-[12rem]:px-3'

type StatusCardProps = {
  campaign: Pick<
    CampaignAdmin,
    'id' | 'slug' | 'school' | 'status' | 'mode' | 'state' | 'issuancePaused' | 'redeemUntil' | 'goUrl'
  >
  /** Only the admin opens a stopped campaign again */
  isAdmin: boolean
}

/** «Статус» (P6-S3): where the campaign stands, its two addresses and the switches, each with its question. */
export function StatusCard({ campaign, isAdmin }: StatusCardProps) {
  const t = useTranslations('launch.admin')
  const tAll = useTranslations()
  const word = useStateWord()
  const toast = useToast()
  const { stats } = useLive()
  const { value: asked, show, close, sheet } = useSheet<Switch>()
  const [, act] = useAct()

  const { status, mode, state } = stats ?? campaign
  const until = campaign.redeemUntil
  const screen = `/admin/campaigns/${campaign.slug}/screen`
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(campaign.goUrl)
      toast.show({ message: tAll('ui.copied'), tone: 'success' })
    } catch {
      toast.show({ message: tAll('errors.generic'), tone: 'error' }) // no permission: the address stays readable
    }
  }

  const words: Record<Switch, { label: string; title: string; body: string }> = {
    start: { label: t('start'), title: t('startTitle'), body: t('startBody', { slug: campaign.slug }) },
    pause: { label: t('pause'), title: t('pauseTitle'), body: t('pauseBody', { time: until ?? '—' }) },
    resume: { label: t('resume'), title: t('resumeTitle'), body: t('resumeBody') },
    stop: { label: t('stop'), title: t('stopTitle'), body: t('stopBody') },
    reopen: { label: t('reopen'), title: t('reopenTitle'), body: t('reopenBody') },
  }
  const button = (name: Switch) => (
    <Button
      key={name}
      variant="soft"
      size="md"
      onClick={() => show(name)}
      data-testid={`campaign-switch-${name}`}
      className={NARROW}
    >
      {words[name].label}
    </Button>
  )
  const next = {
    draft: 'start',
    live: campaign.issuancePaused ? 'resume' : 'pause',
    closed: isAdmin ? 'reopen' : null,
  }[campaign.status] as Switch | null

  return (
    <BentoCard hero span={4} title={t('cardStatus')} className="@container max-md:p-6" data-testid="campaign-status">
      <div className="flex flex-col gap-2">
        <CampaignPills size="md" onViolet status={status} mode={mode} />
        {word(state) && <p className="text-title @max-[12rem]:text-heading @max-[12rem]:hyphens-auto">{word(state)}</p>}
        <p className="text-label">{campaign.school}</p>
        {until && status !== 'closed' && <p className="text-label">{tAll('launch.scan.until', { time: until })}</p>}
      </div>

      <div className="flex flex-col items-start gap-1">
        <p className="text-label">{t('goUrl')}</p>
        <div className="flex max-w-full items-center gap-1 @max-[12rem]:flex-col @max-[12rem]:items-start">
          <TextLink external tone="white" href={campaign.goUrl} className="min-w-0 wrap-anywhere">
            {campaign.goUrl.replace(/^https?:\/\//, '')}
          </TextLink>
          <IconButton glyph="copy" variant="onViolet" label={tAll('attendance.copyLink')} onClick={() => void copy()} />
        </div>
      </div>

      <div className="flex flex-col items-start gap-2">
        <Button variant="white" size="md" href={screen} target="_blank" iconRight="external" className={NARROW}>
          {t('openScreen')}
          <VisuallyHidden>{tAll('ui.newTab')}</VisuallyHidden>
        </Button>
        <p className="hidden text-small md:block">{t('screenKeys')}</p>
        <TextLink external tone="white" href={`${screen}?print=1`}>
          {t('poster')}
        </TextLink>
      </div>

      {next && <div className="pt-2">{button(next)}</div>}
      {/* Far from the pause: it also closes the scanners, and a school_admin cannot take it back */}
      {campaign.status === 'live' && <div className="mt-auto pt-10">{button('stop')}</div>}

      {asked &&
        createPortal(
          <ConfirmSheet
            {...sheet}
            guarded
            art={SWITCH[asked].art}
            title={words[asked].title}
            body={words[asked].body}
            confirmLabel={words[asked].label}
            cancelLabel={t('cancel')}
            onConfirm={() =>
              act(() => setCampaignSwitches({ campaignId: campaign.id, ...SWITCH[asked].to }), { onOk: close })
            }
            data-testid="campaign-switch-sheet"
          />,
          document.body,
        )}
    </BentoCard>
  )
}
