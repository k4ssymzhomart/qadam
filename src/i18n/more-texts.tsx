import { useMessages } from 'next-intl'
import type { ReactNode } from 'react'
import { JoinTexts } from './join-texts'
import { pickTexts, type Texts } from './pick-texts'

/**
 * The client components below also see these texts, whole namespaces or parts of one ('launch.scan'). Every page carries
 * the texts it gives to the browser, so a layout or a page names what its own components use and nothing else. For server
 * components only: there `useMessages` reads all the texts of the language, in the browser only those that have arrived.
 */
export function MoreTexts({ names, children }: { names: readonly string[]; children: ReactNode }) {
  return <JoinTexts more={pickTexts(useMessages() as Texts, names)}>{children}</JoinTexts>
}
