import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Actions from '@/features/certificates/actions'
import type { StaffCertificate } from '@/features/certificates/staff-types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { award, by, certificate, maybe, press, quietDesktop, shown, toasts, type, withToasts } from './staff'

// «···» of a certificate for the staff: revoke, reinstate, correct (P7-S6). Who may do what is decided on the server
// (`awards.test.ts`) and by the database; here: what the screen makes of it.
const push = vi.fn()
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => ({ push }) }))
const actions = {
  revokeCertificate: vi.fn<typeof Actions.revokeCertificate>(),
  reinstateCertificate: vi.fn<typeof Actions.reinstateCertificate>(),
  reissueCertificate: vi.fn<typeof Actions.reissueCertificate>(),
}
vi.mock('@/features/certificates/actions', () => actions)
const { CertificateMenu, StaffCertificateRow } = await import('@/components/certificates/certificate-menu')

const s = ru.certificates.staff
const NOTHING = { revoke: false, reissue: false, reinstate: false }
const onChanged = vi.fn()
const show = (one: StaffCertificate, more?: Parameters<typeof CertificateMenu>[0]['more']) =>
  withToasts(<CertificateMenu certificate={one} name="Аружан Сейткали" more={more} onChanged={onChanged} />)
const labels = async () => {
  await press('certificate-menu')
  return screen.getAllByRole('menuitem').map(textOf)
}
const choose = async (id: string) => {
  await press('certificate-menu')
  await press(id)
}
const invalid = (id: string) => by(id).getAttribute('aria-invalid') === 'true'

beforeEach(() => {
  vi.resetAllMocks()
  quietDesktop()
  actions.revokeCertificate.mockResolvedValue({ ok: true, data: undefined })
  actions.reinstateCertificate.mockResolvedValue({ ok: true, data: undefined })
  actions.reissueCertificate.mockResolvedValue({ ok: true, data: { code: 'QDM-V12D-889Z' } })
})
afterEach(() => vi.restoreAllMocks())

describe('what the menu offers', () => {
  it.each<[string, Partial<StaffCertificate>, string[]]>([
    ['who gave it', { can: { ...NOTHING, revoke: true } }, [s.openVerify, s.revoke]],
    ['the deputy head within a week', {}, [s.openVerify, s.reissue, s.revoke]],
    ['a colleague', { can: NOTHING }, [s.openVerify]],
    [
      'the deputy head, revoked',
      { revoked: true, can: { ...NOTHING, reissue: true, reinstate: true } },
      [s.openVerify, s.reissue, s.reinstate],
    ],
    ['after the week', { revoked: true, can: { ...NOTHING, reinstate: true } }, [s.openVerify, s.reinstate]],
    ['replaced by a corrected one', { revoked: true, replaced: true, can: NOTHING }, [s.openVerify]],
  ])('%s', async (_, over, offered) => {
    show(certificate(over))
    expect(screen.getByRole('button').getAttribute('aria-label')).toBe('Действия: Аружан Сейткали')
    expect(await labels()).toEqual(offered)
  })

  it('has room for what else the row can do, and opens the public check', async () => {
    const onSelect = vi.fn()
    show(certificate({ can: NOTHING }), [{ key: 'hours', label: ru.attendance.board.changeHours, onSelect }])
    expect(await labels()).toEqual([s.openVerify, ru.attendance.board.changeHours])
    await press('certificate-verify')
    expect(push.mock.calls).toEqual([['/verify/QDM-7K4M-2F9X']])
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('brings its popover wholly into view: a table and a sheet cut off what sticks out', async () => {
    show(certificate())
    by('certificate-menu').focus()
    expect(shown).not.toHaveBeenCalled()
    await press('certificate-menu')
    expect(shown.mock.lastCall).toEqual([screen.getByRole('menu')])
  })
})

describe('«Отозвать грамоту»', () => {
  it('wants a reason of three letters, not of three spaces', async () => {
    show(certificate())
    await choose('certificate-revoke')
    expect(textOf(by('certificate-revoke-sheet'))).toContain('Сейткали Аружан Ерлановна · QDM-7K4M-2F9X')
    for (const reason of ['', 'ну', '  а  ']) {
      type('certificate-reason', reason)
      await press('certificate-revoke-confirm')
      expect([reason, invalid('certificate-reason')]).toEqual([reason, true])
    }
    expect(actions.revokeCertificate).not.toHaveBeenCalled()
    type('certificate-reason', 'Ошибка')
    expect(invalid('certificate-reason')).toBe(false)
  })

  it('revokes once for two taps, closes, says so and lets the list be read again', async () => {
    show(certificate())
    await choose('certificate-revoke')
    type('certificate-reason', 'Ошибка в списке')
    let answer: () => void = () => {}
    actions.revokeCertificate.mockReturnValue(
      new Promise((resolve) => (answer = () => resolve({ ok: true, data: undefined }))),
    )
    await press('certificate-revoke-confirm')
    await press('certificate-revoke-confirm')
    expect(actions.revokeCertificate.mock.calls).toEqual([[{ code: 'QDM-7K4M-2F9X', reason: 'Ошибка в списке' }]])
    await act(async () => answer())
    expect(maybe('certificate-revoke-sheet')).toBeNull()
    expect(toasts()).toEqual([s.revokedToast])
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('keeps the sheet and the reason when the server refuses', async () => {
    actions.revokeCertificate.mockResolvedValueOnce({
      ok: false,
      error: { key: 'errors.reason_required', field: 'reason' },
    })
    actions.revokeCertificate.mockResolvedValueOnce({ ok: false, error: { key: 'errors.forbidden' } })
    show(certificate())
    await choose('certificate-revoke')
    type('certificate-reason', 'Ошибка')
    await press('certificate-revoke-confirm')
    expect([invalid('certificate-reason'), toasts()]).toEqual([true, []]) // said at the field, not twice
    await press('certificate-revoke-confirm')
    expect(toasts()).toEqual([ru.errors.forbidden])
    expect(by<HTMLTextAreaElement>('certificate-reason').value).toBe('Ошибка')
    expect(onChanged).not.toHaveBeenCalled()
  })
})

it('«Восстановить» asks first and names the certificate', async () => {
  show(certificate({ revoked: true, can: { ...NOTHING, reinstate: true } }))
  await choose('certificate-reinstate')
  expect(textOf(by('certificate-reinstate-sheet'))).toContain('Чистый дворСейткали Аружан Ерлановна · QDM-7K4M-2F9X')
  expect(actions.reinstateCertificate).not.toHaveBeenCalled()
  await press('certificate-reinstate-confirm')
  expect(actions.reinstateCertificate.mock.calls).toEqual([[{ code: 'QDM-7K4M-2F9X' }]])
  expect([maybe('certificate-reinstate-sheet'), toasts()]).toEqual([null, [s.reinstatedToast]])
  expect(onChanged).toHaveBeenCalledTimes(1)
})

describe('«Исправить грамоту»', () => {
  const hours = () => by<HTMLInputElement>('certificate-hours')
  const more = () => act(async () => void fireEvent.click(screen.getByRole('button', { name: ru.ui.increase })))
  const send = () => press('certificate-reissue-confirm')
  const sent = () => actions.reissueCertificate.mock.calls.map(([input]) => input)
  const correct = async (one: StaffCertificate) => {
    show(one)
    await choose('certificate-reissue')
  }

  it('shows whose it is and until when, and sends only what is different: the hours', async () => {
    await correct(certificate())
    expect(textOf(by('certificate-reissue-sheet'))).toContain(
      'Сейткали Аружан ЕрлановнаQDM-7K4M-2F9XИсправить можно до 3 янв., 06:15.',
    )
    expect([hours().value, by<HTMLInputElement>('certificate-title').value]).toEqual(['2', 'Чистый двор'])
    await more()
    type('certificate-reason', 'Помогала дольше')
    await send()
    expect(sent()).toEqual([{ code: 'QDM-7K4M-2F9X', reason: 'Помогала дольше', hours: 2.5, title: undefined }])
    expect([maybe('certificate-reissue-sheet'), toasts()]).toEqual([null, ['Новая грамота: QDM-V12D-889Z']])
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('or the title alone, without its spare spaces', async () => {
    await correct(certificate())
    type('certificate-title', '  Чистый   двор и сад ')
    type('certificate-reason', 'Другое название')
    await send()
    expect(sent()).toEqual([
      { code: 'QDM-7K4M-2F9X', reason: 'Другое название', hours: undefined, title: 'Чистый двор и сад' },
    ])
  })

  it('refuses when nothing is different, and forgets that as soon as something is', async () => {
    await correct(certificate())
    type('certificate-reason', 'Просто так')
    await send()
    expect(textOf(by('certificate-reissue-sheet'))).toContain(s.nothingChanged)
    expect(invalid('certificate-title')).toBe(true)
    await more()
    expect(invalid('certificate-title')).toBe(false)
    expect(sent()).toEqual([])
  })

  it('begins with the hours of the account; with those alone the paper is brought up to date', async () => {
    await correct(certificate({ hours: 2, bookedHours: 1.5 }))
    expect(hours().value).toBe('1.5')
    type('certificate-reason', 'Часы изменились')
    await send()
    expect(sent()).toEqual([expect.objectContaining({ hours: 1.5, title: undefined })])
  })

  it('says that one which is revoked stays so, and takes the hours that were corrected since', async () => {
    await correct(certificate({ revoked: true, hours: 2, bookedHours: 1, can: { ...NOTHING, reissue: true } }))
    const sheet = textOf(by('certificate-reissue-sheet'))
    expect(sheet).toContain('Эта грамота останется отозванной, ученик получит новую с новым кодом.')
    expect(sheet).not.toContain(s.reissueBody)
    type('certificate-reason', 'Был один час')
    await send()
    expect(sent()).toEqual([{ code: 'QDM-7K4M-2F9X', reason: 'Был один час', hours: 1, title: undefined }])
  })

  it('a new surname is reason enough, and is shown before', async () => {
    await correct(certificate({ nameChanged: true, nameNow: 'Сейткалиева Аружан Ерлановна' }))
    expect(textOf(by('certificate-new-name'))).toContain('Сейткалиева Аружан Ерлановна')
    type('certificate-reason', 'Фамилия изменилась')
    await send()
    expect(sent()).toEqual([
      { code: 'QDM-7K4M-2F9X', reason: 'Фамилия изменилась', hours: undefined, title: undefined },
    ])
  })

  it('an award has no hours, so only its title is asked for', async () => {
    await correct(award())
    expect([maybe('certificate-hours'), maybe('certificate-new-name')]).toEqual([null, null])
    await send()
    expect(textOf(by('certificate-reissue-sheet'))).toContain(s.nothingChangedTitle)
    expect([invalid('certificate-title'), invalid('certificate-reason')]).toEqual([true, true])
  })

  it.each([['ab'], ['я'.repeat(201)]])('refuses a title of a wrong length', async (title) => {
    await correct(certificate())
    type('certificate-title', title)
    type('certificate-reason', 'Другое название')
    await send()
    expect([invalid('certificate-title'), sent()]).toEqual([true, []])
  })

  it('says when the week is over and keeps what was typed', async () => {
    actions.reissueCertificate.mockResolvedValue({ ok: false, error: { key: 'errors.correction_window_closed' } })
    await correct(certificate())
    type('certificate-title', 'Чистый двор и сад')
    type('certificate-reason', 'Другое название')
    await send()
    expect(toasts()).toEqual([ru.errors.correction_window_closed])
    expect(by<HTMLInputElement>('certificate-title').value).toBe('Чистый двор и сад')
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('stays about the certificate it was opened for, although a colleague changes the row meanwhile', async () => {
    const page = (one: StaffCertificate) => <CertificateMenu certificate={one} name="Аружан" />
    const { rerender } = withToasts(page(certificate()))
    await choose('certificate-reissue')
    const { inIntl } = await import('../render')
    const { ToastProvider, Toaster } = await import('@/components/ui/toast')
    rerender(
      inIntl(
        <ToastProvider>
          {page(certificate({ code: 'QDM-NEWW-0000', title: 'Другое' }))}
          <Toaster />
        </ToastProvider>,
      ),
    )
    expect(textOf(by('certificate-reissue-sheet'))).toContain('QDM-7K4M-2F9X')
  })
})

describe('a certificate in a list of the staff', () => {
  const row = (one: StaffCertificate, ofOne?: boolean) => {
    const { unmount } = withToasts(
      <ul>
        <StaffCertificateRow certificate={one} ofOne={ofOne} />
      </ul>,
    )
    const li = by('staff-certificate')
    const seen = { status: li.dataset.status, code: li.dataset.id, words: textOf(li) }
    const button = within(li).getByRole('button').getAttribute('aria-label')
    unmount()
    return { ...seen, button }
  }

  it('says who has it, or what kind it is where the list is of one person', () => {
    expect(row(award())).toEqual({
      status: 'issued',
      code: 'QDM-CYGR-9JPK',
      words: 'За лучший докладСейткали Аружан Ерлановна · 27 декабря 2026 г.QDM-CYGR-9JPK',
      button: 'Действия: За лучший доклад',
    })
    expect(row(award(), true).words).toBe('За лучший докладНаграда · 27 декабря 2026 г.QDM-CYGR-9JPK')
  })

  it('tells a revoked one from one that a corrected one has replaced', () => {
    const revoked = row(award({ revoked: true }))
    expect([revoked.status, revoked.words.endsWith(ru.certificates.status.revoked)]).toEqual(['revoked', true])
    const replaced = row(award({ revoked: true, replaced: true }))
    expect([replaced.status, replaced.words.endsWith(s.replaced)]).toEqual(['revoked', true])
  })
})
