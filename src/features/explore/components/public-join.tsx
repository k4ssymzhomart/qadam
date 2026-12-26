import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import type { Viewer } from '@/lib/auth/viewer'
import type { PublicInitiative } from '../types'

type PublicJoinProps = {
  initiative: Pick<PublicInitiative, 'id' | 'state' | 'over' | 'format' | 'hoursLabel'>
  visitor: Pick<Viewer, 'role'> | null
}

/**
 * What a visitor can do with a public action (P4-S18). One ink action at most, and only a way to its page in the app:
 * that one knows the grades, the waitlist and the student.
 */
export function PublicJoin({ initiative, visitor }: PublicJoinProps) {
  const t = useTranslations('explore')
  const tVolunteer = useTranslations('volunteer')
  const { id, state, over, format, hoursLabel } = initiative
  const next = `/volunteer/${id}`
  // `src`: P2 counts the sign-up as one from the showcase (G3)
  const signup = `/signup?${new URLSearchParams({ role: 'student', src: 'showcase', next })}`
  const login = `/login?${new URLSearchParams({ next })}`
  const student = visitor?.role === 'student'
  const forStudents = <p className="text-small text-muted">{t('joinNote')}</p>
  return (
    <div className="flex flex-col gap-4" data-testid="public-join" data-state={state}>
      <div className="flex flex-wrap items-center gap-2">
        {over && <StatusPill kind="initiative_status" status="completed" size="md" label={tVolunteer('past')} />}
        <Tag tone="quiet" label={tVolunteer(`format.${format}`)} />
        {hoursLabel !== null && <Tag label={tVolunteer('hours', { n: hoursLabel })} />}
        {state === 'full' && <span className="text-small text-muted">{tVolunteer('full')}</span>}
        {state === 'closed' && <span className="text-small text-muted">{tVolunteer('closed')}</span>}
      </div>
      {visitor === null && (state === 'open' || state === 'full') && (
        <div className="flex flex-col gap-2">
          {state === 'open' && (
            <>
              <Button block href={signup} data-testid="public-initiative-join">
                {tVolunteer('join')}
              </Button>
              {forStudents}
            </>
          )}
          {/* Also when it is full: whether it has a waitlist is known there */}
          <Button variant="ghost" block href={login} data-testid="public-initiative-login">
            {t('haveAccount')}
          </Button>
        </div>
      )}
      {visitor !== null && !student && state === 'open' && forStudents}
      {student && (
        <Button
          variant={state === 'open' ? 'ink' : 'soft'}
          block
          href={next}
          data-testid={state === 'open' ? 'public-initiative-join' : 'public-initiative-open'}
        >
          {state === 'open' ? tVolunteer('join') : t('openAction')}
        </Button>
      )}
    </div>
  )
}
