'use client'
import { useState, type ReactNode } from 'react'

type FallbackImageProps = {
  src: string
  alt: string
  className?: string
  /** What stands there when the picture does not load */
  children: ReactNode
}

/**
 * A picture from Storage. It loads late, and by then its signed link may be dead or its file gone: the children take its
 * place, not the broken-image sign of the browser.
 */
export function FallbackImage({ src, alt, className, children }: FallbackImageProps) {
  const [dead, setDead] = useState<string>()
  if (dead === src) return children
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a link from Storage: signed, or of a size not known here
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      // It may have failed before React was there to hear `onError`
      ref={(image) => {
        if (image?.complete && image.naturalWidth === 0) setDead(src)
      }}
      onError={() => setDead(src)}
      className={className}
    />
  )
}
