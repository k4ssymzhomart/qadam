'use client'
import { useLayoutEffect } from 'react'
import { claimDevice } from '../device'

/** Stands before the page, so what another person has left on this device is gone before the page reads any of it. */
export function DeviceOwner({ viewerId }: { viewerId: string }) {
  useLayoutEffect(() => claimDevice(viewerId), [viewerId])
  return null
}
