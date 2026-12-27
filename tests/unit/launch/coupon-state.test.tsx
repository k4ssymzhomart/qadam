import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CouponStateView } from '@/components/launch/coupon-state'
import { ToastProvider } from '@/components/ui/toast'
import type { CouponStateName, CouponStateValues } from '@/features/launch/types'
import { renderWithIntl } from '../render'

vi.mock('@/features/auth/actions', () => ({ signOut: vi.fn(), signOutEverywhere: vi.fn() }))

const VALUES: CouponStateValues = { slug: 'binom', school: 'BINOM', max: 300, time: '15:30', email: 'a•••@gmail.com' }
const draw = (state: CouponStateName, props: Partial<Parameters<typeof CouponStateView>[0]> = {}) => {
  renderWithIntl(
    <ToastProvider>
      <CouponStateView state={state} values={VALUES} {...props} />
    </ToastProvider>,
  )
  return screen.getByTestId('coupon-state')
}

type Step = { link: [text: string, href: string] } | { button: string } | null
describe('CouponStateView (docs/04 §4.5)', () => {
  it.each<[CouponStateName, title: string, body: string | null, Step]>([
    [
      'redeemed',
      'Купон использован',
      'Погашен сегодня в 15:30. Приятного аппетита!',
      { link: ['Посмотреть волонтёрские акции', '/volunteer'] },
    ],
    [
      'ended',
      'Акция завершена',
      'Купон действовал до 15:30. Следи за новыми акциями в Qadam.',
      { link: ['Посмотреть волонтёрские акции', '/volunteer'] },
    ],
    ['void', 'Купон аннулирован', 'Если это ошибка, подойди к организатору акции.', null],
    ['not_started', 'Купоны откроются в 15:30', 'Не закрывай страницу — купон появится здесь сам.', null],
    [
      'out_of_stock',
      'Купоны закончились',
      'Все 300 купонов уже разобрали. Но ты уже в Qadam — записывайся на акции и копи волонтёрские часы.',
      { link: ['Посмотреть волонтёрские акции', '/volunteer'] },
    ],
    [
      'paused',
      'Выдача на паузе',
      'Организатор приостановил выдачу. Обнови страницу через пару минут.',
      { button: 'Обновить' },
    ],
    [
      'issuing_ended',
      'Выдача купонов завершена',
      'Но Qadam остаётся: записывайся на волонтёрские акции и собирай портфолио.',
      { link: ['Открыть Qadam', '/'] },
    ],
    ['not_found', 'Акция не найдена', 'Возможно, она уже завершилась. Проверь ссылку.', { link: ['На главную', '/'] }],
    [
      'not_eligible',
      'BINOM выдаёт купоны только своим ученикам',
      'Если ты ученик, проверь школу и роль в профиле.',
      { link: ['Проверить профиль', '/me/settings'] },
    ],
    ['duplicate', 'На эту почту купон уже выдан', 'Войди в аккаунт, в котором уже есть купон.', { button: 'Выйти' }],
    ['blocked', 'Временные ящики не подходят', 'Войди через Google или со своей почтой.', { button: 'Выйти' }],
    [
      'confirm',
      'Подтверди почту',
      'Войди по коду из письма на a•••@gmail.com — так мы проверим, что почта твоя. Потом купон появится здесь.',
      { link: ['Войти по коду', '/login?next=/go/binom'] },
    ],
    [
      'telegram',
      'Привяжи Telegram',
      'Для этой акции купон выдаётся после привязки Telegram.',
      { link: ['Открыть настройки', '/me/settings?section=notifications'] },
    ],
    ['rate', 'Слишком много попыток', 'Подожди пару минут и обнови страницу.', { button: 'Обновить' }],
    ['issuing', 'Готовим купон…', null, { button: 'Обновить' }],
  ])('%s: what it is, why, and one step on', (state, title, body, step) => {
    const view = draw(state)
    expect(view.dataset.state).toBe(state)
    expect(within(view).getByRole('heading', { level: 1 }).textContent).toBe(title)
    expect(view.querySelector('p')?.textContent ?? null).toBe(body)
    const steps = [...view.querySelectorAll('a, button')]
    expect(steps).toHaveLength(step ? 1 : 0)
    if (step && 'link' in step) expect([steps[0]!.textContent, steps[0]!.getAttribute('href')]).toEqual(step.link)
    if (step && 'button' in step) expect([steps[0]!.tagName, steps[0]!.textContent]).toEqual(['BUTTON', step.button])
  })

  it('counts coupons in good Russian', () => {
    expect(draw('out_of_stock', { values: { ...VALUES, max: 21 } }).textContent).toContain('Все 21 купон ')
  })

  it('a used coupon without a time says only that it is used', () => {
    const view = draw('redeemed', { values: { ...VALUES, time: null } })
    expect(view.querySelector('p')).toBeNull()
  })

  it('names the day when it was another one', () => {
    expect(draw('redeemed', { usedOn: '27.12' }).textContent).toContain('Погашен 27.12 в 15:30.')
  })

  it('a start on another day has its date, and nobody is asked to keep the page open until then', () => {
    const view = draw('not_started', { values: { ...VALUES, date: '28.12' } })
    expect(within(view).getByRole('heading').textContent).toBe('Купоны откроются 28.12 в 15:30')
    expect(view.querySelector('p')!.textContent).toBe('Вернись сюда в этот день — купон появится сам.')
  })

  it('takes a card in place of the art, and the heading of the page around it', () => {
    const view = draw('redeemed', { picture: <div data-testid="card" />, headingLevel: 'h2' })
    expect(within(view).getByTestId('card')).toBeTruthy()
    expect(view.querySelector('img')).toBeNull()
    expect(within(view).getByRole('heading', { level: 2 })).toBeTruthy()
  })
})
