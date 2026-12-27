'use client'
import { useRouter } from 'next/navigation'
import { createContext, use, useEffect, type ReactNode } from 'react'

const Lit = createContext(false)

/** What the shell shows on «Входящие». It stays while the pages inside it change, and so does its dot. */
export const ShellDot = ({ lit, children }: { lit: boolean; children: ReactNode }) => <Lit value={lit}>{children}</Lit>

/** The inbox has just read everything: when the dot around it says otherwise, a colleague was faster, and both are read again. */
export function DotInStep({ waiting }: { waiting: boolean }) {
  const differs = use(Lit) !== waiting
  const router = useRouter()
  useEffect(() => {
    if (differs) router.refresh()
  }, [differs, router])
  return null
}
