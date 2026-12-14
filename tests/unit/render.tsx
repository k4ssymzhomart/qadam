import { render, type RenderOptions } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { ReactElement } from 'react'
import ru from '../../messages/ru.json'

/** Renders inside NextIntlClientProvider with the RU messages (P1 §9.1). */
export function renderWithIntl(ui: ReactElement, options?: RenderOptions) {
  return render(
    <NextIntlClientProvider locale="ru" messages={ru} timeZone="Asia/Almaty">
      {ui}
    </NextIntlClientProvider>,
    options,
  )
}
