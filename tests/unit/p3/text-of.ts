/** What a reader sees: Intl puts no-break spaces between a number and its unit. */
export const textOf = (element: Element | null | undefined) => (element?.textContent ?? '').replace(/\s+/g, ' ').trim()
