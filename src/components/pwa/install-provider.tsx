'use client'
import { createContext, useContext, type ReactNode } from 'react'
import './install-store'

const FocusedFlowContext = createContext(false)

/** Mounted once in the root layout so the install listener loads early (P1 §6.5). */
export function InstallProvider({ children }: { children: ReactNode }) {
  return <>{children}</>
}

/** FocusedShell marks its subtree: InstallPrompt never shows in focused flows (docs/02 §5.4.8). */
export function FocusedFlowBoundary({ children }: { children: ReactNode }) {
  return <FocusedFlowContext.Provider value>{children}</FocusedFlowContext.Provider>
}

export const useInFocusedFlow = () => useContext(FocusedFlowContext)
