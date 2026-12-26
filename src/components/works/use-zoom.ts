'use client'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'

export const MAX_ZOOM = 4
const TAP_ZOOM = 2.5
const TAP_MS = 350
const TAP_SLIP = 30
const SWIPE = 48

type Point = { x: number; y: number }
/** A spot of the picture (0–1 across and down) and the point of the screen where it belongs */
type Anchor = Point & { u: number; v: number }

const between = (a: Touch, b: Touch) => ({
  x: (a.clientX + b.clientX) / 2,
  y: (a.clientY + b.clientY) / 2,
  distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
})

/**
 * A picture that fits its box at zoom 1 and grows inside it: buttons, a double tap and two fingers change its size, the
 * browser scrolls it. Another `id` starts at 1 again. `onSwipe`: a finger went sideways over a picture that fits.
 */
export function useZoom(id: string, onSwipe: (by: 1 | -1) => void) {
  const box = useRef<HTMLDivElement>(null)
  const picture = useRef<HTMLImageElement>(null)
  const [state, setState] = useState({ id, zoom: 1 })
  const zoom = state.id === id ? state.zoom : 1

  const anchor = useRef<Anchor | null>(null)
  const spotUnder = ({ x, y }: Point): Anchor => {
    const { left, top, width, height } = picture.current!.getBoundingClientRect()
    return { x, y, u: (x - left) / width, v: (y - top) / height }
  }
  const scrollTo = ({ x, y, u, v }: Anchor) => {
    const rect = picture.current?.getBoundingClientRect()
    if (rect) box.current?.scrollBy(rect.left + u * rect.width - x, rect.top + v * rect.height - y)
  }
  const change = (next: number, spot: Anchor) => {
    const size = Math.min(MAX_ZOOM, Math.max(1, next))
    if (size === zoom) return scrollTo(spot)
    anchor.current = spot
    setState({ id, zoom: size })
  }
  /** What is under `point` stays there; without one, the middle of the box stays. */
  const zoomTo = (next: number, point?: Point) => {
    if (!box.current || !picture.current) return
    const { left, top, width, height } = box.current.getBoundingClientRect()
    change(next, spotUnder(point ?? { x: left + width / 2, y: top + height / 2 }))
  }
  const settle = useEffectEvent(() => {
    if (anchor.current) scrollTo(anchor.current)
    anchor.current = null
  })
  useLayoutEffect(() => settle(), [zoom])

  // Fingers. React listens passively, so these are our own listeners: two fingers must not scroll the box as well.
  const pinch = useRef<{ distance: number; zoom: number; spot: Anchor } | null>(null)
  const finger = useRef<Point | null>(null)
  const onTouchStart = useEffectEvent(({ touches: [a, b] }: TouchEvent) => {
    finger.current = a && !b ? { x: a.clientX, y: a.clientY } : null
    if (!a || !b || !picture.current) return
    const { distance, ...point } = between(a, b)
    pinch.current = { distance, zoom, spot: spotUnder(point) }
  })
  const onTouchMove = useEffectEvent((event: TouchEvent) => {
    const [a, b] = event.touches
    const from = pinch.current
    if (!from || !a || !b) return
    event.preventDefault()
    const { distance, x, y } = between(a, b)
    change((from.zoom * distance) / from.distance, { ...from.spot, x, y })
  })
  const onTouchEnd = useEffectEvent(({ type, touches, changedTouches: [end] }: TouchEvent) => {
    pinch.current = null
    const from = finger.current
    finger.current = null
    if (type !== 'touchend' || touches.length > 0 || !from || !end || zoom > 1) return
    const right = end.clientX - from.x
    if (Math.abs(right) > SWIPE && Math.abs(right) > 2 * Math.abs(end.clientY - from.y)) onSwipe(right < 0 ? 1 : -1)
  })
  useEffect(() => {
    const el = box.current
    if (!el) return
    const listening = new AbortController()
    const { signal } = listening
    el.addEventListener('touchstart', (event) => onTouchStart(event), { signal, passive: true })
    el.addEventListener('touchmove', (event) => onTouchMove(event), { signal, passive: false })
    el.addEventListener('touchend', (event) => onTouchEnd(event), { signal })
    el.addEventListener('touchcancel', (event) => onTouchEnd(event), { signal })
    return () => listening.abort()
  }, [])

  // Two clicks and not `dblclick`, which phones do not send for a double tap
  const lastTap = useRef({ at: 0, x: 0, y: 0 })
  const onClick = ({ timeStamp: at, clientX: x, clientY: y }: MouseEvent) => {
    const last = lastTap.current
    const twice = at - last.at < TAP_MS && Math.hypot(x - last.x, y - last.y) < TAP_SLIP
    lastTap.current = { at: twice ? 0 : at, x, y }
    if (twice) zoomTo(zoom > 1 ? 1 : TAP_ZOOM, { x, y })
  }

  // A mouse pulls the picture; a finger scrolls it.
  const grip = useRef<Point | null>(null)
  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || event.target !== picture.current || zoom === 1) return
    event.currentTarget.setPointerCapture(event.pointerId)
    grip.current = { x: event.clientX, y: event.clientY }
  }
  const onPointerMove = ({ clientX: x, clientY: y }: PointerEvent) => {
    if (!grip.current) return
    box.current?.scrollBy(grip.current.x - x, grip.current.y - y)
    grip.current = { x, y }
  }
  const onLostPointerCapture = () => {
    grip.current = null
  }

  return { zoom, zoomTo, box, picture, handlers: { onClick, onPointerDown, onPointerMove, onLostPointerCapture } }
}
