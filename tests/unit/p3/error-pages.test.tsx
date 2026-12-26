// Pages that fail (P3 §6, SPEC-4): the bars stay, and «Повторить» asks the server again.
import { existsSync, globSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ErrorPage from '@/app/error'
import GlobalError from '@/app/global-error'
import { RouteError } from '@/components/shell/route-error'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

vi.mock('@/app/fonts', () => ({ inter: { variable: 'font' } }))

describe('error pages', () => {
  it('every layout with the bars catches the errors of its own pages, or the root page would replace the bars', () => {
    const shells = globSync('src/app/**/layout.tsx').filter((file) =>
      /<(Viewer|Public)Shell/.test(readFileSync(file, 'utf8')),
    )
    expect(shells.length).toBeGreaterThan(4)
    expect(shells.map(dirname).filter((folder) => !existsSync(join(folder, 'error.tsx')))).toEqual([])
  })

  it.each([
    ['of the root layout', GlobalError], // first: React listens on the document only for its first root
    ['of the root', ErrorPage],
    ['inside a shell', RouteError],
  ])('the button of the page %s fetches again', (_, Page) => {
    const [retry, reset] = [vi.fn(), vi.fn()]
    const props = { error: new Error('x'), retry, reset }
    if (Page === GlobalError) render(<Page {...props} />, { container: document })
    else renderWithIntl(<Page {...props} />)
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${ru.common.retry}`) }))
    expect(retry).toHaveBeenCalledTimes(1)
    expect(reset).not.toHaveBeenCalled() // renders the failed answer once more
  })
})
