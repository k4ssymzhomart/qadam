'use client'
import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { Notice } from '@/components/ui/notice'
import { SectionHeader } from '@/components/ui/section-header'
import { SelectField } from '@/components/ui/select-field'
import { useToast } from '@/components/ui/toast'
import { finishHackathon } from '@/features/hackathons/actions'
import { useNextFocus } from '@/features/hackathons/components/use-next-focus'
import { PLACES, type Place, type Places } from '@/features/hackathons/places'
import type { HackathonPage } from '@/features/hackathons/types'
import { useAct } from '@/lib/use-act'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import { useSheet } from '@/lib/use-sheet'
import { PlaceRow } from './place-row'

type ResultsPanelProps = {
  hackathonId: string
  /** false: the jury decides, places are given here. true: they are published and only read. */
  finished: boolean
  /** Every registered team; `submitted`: with final materials, so it can have a place */
  teams: { id: string; name: string; submitted: boolean }[]
  /** Members of teams with final materials who will get no certificate (`leftOutOf`) */
  leftOut: number
  results: HackathonPage['results']
}

/**
 * «Итоги» for the organisers (P7-S4): places 1–3, each may stay empty, then «Завершить и выдать грамоты». It says before what
 * will happen, because nothing of it can be taken back.
 */
export function ResultsPanel({ hackathonId, finished, teams, leftOut, results }: ResultsPanelProps) {
  const t = useTranslations('hackathons')
  const tResults = useTranslations('hackathons.results')
  const toast = useToast()
  const root = useRef<HTMLElement>(null)
  const [places, setPlaces] = useState<Places>({})
  /** Known only from the answer: who has got none after all */
  const [without, setWithout] = useState(0)
  const [, act] = useAct()
  const question = useSheet<true>()
  const acted = useNextFocus(root, finished, question.value !== null)
  const { arm, disarm } = useFocusInvalid(root)

  const ready = teams.filter(({ submitted }) => submitted)
  /** A team that has lost its materials meanwhile has lost its place here, too */
  const at = (place: Place) => ready.find(({ id }) => id === places[place])
  const isTwice = (place: Place) =>
    PLACES.slice(0, PLACES.indexOf(place)).some((before) => at(before) !== undefined && at(before) === at(place))

  const ask = () => {
    arm()
    if (PLACES.some(isTwice)) return
    acted()
    question.show(true)
  }
  const finish = () => {
    const chosen: Places = Object.fromEntries(PLACES.flatMap((place) => (at(place) ? [[place, at(place)!.id]] : [])))
    return act(() => finishHackathon({ hackathonId, places: chosen }), {
      onOk: ({ issued, total, leftOut: now }) => {
        setWithout(now)
        question.close()
        toast.show({
          // A second press issues nothing new: then all of them count
          message: total > 0 ? tResults('done', { n: issued || total }) : t('organiser.statusChanged'),
          tone: 'success',
        })
      },
      onError: ({ key }, text) => {
        if (key !== 'hackathons.results.final') return false
        // A colleague was faster: the page shows their places, there is nothing left to ask
        question.close()
        toast.show({ message: text, tone: 'error' })
        return true
      },
    })
  }

  const byPlace = PLACES.map((place) => ({ place, name: at(place)?.name }))
  return (
    <section ref={root} tabIndex={-1} className="mb-10 outline-none" data-testid="organiser-places">
      <SectionHeader
        className="mt-0"
        overline={t('organiser.title')}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <Art name="target" size={28} />
            <span className="min-w-0 wrap-break-word">{t('stage.results')}</span>
          </span>
        }
      />
      {finished ? (
        <div className="flex flex-col gap-4">
          {results.length > 0 ? (
            <ol className="flex flex-col gap-3" data-testid="organiser-results">
              {results.map(({ rank, team }, i) => (
                <PlaceRow key={i} place={rank} team={team} />
              ))}
            </ol>
          ) : (
            <p className="text-body text-muted" data-testid="organiser-results">
              {tResults('noPlaces')}
            </p>
          )}
          {without > 0 && <Notice data-testid="organiser-left-out">{tResults('leftOut', { n: without })}</Notice>}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {ready.length === 0 ? (
            <Notice data-testid="organiser-no-materials">{tResults('empty')}</Notice>
          ) : (
            <>
              <p className="text-label text-muted">{tResults('hint')}</p>
              {PLACES.map((place) => (
                <SelectField
                  key={place}
                  label={t('place', { n: place })}
                  options={[
                    { value: '', label: tResults('noTeam') },
                    ...ready.map(({ id, name }) => ({ value: id, label: name })),
                    ...teams
                      .filter(({ submitted }) => !submitted)
                      .map(({ id, name }) => ({
                        value: id,
                        label: name,
                        description: tResults('noSubmission'),
                        disabled: true,
                      })),
                  ]}
                  value={at(place)?.id ?? ''}
                  onChange={(id) => {
                    disarm()
                    setPlaces((now) => ({ ...now, [place]: id || undefined }))
                  }}
                  error={isTwice(place) ? tResults('duplicate') : undefined}
                  data-testid={`organiser-place-${place}`}
                />
              ))}
            </>
          )}
          <Button block onClick={ask} data-testid="organiser-finish">
            {ready.length === 0 ? tResults('finishEmpty') : t('finish')}
          </Button>
        </div>
      )}
      {question.value && (
        <ConfirmSheet
          {...question.sheet}
          art="trophy"
          title={tResults('confirmTitle')}
          body={
            ready.length === 0 ? (
              tResults('confirmBodyEmpty')
            ) : (
              <>
                {tResults('confirmBody')}
                <span className="mt-3.5 flex flex-col gap-1.5 text-ink" data-testid="organiser-question-places">
                  {byPlace.some(({ name }) => name !== undefined)
                    ? byPlace.map(({ place, name }) => (
                        <PlaceRow key={place} as="span" place={place} team={name ?? tResults('noTeam')} />
                      ))
                    : tResults('noPlaces')}
                </span>
                {leftOut > 0 && <span className="mt-3.5 block text-ink">{tResults('leftOut', { n: leftOut })}</span>}
              </>
            )
          }
          confirmLabel={ready.length === 0 ? tResults('finishEmpty') : t('finish')}
          confirmTestId="organiser-finish-confirm"
          onConfirm={finish}
          data-testid="organiser-finish-sheet"
        />
      )}
    </section>
  )
}
