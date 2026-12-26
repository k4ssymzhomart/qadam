'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  BUILDER_PATH,
  nextStep,
  openPlace,
  placeHash,
  readPlace,
  stepBefore,
  type BuilderPlace,
  type BuilderStep,
} from '../builder-place'
import type { DraftState } from '../draft-saver'

/** Kept in the entry itself, so it outlives a reload */
const DEPTH = 'builderDepth'
export function builderDepth(): number {
  const depth = (window.history.state as Record<string, unknown> | null)?.[DEPTH]
  return typeof depth === 'number' ? depth : 0
}

type Options = {
  start: BuilderPlace
  /** How many entries of the builder lie behind the one it starts with */
  depth: number
  id: string | null
  /** A function: the step changes in the same breath as the draft begins. */
  draft: () => Pick<DraftState, 'id' | 'values'>
  /** The browser has gone to another step */
  onMove: () => void
}

/**
 * The step on the screen. Every step has an entry of its own in the history of the browser, on one page: no request, and
 * nothing that is mounted goes. The address names the draft from its first save on.
 */
export function useBuilderSteps({ start, depth: behind, id, draft, onMove }: Options) {
  const router = useRouter()
  const [place, setPlace] = useState(() => openPlace(start, draft()))
  const depth = useRef(behind)
  /** On the way out through the entries behind this one */
  const leaving = useRef<(() => void) | null>(null)
  /** The skip link was pressed */
  const skipping = useRef(false)

  const write = (to: BuilderPlace, how: 'pushState' | 'replaceState') => {
    const { pathname, search } = window.location
    window.history[how]({ [DEPTH]: depth.current }, '', `${pathname}${search}${placeHash(to, draft().id)}`)
  }
  const replace = (to: BuilderPlace) => {
    if (window.location.hash === placeHash(to, draft().id) && builderDepth() === depth.current) return
    write(to, 'replaceState')
  }

  // At first, and as soon as there is a draft
  const name = useEffectEvent(() => replace(place))
  useEffect(() => name(), [id])

  const moved = useEffectEvent((event: PopStateEvent) => {
    if (leaving.current) return leaving.current()
    if (window.location.pathname !== BUILDER_PATH) return
    // The skip link has put itself into the address, where the draft stands: the address goes back, the focus goes on
    if (!event.state) {
      skipping.current = true
      return window.history.back()
    }
    if (skipping.current) {
      skipping.current = false
      // The browser first puts back how far the page was scrolled
      return void requestAnimationFrame(() => {
        window.scrollTo(0, 0)
        document.querySelector<HTMLElement>('#main h1')?.focus({ preventScroll: true })
      })
    }
    depth.current = builderDepth()
    const to = openPlace(readPlace(window.location.hash), draft())
    setPlace(to)
    replace(to)
    onMove()
  })
  useEffect(() => {
    const listener = (event: PopStateEvent) => moved(event)
    window.addEventListener('popstate', listener)
    return () => window.removeEventListener('popstate', listener)
  }, [])

  const go = (step: BuilderStep, from: BuilderStep | null = null) => {
    const to = { step, from }
    replace(place) // the entry that stays behind names the draft too
    depth.current += 1
    write(to, 'pushState')
    setPlace(to)
  }
  const back = () => {
    if (depth.current > 0) return window.history.back()
    const step = stepBefore(place)
    if (!step) return
    const to = { step, from: null }
    setPlace(to)
    replace(to)
  }
  /** Takes the entries of the builder out of the way, so that «Назад» on the next page does not lead into it. */
  const collapse = () =>
    new Promise<void>((resolve) => {
      if (depth.current === 0) return resolve()
      const there = () => {
        clearTimeout(patience)
        leaving.current = null
        depth.current = 0
        resolve()
      }
      const patience = setTimeout(there, 1000) // no such entry: the browser says nothing
      leaving.current = there
      window.history.go(-depth.current)
    })

  return {
    place,
    go,
    next: () => {
      const step = nextStep(place)
      if (place.from) back()
      else if (step) go(step)
    },
    back,
    collapse,
    leave: (href: string) => collapse().then(() => router.replace(href)),
  }
}
