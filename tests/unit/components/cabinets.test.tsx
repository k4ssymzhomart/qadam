import { fireEvent, screen, within } from '@testing-library/react'
import { useState, type ComponentProps, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FocusedPage } from '@/components/shell/focused-page'
import { Rail } from '@/components/shell/rail'
import { TabBar } from '@/components/shell/tab-bar'
import { DataTable, type DataColumn, type DataTableProps } from '@/components/ui/data-table'
import { ListRow } from '@/components/ui/list-row'
import { StatTile } from '@/components/ui/stat-tile'
import { ToastProvider } from '@/components/ui/toast'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'

// P5 · what the cabinets of the staff and the committee ask of the kit (docs/02 §5.6.3, §5.7.15, §6.2). What it could do
// before is in staff.test.tsx.
const links = vi.hoisted(() => ({ prefetch: new Map<string, unknown>() }))
vi.mock('next/link', () => ({
  default: ({ prefetch, ...props }: ComponentProps<'a'> & { prefetch?: unknown }) => {
    links.prefetch.set(props.href!, prefetch)
    return <a {...props} />
  },
}))
vi.mock('next/navigation', () => ({ usePathname: () => '/teacher', useRouter: () => ({ refresh: () => {} }) }))

const t = ru.ui

describe('StatTile', () => {
  it('leads as a whole to the screen behind the number, and its picture says nothing', () => {
    const { container } = renderWithIntl(
      <StatTile value={12} label="Акции" art="stopwatch" href="/school/reports/stats" />,
    )
    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('/school/reports/stats')
    expect(link.contains(screen.getByRole('definition'))).toBe(true)
    expect(container.querySelector('img')!.alt).toBe('')
  })

  it('keeps its arrow on the line of the last word: it stands in the room that the label brings along', () => {
    renderWithIntl(<StatTile value={8} label="Ждут проверки" href="/teacher/reviews" />)
    const [words, arrow] = screen.getByRole('term').children
    expect(words!.textContent).toBe('Ждут проверки')
    expect(words!.className).toContain('pr-4.5')
    expect(arrow!.getAttribute('class')).toContain('-ml-4')
  })

  it('without a way it is no link', () => {
    renderWithIntl(<StatTile value={0} label="На проверке" data-testid="stat-tile-pending" />)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByTestId('stat-tile-pending').textContent).toBe('На проверке0')
  })

  it('refuses a picture that nobody would see on violet at its 40 px', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const tile = (onViolet: boolean) => <StatTile value={1} label="Места" art="trophy" onViolet={onViolet} />
    expect(() => renderWithIntl(tile(true))).toThrow(/violet/)
    expect(() => renderWithIntl(tile(false))).not.toThrow()
    vi.restoreAllMocks()
  })
})

type Row = { id: string; hours: number }
const ROWS: Row[] = ['a', 'b', 'c'].map((id, i) => ({ id, hours: i }))
const columns: DataColumn<Row>[] = [
  { key: 'name', header: 'Ученик', rowHeader: true, cell: (r) => <a href={`#${r.id}`}>{`Ученик ${r.id}`}</a> },
  { key: 'hours', header: 'Часы', numeric: true, cell: (r) => r.hours },
]
const table = (props: Partial<DataTableProps<Row>> = {}) => (
  <DataTable
    caption="Ученики"
    columns={columns}
    rows={ROWS}
    rowKey={(r) => r.id}
    rowTestId="row"
    empty="Пусто"
    data-testid="students"
    {...props}
  />
)
const rows = () => screen.getAllByTestId('row')
const row = (id: string) => rows().find((one) => one.dataset.id === id)!

describe('DataTable: a row whose details stand beside it', () => {
  const chosen = vi.fn()
  function Selectable({ first = null, detail }: { first?: string | null; detail?: ReactNode }) {
    const [key, setKey] = useState(first)
    return (
      <>
        {table({
          selectedKey: key,
          onSelect: (next) => {
            chosen(next)
            setKey(next)
          },
        })}
        {detail}
      </>
    )
  }
  const tabStops = () =>
    rows()
      .filter((one) => one.tabIndex === 0)
      .map((one) => one.dataset.id)
  const selected = () =>
    rows()
      .filter((one) => one.getAttribute('aria-selected') === 'true')
      .map((one) => one.dataset.id)
  beforeEach(() => chosen.mockReset())

  it('a click chooses it; a click on a link in it does not', () => {
    renderWithIntl(<Selectable />)
    expect(selected()).toEqual([])
    fireEvent.click(within(row('b')).getByText('1'))
    expect(selected()).toEqual(['b'])
    fireEvent.click(within(row('c')).getByRole('link'))
    expect(chosen.mock.calls).toEqual([['b']])
  })

  it('the table is one stop of the Tab key, and the arrows lead from row to row', () => {
    renderWithIntl(<Selectable />)
    expect(tabStops()).toEqual(['a'])
    row('a').focus()
    fireEvent.keyDown(row('a'), { key: 'ArrowUp' })
    expect(document.activeElement).toBe(row('a'))
    fireEvent.keyDown(row('a'), { key: 'ArrowDown' })
    expect(document.activeElement).toBe(row('b'))
    fireEvent.keyDown(row('b'), { key: 'Enter' })
    expect(selected()).toEqual(['b'])
    expect(tabStops()).toEqual(['b'])
    fireEvent.keyDown(row('b'), { key: 'ArrowDown' })
    fireEvent.keyDown(row('c'), { key: ' ' })
    expect(selected()).toEqual(['c'])
  })

  it('Esc closes the details and gives the focus back to the row, but belongs to a field or a sheet first', () => {
    renderWithIntl(<Selectable first="b" detail={<input aria-label="Поиск" />} />)
    fireEvent.keyDown(screen.getByLabelText('Поиск'), { key: 'Escape' })
    expect(selected()).toEqual(['b'])
    const sheet = document.body.appendChild(document.createElement('dialog'))
    sheet.setAttribute('open', '')
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(selected()).toEqual(['b'])
    sheet.remove()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(selected()).toEqual([])
    expect(document.activeElement).toBe(row('b'))
  })

  it('without `onSelect` the row is only marked as the current one', () => {
    renderWithIntl(table({ selectedKey: 'b' }))
    expect(rows().map((one) => one.getAttribute('aria-current'))).toEqual([null, 'true', null])
    expect(rows().every((one) => !one.hasAttribute('tabindex') && !one.hasAttribute('aria-selected'))).toBe(true)
  })
})

describe('DataTable: pages, waiting, nothing', () => {
  const range = () => screen.getByTestId('page-range').textContent
  it('says which rows these are, with the total only where it is known', () => {
    const { rerender } = renderWithIntl(table({ paging: { from: 1, to: 20, prev: null, next: '?page=2' } }))
    expect(range()).toBe('1–20')
    rerender(inIntl(table({ paging: { from: 51, to: 100, total: 248, prev: '?page=1', next: '?page=3' } })))
    expect(range()).toBe('51–100 из 248')
    expect(screen.getByRole('navigation', { name: t.pages })).toBeTruthy()
  })

  it('steps are links or handlers; where there is no page the button stays, so the focus is not lost', () => {
    const back = vi.fn()
    renderWithIntl(table({ paging: { from: 21, to: 23, prev: back, next: null } }))
    fireEvent.click(screen.getByRole('button', { name: t.prevPage }))
    expect(back).toHaveBeenCalledOnce()
    const next = screen.getByRole('button', { name: t.nextPage })
    expect(next.getAttribute('aria-disabled')).toBe('true')
    expect((next as HTMLButtonElement).disabled).toBe(false)
  })

  it('a link where the page gives one', () => {
    renderWithIntl(table({ paging: { from: 1, to: 20, prev: null, next: '/committee?page=2' } }))
    expect(screen.getByRole('link', { name: t.nextPage }).getAttribute('href')).toBe('/committee?page=2')
  })

  it('while it waits the head stays, eight empty rows keep the place, and it says so', () => {
    renderWithIntl(table({ rows: [], loading: true }))
    expect(screen.getAllByRole('columnheader')).toHaveLength(2)
    expect(screen.getAllByTestId('skeleton-row')).toHaveLength(8)
    expect(screen.queryByText('Пусто')).toBeNull()
    const region = screen.getByRole('region', { name: 'Ученики' })
    expect(region.getAttribute('aria-busy')).toBe('true')
    expect(within(region).getByText(t.loading)).toBeTruthy()
  })

  it('the bar above it stays when nothing was found: the way back is there', () => {
    renderWithIntl(table({ rows: [], toolbar: <button>Сбросить</button> }))
    expect(screen.getByText('Сбросить')).toBeTruthy()
    expect(screen.getByText('Пусто')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('can be scrolled by the keyboard, and numbers stand under each other', () => {
    renderWithIntl(table())
    expect(screen.getByRole('region', { name: 'Ученики' }).tabIndex).toBe(0)
    const numbers = rows().map((one) => one.lastElementChild!.className)
    expect(numbers.every((name) => name.includes('text-right') && name.includes('tabular-nums'))).toBe(true)
    expect(screen.getAllByRole('columnheader')[1]!.className).toContain('text-right')
  })
})

describe('the dot of a place with news', () => {
  const LABEL = ru.nav.inbox
  const NAMED = t.tabNew.replace('{label}', LABEL)
  const bars = {
    TabBar: (badges?: string[]) => <TabBar role="teacher" pathname="/teacher" badges={badges} />,
    Rail: (badges?: string[]) => (
      <ToastProvider>
        <Rail role="teacher" pathname="/teacher" profile={{ name: 'Гульнара С.' }} badges={badges} />
      </ToastProvider>
    ),
  }
  it.each(Object.entries(bars))('%s: is said in the name of the link, which begins with the visible word', (_, bar) => {
    const { rerender } = renderWithIntl(bar(['inbox']))
    const link = screen.getByRole('link', { name: NAMED })
    expect(NAMED.startsWith(LABEL)).toBe(true)
    expect(link.textContent).toBe(LABEL)
    expect(screen.getAllByRole('link').filter((one) => one.getAttribute('aria-label') === NAMED)).toHaveLength(1)
    rerender(inIntl(bar()))
    expect(screen.queryByRole('link', { name: NAMED })).toBeNull()
    expect(screen.getByRole('link', { name: LABEL })).toBeTruthy()
  })
})

describe('FocusedPage', () => {
  it('tells the shell whether the navigation goes everywhere or only on a phone', () => {
    const { container, rerender } = renderWithIntl(<FocusedPage>Форма</FocusedPage>)
    const marks = () =>
      ['data-focused-page', 'data-focused-phone'].filter((name) => container.querySelector(`[${name}]`))
    expect(marks()).toEqual(['data-focused-page'])
    rerender(inIntl(<FocusedPage phoneOnly>Работа</FocusedPage>))
    expect(marks()).toEqual(['data-focused-phone'])
  })
})

describe('ListRow', () => {
  it('a person whose page writes a line into the audit log is not loaded ahead', () => {
    renderWithIntl(
      <>
        <ListRow label="Аружан С." href="/committee/students/s1" prefetch={false} />
        <ListRow label="Субботник" href="/volunteer/i1" />
      </>,
    )
    expect(links.prefetch.get('/committee/students/s1')).toBe(false)
    expect(links.prefetch.get('/volunteer/i1')).toBeUndefined() // as Next decides
  })
})
