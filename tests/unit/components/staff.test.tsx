import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DataTable } from '@/components/ui/data-table'
import { FormSheet } from '@/components/ui/form-sheet'
import { SelectField } from '@/components/ui/select-field'
import { StatTile } from '@/components/ui/stat-tile'
import { renderWithIntl } from '../render'

// P2 · the kit pieces of the staff screens (docs/02 §5.6.3, §5.7.15, §5.4.1).

describe('StatTile', () => {
  it('reads as «label: value»', () => {
    renderWithIntl(<StatTile value={121} label="Ученики" delta="+12 за неделю" />)
    expect(screen.getByRole('term').textContent).toBe('Ученики')
    expect(screen.getByRole('definition').textContent).toBe('121+12 за неделю')
  })
})

describe('DataTable', () => {
  const columns = [
    { key: 'name', header: 'Название', rowHeader: true, cell: (r: { id: string; n: number }) => r.id },
    { key: 'n', header: 'Ученики', numeric: true, cell: (r: { id: string; n: number }) => r.n },
    { key: 'actions', header: 'Действия', actions: true, cell: () => <button>Отозвать</button> },
  ]
  it('is a named table with row and column headers', () => {
    renderWithIntl(
      <DataTable
        caption="Школы"
        columns={columns}
        rows={[{ id: 'binom', n: 121 }]}
        rowKey={(r) => r.id}
        rowTestId="row"
        empty="Пусто"
      />,
    )
    expect(within(screen.getByRole('region', { name: 'Школы' })).getByRole('table', { name: 'Школы' })).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Название', 'Ученики', 'Действия'])
    expect(screen.getByRole('rowheader').textContent).toBe('binom')
    expect(screen.getByTestId('row').dataset.id).toBe('binom')
  })
  it('shows the empty state instead of an empty table', () => {
    renderWithIntl(<DataTable caption="Школы" columns={columns} rows={[]} rowKey={(r) => r.id} empty="Пусто" />)
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByText('Пусто')).toBeTruthy()
  })
})

describe('FormSheet with a SelectField', () => {
  const save = vi.fn()
  const close = vi.fn()
  beforeEach(() => vi.clearAllMocks())
  function Form({ pending = false }: { pending?: boolean }) {
    const [value, setValue] = useState<string>()
    return (
      <FormSheet open onClose={close} title="Выдать статус" submitLabel="Выдать" onSubmit={save} pending={pending}>
        <input aria-label="Заметка" />
        <SelectField
          label="Ученик"
          options={Array.from({ length: 12 }, (_, i) => ({ value: `s${i}`, label: `Ученик ${i}` }))}
          value={value}
          onChange={setValue}
          data-testid="student"
        />
      </FormSheet>
    )
  }
  const open = async () => {
    await act(async () => fireEvent.click(screen.getByTestId('student')))
    return screen.getAllByRole('dialog', { hidden: true }).at(-1)!
  }

  it('submits the form from the button outside it, and not twice', () => {
    const { unmount } = renderWithIntl(<Form />)
    fireEvent.submit(screen.getByLabelText('Заметка').closest('form')!)
    expect(save).toHaveBeenCalledOnce()
    unmount()
    renderWithIntl(<Form pending />)
    fireEvent.submit(screen.getByLabelText('Заметка').closest('form')!)
    expect(save).toHaveBeenCalledOnce()
  })
  it('keeps the list outside the form, so its search never saves it', async () => {
    renderWithIntl(<Form />)
    const list = await open()
    expect(list.closest('form')).toBeNull()
    const search = list.querySelector('form')
    if (search) fireEvent.submit(search)
    expect(save).not.toHaveBeenCalled()
  })
  it('closes only the list on Esc', async () => {
    renderWithIntl(<Form />)
    const list = await open()
    await act(async () => fireEvent(list, new Event('cancel', { cancelable: true })))
    await waitFor(() => expect(list.isConnected && (list as HTMLDialogElement).open).toBe(false))
    expect(close).not.toHaveBeenCalled()
  })
})
