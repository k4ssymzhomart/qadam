import { render, type RenderOptions } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { Component, type ReactElement, type ReactNode } from 'react'
import ru from '../../messages/ru.json'

export const inIntl = (ui: ReactElement) => (
  <NextIntlClientProvider locale="ru" messages={ru} timeZone="Asia/Almaty">
    {ui}
  </NextIntlClientProvider>
)

/** Renders inside NextIntlClientProvider with the RU messages (P1 §9.1). */
export function renderWithIntl(ui: ReactElement, options?: RenderOptions) {
  return render(inIntl(ui), options)
}

/** Next follows the redirect of an action with a boundary of its own; React reports to `console.error` what it has caught. */
export class Navigates extends Component<{ children: ReactNode }, { gone: boolean }> {
  override state = { gone: false }
  static getDerivedStateFromError = () => ({ gone: true })
  override render = () => (this.state.gone ? <p data-testid="next-page" /> : this.props.children)
}
