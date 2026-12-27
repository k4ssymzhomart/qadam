import { act, fireEvent, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { FormError } from '@/features/admin/types'
import { EditCampaign, NewCampaign } from '@/features/launch/components/admin/campaign-form'
import type { CampaignFormOptions, CampaignFormValues } from '@/features/launch/types'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'
import { CAMPAIGN, SCHOOL, settings } from './admin-samples'

// «Новая кампания» and «Изменить» (P6-S1). The rules themselves are in schemas.test.ts, the actions in actions.test.ts: here
// is where a refusal shows up, what is sent, and that nothing typed is lost.
type Answer = ActionResult | { ok: false; error: FormError }
const actions = vi.hoisted(() => ({ createCampaign: vi.fn(), updateCampaign: vi.fn() }))
vi.mock('@/features/launch/actions', () => actions)
const readAgain = vi.hoisted(() => vi.fn())
vi.mock('@/features/launch/components/admin/live-campaign', () => ({ useReadAgain: () => readAgain }))

const t = ru.launch.admin
const OTHER = '00000000-0000-4000-a000-000000000002'
const FAIR = '70000000-0000-4000-a000-000000000001'
const CLEANING = '70000000-0000-4000-a000-000000000002'
const options = (schools: CampaignFormOptions['schools'] = [{ id: SCHOOL, name: 'BINOM' }]): CampaignFormOptions => ({
  schools,
  initiatives: [
    { id: FAIR, title: 'Ярмарка', schoolId: SCHOOL },
    { id: CLEANING, title: 'Уборка', schoolId: OTHER },
  ],
})
const both = [
  { id: SCHOOL, name: 'BINOM' },
  { id: OTHER, name: 'НИШ' },
]
const page = (ui: ReactElement) => (
  <ToastProvider>
    {ui}
    <Toaster />
  </ToastProvider>
)
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const press = async (testId: string) => {
  fireEvent.click(screen.getByTestId(testId))
  await pass(0)
}
const field = (name: string) => screen.getByTestId(`campaign-field-${name}`) as HTMLInputElement
/** The day and the time of one moment */
const halves = (name: string) =>
  [`campaign-field-${name}`, `campaign-field-${name}-time`].map((id) => document.getElementById(id) as HTMLInputElement)
const type = (input: HTMLInputElement, value: string) => fireEvent.change(input, { target: { value } })
const typeMoment = (name: string, at: string) => at.split('T').forEach((half, i) => type(halves(name)[i]!, half))
const save = () => press('campaign-save')
const isOpen = (testId: string) => (screen.queryByTestId(testId) as HTMLDialogElement | null)?.open === true
const wrong = () =>
  within(screen.getByTestId('error-summary'))
    .getAllByRole('link')
    .map((link) => link.getAttribute('href')!.replace('#campaign-field-', ''))
/** The words under a field */
const under = (input: Element) =>
  (input.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent)
    .join(' ')
const choose = async (name: string, label: string) => {
  await press(`campaign-field-${name}`)
  fireEvent.click(screen.getByRole('radio', { name: new RegExp(label) }))
  await pass(1_000)
}
const sent = (form: FormData) =>
  Object.fromEntries([...new Set(form.keys())].map((name) => [name, form.getAll(name).join('|')]))

async function fill() {
  type(field('slug'), 'fair-2026')
  type(field('title'), 'Ярмарка')
  type(field('prize_label.ru'), 'Сок')
  type(field('redeem_location.ru'), 'Буфет')
  typeMoment('registration_starts_at', '2026-12-28T08:00')
  typeMoment('registration_ends_at', '2026-12-28T15:00')
  typeMoment('redeem_starts_at', '2026-12-28T09:00')
  typeMoment('redeem_ends_at', '2026-12-28T15:30')
  type(field('max_coupons'), '300')
  await pass(0)
}
const openNew = async (schools?: CampaignFormOptions['schools']) => {
  renderWithIntl(page(<NewCampaign options={options(schools)} />))
  await press('campaign-new')
}
const edit = (values: CampaignFormValues) =>
  page(<EditCampaign campaign={{ id: CAMPAIGN, settings: values }} options={options()} />)

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  for (const action of Object.values(actions)) action.mockResolvedValue({ ok: true, data: undefined } as Answer)
})
afterEach(() => vi.useRealTimers())

describe('«Новая кампания»', () => {
  it('sends the names of the columns, a moment as one value, and the only school without asking for it', async () => {
    await openNew()
    await fill()
    await save()
    expect(actions.createCampaign).toHaveBeenCalledTimes(1)
    expect(sent(actions.createCampaign.mock.calls[0]![0] as FormData)).toEqual({
      slug: 'fair-2026',
      school_id: SCHOOL,
      title: 'Ярмарка',
      'prize_label.ru': 'Сок',
      'prize_label.kk': '',
      'prize_label.en': '',
      'redeem_location.ru': 'Буфет',
      'redeem_location.kk': '',
      'redeem_location.en': '',
      registration_starts_at: '2026-12-28T08:00',
      registration_ends_at: '2026-12-28T15:00',
      redeem_starts_at: '2026-12-28T09:00',
      redeem_ends_at: '2026-12-28T15:30',
      max_coupons: '300',
      eligible_roles: 'student',
      initiative_id: '',
    })
  })

  it('an empty form: everything that is missing, each at its field, top to bottom, and nothing is sent', async () => {
    await openNew(both)
    await save()
    expect(actions.createCampaign).not.toHaveBeenCalled()
    expect(wrong()).toEqual([
      'slug',
      'school_id',
      'title',
      'prize_label.ru',
      'redeem_location.ru',
      'registration_starts_at',
      'registration_ends_at',
      'redeem_starts_at',
      'redeem_ends_at',
      'max_coupons',
    ])
    for (const name of wrong()) expect(document.getElementById(`campaign-field-${name}`), name).toBeTruthy()
    expect(under(field('slug'))).toContain(ru.admin.schools.slugHint)
    expect(under(field('max_coupons'))).toContain(t.errStock)
    expect(under(field('prize_label.ru'))).toContain(t.errRussian)
  })

  it('an end before its start: said at the end, and the text leaves with the first correction', async () => {
    await openNew()
    await fill()
    typeMoment('redeem_ends_at', '2026-12-28T08:59')
    await save()
    expect(wrong()).toEqual(['redeem_ends_at'])
    expect(under(halves('redeem_ends_at')[0]!)).toContain(t.errWindow)
    typeMoment('redeem_ends_at', '2026-12-28T15:59')
    expect(under(halves('redeem_ends_at')[0]!)).not.toContain(t.errWindow)
    await save()
    expect(screen.queryByTestId('error-summary')).toBeNull()
    expect(actions.createCampaign).toHaveBeenCalledTimes(1)
  })

  it('a day without its time: the message stands at the time, and the list leads there', async () => {
    await openNew()
    await fill()
    type(halves('registration_starts_at')[1]!, '')
    await save()
    expect(wrong()).toEqual(['registration_starts_at-time'])
    const [day, time] = halves('registration_starts_at')
    expect(day!.value).toBe('2026-12-28')
    expect(day!.getAttribute('aria-invalid')).not.toBe('true')
    expect(time!.getAttribute('aria-invalid')).toBe('true')
  })

  it('a taken address comes back from the server to its field; what was typed stays', async () => {
    actions.createCampaign.mockResolvedValue({ ok: false, error: { key: 'launch.admin.errSlugTaken', field: 'slug' } })
    await openNew()
    await fill()
    await save()
    expect(wrong()).toEqual(['slug'])
    expect(under(field('slug'))).toContain(t.errSlugTaken)
    expect(field('title').value).toBe('Ярмарка')
    expect(isOpen('campaign-form')).toBe(true)
  })

  it('offers the actions of the chosen school, and forgets one of another school', async () => {
    await openNew(both)
    await choose('school_id', 'BINOM')
    await choose('initiative_id', 'Ярмарка')
    expect(field('initiative_id').textContent).toContain('Ярмарка')
    await choose('school_id', 'НИШ')
    expect(field('initiative_id').textContent).toContain(t.noInitiative)
    await press('campaign-field-initiative_id')
    expect(screen.queryByRole('radio', { name: /Ярмарка/ })).toBeNull()
    expect(screen.getByRole('radio', { name: /Уборка/ })).toBeTruthy()
  })

  it('somebody has to get the coupons: the last role cannot be taken off', async () => {
    await openNew()
    const [student, teacher] = [field('eligible_roles-student'), field('eligible_roles-teacher')]
    expect([student.checked, student.disabled, teacher.checked]).toEqual([true, true, false])
    fireEvent.click(teacher)
    expect(student.disabled).toBe(false)
    fireEvent.click(student)
    expect([student.checked, teacher.checked, teacher.disabled]).toEqual([false, true, true])
  })

  it('closing it asks only when something was typed', async () => {
    await openNew()
    const close = () =>
      fireEvent.click(within(screen.getByTestId('campaign-form')).getByRole('button', { name: ru.ui.close }))
    type(field('title'), 'Ярмарка')
    close()
    await pass(0)
    expect(isOpen('campaign-discard')).toBe(true)
    fireEvent.click(within(screen.getByTestId('campaign-discard')).getByTestId('confirm-sheet-cancel'))
    await pass(1_000)
    expect(isOpen('campaign-form')).toBe(true)
    expect(field('title').value).toBe('Ярмарка')
    type(field('title'), '')
    close()
    await pass(1_000)
    expect(screen.queryByTestId('campaign-form')).toBeNull()
  })

  it('given up, the question closes before the form: each hands the focus back to what has opened it', async () => {
    await openNew()
    type(field('title'), 'Ярмарка')
    fireEvent(screen.getByTestId('campaign-form'), new Event('cancel', { cancelable: true }))
    await pass(0)
    fireEvent.click(within(screen.getByTestId('campaign-discard')).getByTestId('confirm-sheet-confirm'))
    const seen: string[] = []
    for (const id of ['campaign-form', 'campaign-discard'])
      screen.getByTestId(id).addEventListener('close', () => seen.push(id))
    await pass(1_000)
    expect(seen).toEqual(['campaign-discard', 'campaign-form'])
    expect(screen.queryByTestId('campaign-form')).toBeNull()
    expect(document.activeElement).toBe(screen.getByTestId('campaign-new'))
  })
})

describe('«Изменить»', () => {
  const open = async (values = settings()) => {
    const view = renderWithIntl(edit(values))
    await press('campaign-settings-edit')
    return view
  }

  it('the address and the school stay: they are not even in the form', async () => {
    await open()
    expect(screen.queryByTestId('campaign-field-slug')).toBeNull()
    expect(screen.queryByTestId('campaign-field-school_id')).toBeNull()
    expect(field('title').value).toBe('Запуск в BINOM')
    expect(halves('registration_starts_at').map((half) => half.value)).toEqual(['2026-12-28', '08:00'])
    expect(readAgain).toHaveBeenCalledTimes(1) // it may have been open for hours
  })

  it('says «Сохранено» and closes', async () => {
    await open()
    type(field('max_coupons'), '400')
    await save()
    const [id, form] = actions.updateCampaign.mock.calls[0]! as [string, FormData]
    expect(id).toBe(CAMPAIGN)
    expect(form.get('max_coupons')).toBe('400')
    await pass(1_000)
    expect(screen.queryByTestId('campaign-form')).toBeNull()
    expect(document.body.textContent).toContain(ru.ui.saved)
  })

  it('fewer coupons than are out: said at the field with the number', async () => {
    actions.updateCampaign.mockResolvedValue({
      ok: false,
      error: { key: 'launch.admin.errMaxBelowIssued', field: 'max_coupons', values: { issued: '132' } },
    })
    await open()
    type(field('max_coupons'), '100')
    await save()
    expect(under(field('max_coupons'))).toContain('132')
    expect(field('max_coupons').value).toBe('100')
  })

  it('a colleague has saved meanwhile: their values come in, what was typed here stays', async () => {
    const view = await open()
    type(field('title'), 'Новое название')
    view.rerender(inIntl(edit(settings({ max_coupons: '500', title: 'Название коллеги' }))))
    await pass(0)
    expect(field('title').value).toBe('Новое название')
    expect(field('max_coupons').value).toBe('500')
    await save()
    const form = actions.updateCampaign.mock.calls[0]![1] as FormData
    expect([form.get('title'), form.get('max_coupons')]).toEqual(['Новое название', '500'])
  })

  it('without a network nothing is sent and nothing is lost', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await open()
    type(field('title'), 'Ярмарка')
    await save()
    expect(actions.updateCampaign).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain(ru.ui.offlineAction)
    expect(field('title').value).toBe('Ярмарка')
    online.mockRestore()
  })
})
