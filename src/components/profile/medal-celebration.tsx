'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useEffectEvent, useState } from 'react'
import { CelebrationScreen } from '@/components/ui/celebration-screen'
import { onViolet, type ArtName } from '@/config/art'
import type { MedalKey } from '@/features/profile/medals'
import { useSheet } from '@/lib/use-sheet'
import type { ShareCardWords } from './draw-share-card'
import { ShareCardSheet } from './share-card'

/** The medals this device has celebrated, as a list of keys. Signing out clears it like everything under `qadam:`. */
export const MEDALS_SEEN = 'qadam:medals:seen'
// Storage can be blocked or full: «once» then holds until the page is loaded again. Only then: otherwise the next person
// on this device would miss what the one before has seen.
let inMemory: string[] = []

function readSeen(): string[] {
  let kept: unknown
  try {
    kept = JSON.parse(window.localStorage.getItem(MEDALS_SEEN) ?? 'null')
  } catch {
    /* blocked, or nothing of ours */
  }
  return [...(Array.isArray(kept) ? kept : []), ...inMemory]
}
function markSeen(keys: string[]) {
  try {
    window.localStorage.setItem(MEDALS_SEEN, JSON.stringify(keys))
  } catch {
    inMemory = keys
  }
}

export type EarnedMedal = { key: MedalKey; art: ArtName; name: string }

/** One moment for everything that is new on this device, however much that is (P7-S13). The card is offered here, once. */
export function MedalCelebration({ earned, words }: { earned: EarnedMedal[]; words: ShareCardWords }) {
  const t = useTranslations('home')
  const [fresh, setFresh] = useState<EarnedMedal[]>([])
  const { value: sharing, show: share, sheet } = useSheet<true>()
  const celebrate = useEffectEvent(() => {
    const seen = readSeen()
    const news = earned.filter(({ key }) => !seen.includes(key))
    // Somebody who came for a sheet (`/me?sheet=…`) reads that first; the medals wait for the next visit
    if (news.length === 0 || document.querySelector('dialog[open]')) return
    markSeen([...seen, ...news.map(({ key }) => key)])
    setFresh(news)
  })
  const keys = earned.map(({ key }) => key).join()
  // Only the device knows what it has seen, so not before the page is alive
  useEffect(() => {
    const frame = requestAnimationFrame(() => celebrate())
    return () => cancelAnimationFrame(frame)
  }, [keys])

  // The last one that may stand on violet: a crown and a puzzle would drown there (docs/02 §4.3)
  const art = fresh.filter((medal) => onViolet(medal.art) !== 'unsafe').pop()?.art ?? 'medal-star'
  return (
    <>
      {fresh.length > 0 && (
        <CelebrationScreen
          art={art}
          title={t('medalNew', { n: fresh.length })}
          body={fresh.map(({ name }) => name).join(', ')}
          primary={{ children: t('shareCard'), onClick: () => share(true) }}
          secondary={{ children: t('finishAction') }}
          onClose={() => setFresh([])}
          data-testid="medal-celebration"
        />
      )}
      {sharing && <ShareCardSheet words={words} sheet={sheet} />}
    </>
  )
}
