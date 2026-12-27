import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Vitest runs without globals, so Testing Library cannot register its own cleanup.
afterEach(() => cleanup())

// jsdom gaps (P1 §9.1): matchMedia and the modal API of <dialog>.
if (typeof window !== 'undefined') {
  if (typeof window.matchMedia !== 'function') {
    window.matchMedia = (query: string): MediaQueryList =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList
  }
  // As browsers do: a dialog that closes hands the focus back to what had it before, or it is lost with that element
  const before = new WeakMap<HTMLDialogElement, Element | null>()
  const dialog = window.HTMLDialogElement?.prototype
  if (dialog && typeof dialog.showModal !== 'function') {
    dialog.showModal = function showModal(this: HTMLDialogElement) {
      before.set(this, document.activeElement)
      this.setAttribute('open', '')
    }
  }
  if (dialog && typeof dialog.close !== 'function') {
    dialog.close = function close(this: HTMLDialogElement, returnValue?: string) {
      if (returnValue !== undefined) this.returnValue = returnValue
      this.removeAttribute('open')
      const had = before.get(this)
      if (had instanceof HTMLElement && had.isConnected && had !== document.body) had.focus()
      else if (this.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
      this.dispatchEvent(new Event('close'))
    }
  }
}
