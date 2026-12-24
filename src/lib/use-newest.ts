'use client'
import { useCallback, useEffect, useRef } from 'react'

/** A getter for the newest value: for an answer that comes after the person has typed on. */
export function useNewest<T>(value: T): () => T {
  const newest = useRef(value)
  useEffect(() => {
    newest.current = value
  }, [value])
  return useCallback(() => newest.current, [])
}
