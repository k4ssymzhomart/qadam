'use client'

import { Dialog, type DialogProps } from './dialog'

export type SheetProps = Omit<DialogProps, 'presentation'>

/**
 * Fammy Sheet / Confirm (docs/02 §5.4.1): one native <dialog> whose classes switch at `md:`: a white bottom sheet
 * (top corners `rounded-sheet`, `shadow-sheet`, `animate-sheet-up`) below 768 px, the centred `Dialog` from 768 px.
 * Props as `Dialog`; `width` (480 | 640) applies from 768 px.
 */
export function Sheet(props: SheetProps) {
  return <Dialog {...props} presentation="sheet" />
}
