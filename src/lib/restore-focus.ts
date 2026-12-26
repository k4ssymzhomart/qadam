export type Pressed = { control: Element; section: Element | null; main: Element | null; path: string }

/** What was clicked last: Safari gives no focus to a button that is clicked, so the focus alone does not tell. */
let clicked: HTMLElement | null = null
if (typeof document !== 'undefined')
  document.addEventListener(
    'click',
    ({ target }) => {
      clicked = target instanceof Element ? target.closest<HTMLElement>('button, a[href], [tabindex="0"]') : null
    },
    true,
  )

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

/** What was pressed, and where the keyboard goes on once that has left the page */
export function whatWasPressed(): Pressed | null {
  const control = pressedControl()
  if (!control || control === document.body) return null
  return {
    control,
    section: control.closest('section'),
    main: document.querySelector('main'),
    path: window.location.pathname,
  }
}

/** Gives a lost focus to the heading of the section the control stood in, else to the page's. */
export function restoreFocus(pressed: Pressed | null) {
  if (!pressed || pressed.control.isConnected || document.activeElement !== document.body) return
  if (window.location.pathname !== pressed.path) return // another page has its own start
  const root = [pressed.section, pressed.main].find((el) => el?.isConnected)
  // Not the title of a closed sheet: on phones the language menu in the header comes before the h1
  const headings = [...(root?.querySelectorAll<HTMLElement>('h1, h2, h3') ?? [])]
  const heading = headings.find((h) => !h.closest('dialog:not([open])'))
  if (!heading) return
  if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1
  heading.focus({ preventScroll: true })
}
