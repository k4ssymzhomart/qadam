'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  useEffect,
  useEffectEvent,
  useOptimistic,
  useState,
  useTransition,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { Art } from '@/components/ui/art'
import { ListRow } from '@/components/ui/list-row'
import { Sheet } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import type { ArtName } from '@/config/art'
import { ME_SHEETS, meSheetHref, type MeSheet } from '../me-sheets'

const ROW = {
  'committee-preview': { art: 'document', title: 'preview' },
  'profile-views': { art: 'shield', title: 'viewers' },
} as const satisfies Record<MeSheet, { art: ArtName; title: string }>

type WithNavigation = Window & {
  navigation?: { currentEntry: { index: number } | null; entries(): { url: string | null }[] }
}
/** The profile, or the settings, whose rows lead here too */
function cameFromProfile(): boolean {
  const { navigation } = window as WithNavigation
  const before = navigation?.entries()[(navigation.currentEntry?.index ?? 0) - 1]?.url
  return Boolean(before && /^\/me(\/|$)/.test(new URL(before).pathname))
}

type CommitteeRowsProps = {
  /** The one that the address names, `?sheet=` */
  sheet: MeSheet | null
  /** What stands in it; the page reads only that */
  children: ReactNode
}

/**
 * «Как меня видит комиссия» and «Кто смотрел мой профиль» (P5-S19) [ROLE4, N9], from grade 9 on. Each sheet has an address:
 * it opens under the finger, and its content comes with the page of that address.
 */
export function CommitteeRows({ sheet, children }: CommitteeRowsProps) {
  const t = useTranslations('privacy')
  const router = useRouter()
  const [, start] = useTransition()
  const [asked, ask] = useOptimistic(sheet)
  const [closing, setClosing] = useState(false)
  const open = asked !== null && !closing
  if (asked === null && closing) setClosing(false)

  // The words stay while the sheet slides away, also when the Back button closes it
  const [last, setLast] = useState({ sheet: asked, children })
  if (asked && (last.sheet !== asked || last.children !== children)) setLast({ sheet: asked, children })

  // Closed here: the address follows, also when its page comes only now
  const leave = useEffectEvent(() => {
    if (cameFromProfile()) router.back()
    else router.replace('/me', { scroll: false })
  })
  useEffect(() => {
    if (closing && sheet) leave()
  }, [closing, sheet])

  const show = (event: MouseEvent, next: MeSheet) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return // a new tab: the browser's
    event.preventDefault()
    setClosing(false)
    start(() => {
      ask(next)
      router.push(meSheetHref(next), { scroll: false })
    })
  }

  return (
    <>
      {ME_SHEETS.map((one) => (
        <ListRow
          key={one}
          leading={<Art name={ROW[one].art} size={28} />}
          label={t(ROW[one].title)}
          href={meSheetHref(one)}
          prefetch={false} // it would read all of it for a sheet that nobody may open
          onClickCapture={(event) => show(event, one)}
          data-testid={`me-row-${one}`}
        />
      ))}
      <Sheet
        open={open}
        onClose={() => setClosing(true)}
        size="tall"
        width={last.sheet === 'committee-preview' ? 640 : 480}
        reading
        title={last.sheet && t(ROW[last.sheet].title)}
        data-testid="me-sheet"
      >
        {last.sheet && (last.children || <Skeleton variant="row" count={4} />)}
      </Sheet>
    </>
  )
}
