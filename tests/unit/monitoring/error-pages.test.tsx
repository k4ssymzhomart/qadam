import { StrictMode, type ReactElement } from 'react'
import { fireEvent, render, screen, type RenderResult } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { inIntl } from '../render'

// app/error.tsx and app/global-error.tsx tell about a failure once and never cause another (P7 §5.10).
const report = vi.fn<(input: unknown) => Promise<void>>()
vi.mock('@/features/analytics/actions', () => ({ reportClientError: report }))
let path: string | null = null
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), usePathname: () => path }))
vi.mock('@/app/fonts', () => ({ inter: { variable: 'font' } }))

const failure = (message = 'Аружан Сейткали', name = 'TypeError', digest?: string) =>
  Object.assign(new Error(message), { name }, digest ? { digest } : {})

beforeEach(() => {
  vi.resetModules() // a fresh visit
  report.mockReset().mockResolvedValue()
  path = '/projects/8d7e4a52'
  window.history.replaceState(null, '', '/coupon/9f2c1e7ab0?x=1')
})

/** Each call takes the page away and draws it anew, as Next does when «Повторить» fails again. */
function drawer(draw: (error: unknown, retry: () => void) => ReactElement, container?: Document) {
  let view: Pick<RenderResult, 'rerender'> | undefined
  let times = 0
  return (error: unknown, retry = () => {}) => {
    const page = <StrictMode key={++times}>{draw(error, retry)}</StrictMode>
    if (view) view.rerender(page)
    else view = container ? render(page, { container }) : render(page)
  }
}

const pages = {
  // first: React listens on the document only for its first root
  'global-error': async () => {
    const { default: Page } = await import('@/app/global-error')
    return drawer((error, retry) => <Page error={error} retry={retry} />, document)
  },
  error: async () => {
    const { default: Page } = await import('@/app/error')
    return drawer((error, retry) => inIntl(<Page error={error} retry={retry} />))
  },
}

describe.each(Object.entries(pages))('app/%s.tsx', (_, load) => {
  it('reports once, though React runs the effect twice in development and the page is drawn again', async () => {
    const show = await load()
    const error = failure('Аружан Сейткали', 'TypeError', '2467513981')
    show(error)
    show(error)
    expect(report.mock.calls).toEqual([[{ route: '/projects/[id]', name: 'TypeError', digest: '2467513981' }]])
  })

  it('stays usable when the report fails, and does not report that', async () => {
    report.mockRejectedValue(new Error('offline'))
    const rejected = vi.fn()
    process.on('unhandledRejection', rejected)
    const show = await load()
    const retry = vi.fn()
    show(failure(), retry)
    await new Promise((resolve) => setTimeout(resolve, 20))
    process.off('unhandledRejection', rejected)
    expect(rejected).not.toHaveBeenCalled()
    expect(report).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button'))
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('a page that fails again and again after «Повторить» is one failure; another failure is another', async () => {
    const show = await load()
    for (let i = 0; i < 20; i++) show(failure())
    expect(report).toHaveBeenCalledTimes(1)
    show(failure('', 'RangeError'))
    path = '/me'
    show(failure())
    expect(report.mock.calls.slice(1)).toEqual([
      [{ route: '/projects/[id]', name: 'RangeError', digest: undefined }],
      [{ route: '/me', name: 'TypeError', digest: undefined }],
    ])
  })

  it.each([['a text with a name'], [null], [undefined], [{ message: 'Аружан' }], [{ digest: 5 }]])(
    'takes what is no error (%s) without its content',
    async (thrown) => {
      const show = await load()
      show(thrown)
      expect(report.mock.calls).toEqual([[{ route: '/projects/[id]', name: typeof thrown, digest: undefined }]])
    },
  )

  it('takes the address of the browser when the router is gone, and sends its pattern only', async () => {
    path = null
    const show = await load()
    show(failure())
    expect(report.mock.calls[0]![0]).toMatchObject({ route: '/coupon/[token]' })
    expect(JSON.stringify(report.mock.calls)).not.toMatch(/9f2c|Аружан/)
  })
})
