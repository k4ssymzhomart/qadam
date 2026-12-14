'use client'
import { useEffect } from 'react'

/** Marks <html data-hydrated> once React has hydrated (e2e specs wait for it before interacting). */
export function HydrationMark() {
  useEffect(() => {
    document.documentElement.dataset.hydrated = ''
  }, [])
  return null
}
