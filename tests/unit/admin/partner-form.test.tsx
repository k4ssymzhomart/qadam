import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { PartnerAsset, PartnerRow } from '@/features/admin/partner-rules'
import type { Picture } from '@/features/admin/partner-picture'
import type { FormError } from '@/features/admin/types'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// /admin/partners as the admin sees it (P7-S3) [F4.2]: the partner first, then its pictures; every refusal at its field;
// switches that answer at once and go back when the server refuses.
type Answer<T = undefined> = ActionResult<T> | { ok: false; error: FormError }
const { actions, readPicture, uploadPicture } = vi.hoisted(() => ({
  actions: {
    createPartner: vi.fn<(input: unknown) => Promise<Answer<{ id: string }>>>(),
    updatePartner: vi.fn<(input: unknown) => Promise<Answer>>(),
    setPartnerAsset: vi.fn<(input: unknown) => Promise<Answer>>(),
    setSchoolPartner: vi.fn<(input: unknown) => Promise<Answer>>(),
  },
  readPicture: vi.fn<(file: Blob) => Promise<Picture | null>>(),
  uploadPicture: vi.fn<(slug: string, asset: PartnerAsset, picture: Picture) => Promise<string | null>>(),
}))
vi.mock('@/features/admin/partner-actions', () => actions)
vi.mock('@/features/admin/partner-picture', () => ({ readPicture, uploadPicture }))
const { AddPartner } = await import('@/features/admin/components/partner-form')
const { PartnerList } = await import('@/features/admin/components/partner-list')

const t = ru.admin.partners
const ok = { ok: true, data: undefined } as const
const refusal = (field: string, key = 'errors.invalid_input', ...more: string[]): { ok: false; error: FormError } => ({
  ok: false,
  error: { key, field, more: more.map((other) => ({ key: 'errors.invalid_input', field: other })) },
})
const bi: PartnerRow = {
  id: 'p-1',
  slug: 'bi-group',
  name: 'BI Group',
  nameRu: 'BI Group',
  nameKk: '',
  nameEn: '',
  kind: 'company',
  website: 'https://bi.group/',
  order: 2,
  isActive: true,
  sealUrl: 'http://storage/seal.png?v=1',
  logoUrl: null,
  onCertificatesOf: ['s-1'],
}
const picture = (name: string) =>
  ({ blob: new Blob([name]), preview: `data:image/png;base64,${name}`, type: 'png', mime: 'image/png' }) as Picture

const by = (id: string) => screen.getByTestId(id)
const settle = () => act(async () => {})
const type = (field: string, value: string) => fireEvent.change(by(`partner-${field}`), { target: { value } })
const pick = async (asset: PartnerAsset, file = new File(['x'], 'seal.png', { type: 'image/png' })) => {
  fireEvent.change(by(`partner-${asset}-upload`), { target: { files: [file] } })
  await settle()
}
const save = async () => {
  fireEvent.click(by('partner-save'))
  await settle()
}
const page = (ui: React.ReactElement) =>
  renderWithIntl(
    <ToastProvider>
      {ui}
      <Toaster />
    </ToastProvider>,
  )
const adding = async () => {
  page(<AddPartner nextOrder={5} />)
  fireEvent.click(by('partners-add'))
  await settle()
}
const editing = async (partner: PartnerRow = bi) => {
  page(<PartnerList partners={[partner]} schools={[{ id: 's-1', name: 'Школа BINOM' }]} />)
  fireEvent.click(within(by('partners-table')).getByTestId('partner-edit'))
  await settle()
}
const closed = () => waitFor(() => expect(screen.queryByTestId('partner-form')).toBeNull())
/** Which field shows which words */
const textUnder = (field: string) => {
  const input = by(`partner-${field}`)
  return document.getElementById(input.getAttribute('aria-describedby')?.split(' ')[0] ?? '')?.textContent
}

beforeEach(() => {
  vi.clearAllMocks()
  actions.createPartner.mockResolvedValue({ ok: true, data: { id: 'p-new' } })
  for (const name of ['updatePartner', 'setPartnerAsset', 'setSchoolPartner'] as const)
    actions[name].mockResolvedValue(ok)
  readPicture.mockImplementation(async (file) => picture(await file.text()))
  uploadPicture.mockImplementation(async (slug, asset) => `${slug}/${asset}-1.png`)
})
afterEach(() => vi.useRealTimers())

describe('«Добавить партнёра»', () => {
  it('starts active and behind all others, and says what happens to issued certificates', async () => {
    await adding()
    expect(screen.getByRole('dialog', { name: t.add })).toBeDefined()
    expect((by('partner-order') as HTMLInputElement).value).toBe('5')
    expect((by('partner-isActive') as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText(t.snapshotNote)).toBeDefined()
  })

  it('makes the partner first and sends the pictures under its short name afterwards', async () => {
    await adding()
    type('slug', ' new-partner ')
    type('nameRu', 'Новый партнёр')
    await pick('seal', new File(['seal'], 'печать.png'))
    await pick('logo', new File(['logo'], 'logo.png'))
    expect([uploadPicture.mock.calls.length, actions.createPartner.mock.calls.length]).toEqual([0, 0])
    await save()
    expect(actions.createPartner).toHaveBeenCalledWith(
      expect.objectContaining({ nameRu: 'Новый партнёр', kind: 'company', order: '5', isActive: true }),
    )
    expect(uploadPicture.mock.calls.map(([slug, asset]) => [slug, asset])).toEqual([
      ['new-partner', 'seal'],
      ['new-partner', 'logo'],
    ])
    expect(actions.setPartnerAsset.mock.calls.map(([input]) => input)).toEqual([
      { partnerId: 'p-new', asset: 'seal', path: 'new-partner/seal-1.png' },
      { partnerId: 'p-new', asset: 'logo', path: 'new-partner/logo-1.png' },
    ])
    await closed()
    expect(by('toaster').textContent).toContain(t.added) // on the page, not in the sheet that has gone
  })

  it('shows every refusal at its field, with the rule in words, and counts them on top', async () => {
    actions.createPartner.mockResolvedValue(refusal('slug', 'errors.invalid_input', 'nameRu', 'website', 'order'))
    await adding()
    await save()
    expect(textUnder('slug')).toContain(ru.admin.schools.slugHint)
    expect(textUnder('nameRu')).toContain(ru.admin.nameHint)
    expect(textUnder('order')).toContain(t.orderHint)
    for (const field of ['slug', 'nameRu', 'website', 'order'])
      expect(by(`partner-${field}`).getAttribute('aria-invalid'), field).toBe('true')
    expect(by('partner-nameKk').getAttribute('aria-invalid')).not.toBe('true')
    expect(screen.getByText('Проверьте поля: 4')).toBeDefined()
    expect(screen.getByTestId('partner-form')).toBeDefined()
  })

  it('says of a taken name and of a taken number what is taken', async () => {
    actions.createPartner.mockResolvedValueOnce(refusal('slug', 'admin.partners.slugTaken'))
    await adding()
    await save()
    expect(textUnder('slug')).toContain(t.slugTaken)
    type('slug', 'another-one')
    expect(screen.queryByText(t.slugTaken)).toBeNull()
    actions.createPartner.mockResolvedValueOnce(refusal('order', 'admin.partners.orderTaken'))
    await save()
    expect(textUnder('order')).toContain(t.orderTaken)
  })
})

describe('a seal or a logo', () => {
  it('refuses at its field what is no picture, and keeps the one before', async () => {
    await editing()
    readPicture.mockResolvedValue(null)
    await pick('seal', new File(['%PDF'], 'seal.png', { type: 'image/png' }))
    expect(by('partner-seal-error').textContent).toBe(t.badFile)
    expect(screen.queryByTestId('partner-logo-error')).toBeNull()
    expect(by('partner-form').querySelector('img')!.src).toBe(bi.sealUrl)
    await save()
    expect(uploadPicture).not.toHaveBeenCalled()
  })

  it('shows a good one at once, before anything is sent', async () => {
    await editing()
    readPicture.mockResolvedValueOnce(null)
    await pick('seal')
    await pick('seal', new File(['good'], 'seal.png'))
    expect(screen.queryByTestId('partner-seal-error')).toBeNull()
    expect(by('partner-form').querySelector('img')!.src).toContain('base64,good')
    expect(uploadPicture).not.toHaveBeenCalled()
  })

  it('says that a file could not be read when it is no longer there', async () => {
    readPicture.mockRejectedValue(new DOMException('gone', 'NotFoundError'))
    await editing()
    await pick('logo')
    expect(by('partner-logo-error').textContent).toBe(t.uploadFailed)
  })

  it('a broken connection keeps the partner, the form and the picture; the next try sends only what is missing', async () => {
    uploadPicture.mockImplementation(async (slug, asset) => (asset === 'seal' ? `${slug}/seal-1.png` : null))
    await adding()
    type('slug', 'new-partner')
    type('nameRu', 'Новый партнёр')
    await pick('seal')
    await pick('logo')
    await save()
    expect(by('partner-logo-error').textContent).toBe(t.uploadFailed)
    expect(within(screen.getByRole('dialog', { name: t.edit })).getByText(t.added)).toBeDefined() // it exists now
    uploadPicture.mockClear()
    uploadPicture.mockResolvedValue('new-partner/logo-2.png')
    await save()
    expect(actions.createPartner).toHaveBeenCalledTimes(1)
    expect(actions.updatePartner).toHaveBeenCalledWith(expect.objectContaining({ partnerId: 'p-new' }))
    expect(uploadPicture.mock.calls.map(([, asset]) => asset)).toEqual(['logo'])
    await closed()
  })

  it('shows at the picture what the server says about it', async () => {
    actions.setPartnerAsset.mockResolvedValue({ ok: false, error: { key: 'admin.partners.badFile' } })
    await editing()
    await pick('seal')
    await save()
    expect(by('partner-seal-error').textContent).toBe(t.badFile)
  })
})

describe('the list', () => {
  const list = (over: Partial<PartnerRow> = {}, schools = [{ id: 's-1', name: 'Школа BINOM' }]) =>
    page(<PartnerList partners={[{ ...bi, ...over }]} schools={schools} />)
  const table = () => within(by('partners-table'))
  const on = (id: string) => table().getByTestId(id).getAttribute('aria-checked')
  const flip = async (id: string) => {
    fireEvent.click(table().getByTestId(id))
    await settle()
  }

  it('says who the switches belong to, and that issued certificates do not change', () => {
    list()
    expect(table().getByRole('switch', { name: 'Активен, BI Group' })).toBeDefined()
    expect(table().getByRole('switch', { name: 'На грамотах · Школа BINOM, BI Group' })).toBeDefined()
    // jsdom drops the space at the edge of a hidden word; a browser reads «Изменить BI Group»
    expect(table().getByRole('button', { name: new RegExp(`^${t.change} ?BI Group$`) })).toBeDefined()
    expect(screen.getByText(t.snapshotNote)).toBeDefined()
  })

  it('sends each switch alone, for its school', async () => {
    list({ onCertificatesOf: [] })
    await flip('partner-on-certs')
    expect(actions.setSchoolPartner).toHaveBeenCalledWith({ partnerId: 'p-1', schoolId: 's-1', on: true })
    await flip('partner-active')
    expect(actions.updatePartner).toHaveBeenCalledWith({ partnerId: 'p-1', isActive: false })
    expect(screen.getAllByText(ru.ui.saved).length).toBeGreaterThan(0)
  })

  it('shows a change at once, takes one tap at a time, and goes back when the server refuses', async () => {
    let answer!: (result: Answer) => void
    actions.updatePartner.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    list()
    await flip('partner-active')
    expect(on('partner-active')).toBe('false')
    await flip('partner-active')
    expect(actions.updatePartner).toHaveBeenCalledTimes(1)
    await act(async () => answer({ ok: false, error: { key: 'errors.forbidden' } }))
    await waitFor(() => expect(on('partner-active')).toBe('true'))
    expect(screen.getByText(ru.errors.forbidden)).toBeDefined()
  })

  it('lets nobody put an inactive partner on certificates, but keeps what was chosen', () => {
    list({ isActive: false })
    expect((table().getByTestId('partner-on-certs') as HTMLButtonElement).disabled).toBe(true)
    expect(on('partner-on-certs')).toBe('true')
  })

  it('has one switch for every active school', () => {
    list({}, [
      { id: 's-1', name: 'Школа BINOM' },
      { id: 's-2', name: 'Лицей № 1' },
    ])
    expect(
      table()
        .getAllByTestId('partner-on-certs')
        .map((one) => one.dataset.school),
    ).toEqual(['s-1', 's-2'])
  })

  it('says so when there is no partner', () => {
    page(<PartnerList partners={[]} schools={[]} />)
    expect(by('partners-empty').textContent).toContain(t.empty)
    expect(screen.queryByText(t.snapshotNote)).toBeNull()
  })
})
