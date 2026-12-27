/** `around`: what the control stands in, from the inside out */
export type Pressed = { control: Element; around: (Element | null)[]; path: string }

/** What was clicked last: Safari gives no focus to a button that is clicked, so the focus alone does not tell. */
let clicked: HTMLElement | null = null
/** A finger or a mouse was used last and not a key; `null` as long as nobody has done anything on this page. */
let tapped: boolean | null = null
if (typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    ({ target }) => {
      clicked = target instanceof Element ? target.closest<HTMLElement>('button, a[href], [tabindex="0"]') : null
    },
    true,
  )
  document.addEventListener('pointerdown', () => (tapped = true), true)
  document.addEventListener('keydown', () => (tapped = false), true)
}

function pressedControl(): Element | null {
  const focused = document.activeElement
  // Safari leaves the focus on the page, or on the part of it around the button that can hold it
  return clicked?.isConnected && focused?.contains(clicked) ? clicked : focused
}

/** Before a dialog opens: what was pressed takes the focus, so that the browser can hand it back when the dialog closes. */
export function focusPressed() {
  const control = pressedControl()
  if (control instanceof HTMLElement && control !== document.activeElement) control.focus({ preventScroll: true })
}

/** Where somebody types, the ring says so to everybody. */
const TYPED = 'textarea, select, [contenteditable], input:not([type="checkbox"], [type="radio"])'

/**
 * Opens or closes a dialog, and gives the focus. Safari draws the ring of the keyboard around whatever a dialog focuses
 * and hands the focus back to, also for somebody who has tapped: then the same control gets the focus without it.
 */
export function withoutRing(openOrClose: () => void) {
  openOrClose()
  const at = document.activeElement
  if (!(tapped ?? window.matchMedia?.('(pointer: coarse)').matches)) return
  if (!(at instanceof HTMLElement) || at.matches(TYPED) || !at.matches(':focus-visible')) return
  at.blur() // `focusVisible` does nothing for a control that has the focus already
  at.focus({ preventScroll: true, focusVisible: false } as FocusOptions)
}

/** What was pressed, and where the keyboard goes on once that has left the page */
export function whatWasPressed(): Pressed | null {
  const control = pressedControl()
  if (!control || control === document.body) return null
  return {
    control,
    around: [control.closest('dialog'), control.closest('section'), document.querySelector('main')],
    path: window.location.pathname,
  }
}

/** Also when the browser has not noticed yet that the button it names went out of sight with a closed dialog */
const focusIsLost = () =>
  document.activeElement === document.body || document.activeElement?.closest('dialog:not([open])') != null

/** Gives a lost focus to the heading of the sheet or the section the control stood in, else to the page's. */
export function restoreFocus(pressed: Pressed | null) {
  if (!pressed || pressed.control.isConnected || !focusIsLost()) return
  if (window.location.pathname !== pressed.path) return // another page has its own start
  // Not the title of a closed sheet: on phones the language menu in the header comes before the h1
  const heading = pressed.around
    .filter((el) => el?.isConnected)
    .flatMap((el) => [...el!.querySelectorAll<HTMLElement>('h1, h2, h3')])
    .find((h) => !h.closest('dialog:not([open])'))
  if (!heading) return
  if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1
  heading.focus({ preventScroll: true })
}
