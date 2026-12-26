'use client'
import { useEffect } from 'react'
import { artSrc, type ArtName } from '@/config/art'

/**
 * For the picture of a question, or of the next step, that may come when the connection is gone: they load their own only
 * when they open. This one is held until then, for Safari lets go of a `preload` within seconds, and Chrome of an image
 * nobody has.
 */
export function useHeldArt(name: ArtName): void {
  useEffect(() => {
    const picture = new Image()
    picture.src = artSrc(name)
    return () => picture.removeAttribute('src')
  }, [name])
}
