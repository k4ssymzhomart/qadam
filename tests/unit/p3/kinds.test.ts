import { createTranslator } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'
import { KNOWN_KINDS, renderNotification, type NotificationFormat } from '@/features/notifications/kinds'
import { isReason } from '@/features/reports/schemas'
import { roleLabel } from '@/features/teams/roles'
import type { Locale } from '@/i18n/locales'
import { formatCardDateTime, formatDate, formatNumber, formatTime } from '@/lib/dates'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'

const messages: Record<Locale, typeof ru> = { ru, kk, en }
const translator = (locale: Locale, onError?: () => void) =>
  createTranslator({ locale, messages: messages[locale], namespace: 'notifications', ...(onError && { onError }) })
const format = (locale: Locale): NotificationFormat => ({
  dateTime: (v) => formatCardDateTime(v, locale),
  date: (v) => formatDate(v, locale),
  time: (v) => formatTime(v, locale),
  hours: (v) => formatNumber(v, locale),
  role: (v) => roleLabel(v, createTranslator({ locale, messages: messages[locale], namespace: 'teams' })),
  reason: (v) =>
    isReason(v) ? createTranslator({ locale, messages: messages[locale], namespace: 'common.report.reason' })(v) : null,
})
const render = (kind: string, payload: unknown = {}, locale: Locale = 'ru') =>
  renderNotification(kind, payload, translator(locale), format(locale))

const START = '2026-12-19T05:00:00+00:00' // Saturday 10:00 in Almaty, as PostgreSQL writes it into jsonb
const action = { initiative_id: 'i1', title: 'Субботник', starts_at: START }

/** One complete payload per kind, as the SQL functions write them (`school` is added by the page). */
const complete: Record<string, Record<string, unknown>> = {
  'signup.registered': { ...action, location: 'Ботанический сад', position: null },
  'signup.waitlisted': { ...action, location: null, position: 2 },
  'signup.promoted': action,
  'initiative.new': action,
  'initiative.changed': { ...action, ends_at: '2026-12-19T08:00:00+00:00', location: 'Парк', changed: ['starts_at'] },
  'initiative.cancelled': { ...action, reason: 'Сильный мороз' },
  'initiative.approved': { ...action, name: 'Гульнара Сериковна' },
  'initiative.returned': { ...action, reason: 'Мало деталей' },
  'initiative.proposed': action,
  'hours.dispute': { initiative_id: 'i1', signup_id: 's1', title: 'Субботник' },
  'certificate.issued': { code: 'QDM-G2VA-XETJ', title: 'Субботник', kind: 'volunteer_hours', hours: 2.5 },
  'coupon.issued': { campaign_id: 'c1', title: 'Запуск' },
  'coordinator.granted': {
    scope: 'initiative',
    scope_id: 'i1',
    title: 'Субботник',
    expires_at: '2026-12-20T18:59:00Z',
  },
  'membership.verified': { school: 'BINOM School' },
  'consent.recorded': {},
  'teacher.verification_requested': { user_id: 'u1', name: 'Гульнара Сериковна' },
  'teacher.verified': { status: 'verified', reason: null },
  'teacher.status_changed': { status: 'rejected', reason: 'Нет в списке школы' },
  'role.changed': { role: 'school_admin' },
  'work.submitted': { work_id: 'w1', title: 'Качество воды', type: 'research' },
  'team.application_new': { team_id: 't1', team: 'Eco Coders', application_id: 'p1', role: 'дизайнер' },
  'team.application_decided': { team_id: 't1', team: 'Eco Coders', status: 'accepted' },
  'hackathon.registered': { hackathon_id: 'h1', title: 'BINOM Hack', team: 'Eco Coders' },
  'hackathon.registration_open': { hackathon_id: 'h1', title: 'BINOM Hack' },
  'work.reviewed': { work_id: 'w1', title: 'Качество воды', grade: 4 },
  'work.needs_revision': { work_id: 'w1', title: 'Качество воды', grade: null },
  'work.hidden': { work_id: 'w1', title: 'Качество воды', reason: 'Чужие фотографии' },
  'report.new': { report_id: 'r1', target_type: 'work', target_id: 'w1', reason: 'bullying' },
  'report.resolved': { report_id: 'r1' },
}

describe('renderNotification, one line per kind', () => {
  it.each([
    ['signup.registered', 'party', 'Ты в списке', 'Ты в списке: «Субботник», сб, 19 дек., 10:00.'],
    ['signup.waitlisted', 'hourglass', 'Лист ожидания', 'Ты в листе ожидания «Субботник». Место в очереди: 2.'],
    ['signup.promoted', 'hourglass', 'Освободилось место', 'Место освободилось — ты в списке «Субботник».'],
    ['initiative.new', 'megaphone', 'Новая акция', 'Новая акция: «Субботник», сб, 19 дек., 10:00.'],
    ['initiative.changed', 'plan', 'Акция изменилась', '«Субботник» перенесли: новое время — сб, 19 дек., 10:00.'],
    ['initiative.cancelled', 'plan', 'Акция отменена', '«Субботник» отменили: Сильный мороз.'],
    [
      'initiative.approved',
      'clipboard',
      'Акцию одобрили',
      'Твою акцию «Субботник» одобрили. Куратор: Гульнара Сериковна.',
    ],
    ['initiative.returned', 'highlighter', 'Акцию вернули', 'Учитель вернул «Субботник»: Мало деталей.'],
    ['initiative.proposed', 'megaphone', 'Новое предложение', 'Ученик предложил «Субботник». Проверьте и решите.'],
    ['hours.dispute', 'stopwatch', 'Вопрос по часам', 'Ученик сообщил об ошибке в часах за «Субботник».'],
    ['certificate.issued', 'rosette', 'Новая грамота', 'Учитель подтвердил участие: +2,5 ч за «Субботник».'],
    ['coupon.issued', 'gift', 'Купон в буфет', 'Купон в буфет готов. Покажи QR волонтёру.'],
    ['coordinator.granted', 'pegboard', 'Ты координатор', 'Ты координатор «Субботник» до 20 декабря, 23:59.'],
    ['membership.verified', 'gradcap', 'Школа подтверждена', 'Школа подтвердила, что ты в ней учишься: BINOM School.'],
    ['consent.recorded', 'scales', 'Согласие родителей', 'Согласие родителей отмечено. Включить показ для комиссий?'],
    [
      'teacher.verification_requested',
      'nametag',
      'Новый учитель',
      'Новый учитель ждёт подтверждения: Гульнара Сериковна.',
    ],
    [
      'teacher.verified',
      'medal-check',
      'Аккаунт подтверждён',
      'Аккаунт подтверждён. Можно создавать акции и проверять работы.',
    ],
    ['teacher.status_changed', 'lock', 'Статус аккаунта', 'Школа не подтвердила аккаунт: Нет в списке школы'],
    ['role.changed', 'clipboard', 'Права изменены', 'Вам открыты права завуча.'],
    ['work.submitted', 'document', 'Работа на проверку', 'Новая работа на проверку: «Качество воды».'],
    ['team.application_new', 'blocks', 'Заявка в команду', 'Новая заявка в «Eco Coders»: Дизайнер.'],
    ['team.application_decided', 'blocks', 'Ответ по заявке', 'Тебя приняли в команду «Eco Coders».'],
    ['hackathon.registered', 'trophy', 'Хакатон', 'Команда «Eco Coders» зарегистрирована на «BINOM Hack».'],
    ['hackathon.registration_open', 'trophy', 'Хакатон', 'Открыта регистрация на хакатон «BINOM Hack».'],
    ['work.reviewed', 'clipboard', 'Работа проверена', 'Работа «Качество воды» проверена.'],
    ['work.needs_revision', 'highlighter', 'Нужна доработка', 'Работа «Качество воды»: нужна доработка.'],
    ['work.hidden', 'shield', 'Работа скрыта', 'Работу «Качество воды» скрыли: Чужие фотографии.'],
    ['report.new', 'shield', 'Новая жалоба', 'Новая жалоба: Травля или угроза.'],
    ['report.resolved', 'shield', 'Жалоба рассмотрена', 'Мы посмотрели. Спасибо.'],
  ])('%s', (kind, art, title, body) => {
    expect(render(kind, complete[kind])).toEqual({ art, title, body })
  })

  it('covers every registered kind', () => {
    expect([...KNOWN_KINDS].sort()).toEqual(Object.keys(complete).sort())
  })
})

describe('variants', () => {
  it('initiative.changed names what changed', () => {
    const change = (over: object) => render('initiative.changed', { ...complete['initiative.changed'], ...over }).body
    expect(change({ changed: ['ends_at'] })).toBe('«Субботник» перенесли: окончание — 13:00.')
    expect(change({ changed: ['location'] })).toBe('«Субботник» перенесли: новое место — Парк.')
    expect(change({ changed: ['online_url'] })).toBe('«Субботник» перенесли: новая ссылка на встречу.')
    // A new start moves the end as well: one time says it.
    expect(change({ changed: ['starts_at', 'ends_at', 'location', 'online_url'] })).toBe(
      '«Субботник» перенесли: новое время — сб, 19 дек., 10:00; новое место — Парк; новая ссылка на встречу.',
    )
  })
  it('initiative.changed points to the page when it cannot say what', () => {
    const details = '«Субботник» перенесли: подробности на странице акции.'
    const change = (over: object) => render('initiative.changed', { ...complete['initiative.changed'], ...over }).body
    expect(change({ changed: ['location'], location: null })).toBe(details)
    for (const changed of [[], undefined, 'starts_at', ['weather'], [null, 3]])
      expect(change({ changed })).toBe(details)
  })
  it('certificate.issued: a certificate without hours', () => {
    const cert = (over: object) => render('certificate.issued', { ...complete['certificate.issued'], ...over }).body
    for (const over of [{ kind: 'project_defense', hours: null }, { kind: 'participation', hours: 0 }, { hours: null }])
      expect(cert(over)).toBe('Новая грамота: «Субботник».')
  })
  it('teacher.status_changed: revoked, and no reason', () => {
    expect(render('teacher.status_changed', { status: 'revoked', reason: 'Уволился' }).body).toBe(
      'Доступ отозван: Уволился',
    )
    for (const reason of [null, '', '  ', undefined])
      expect(render('teacher.status_changed', { status: 'rejected', reason }).body).toBe('Статус аккаунта изменён.')
  })
  it('role.changed: both roles, and nothing claimed about an unknown one', () => {
    expect(render('role.changed', { role: 'teacher' }).body).toBe('Права завуча сняты.')
    expect(render('role.changed', {}).body).toBeNull()
  })
  it('coordinator.granted: the title alone for a grant without a name or an end', () => {
    expect(render('coordinator.granted', { scope: 'school', title: null, expires_at: null })).toEqual({
      art: 'pegboard',
      title: 'Ты координатор',
      body: null,
    })
    expect(render('coordinator.granted', { scope: 'initiative', scope_id: 'i1' }).body).toBeNull() // written by P2
  })
  it('membership.verified: the title alone until the page adds the school', () => {
    expect(render('membership.verified', {})).toEqual({ art: 'gradcap', title: 'Школа подтверждена', body: null })
  })
  it('team.application_new: any role, a role of their own and the language of the reader', () => {
    const body = (role: unknown, locale?: Locale) =>
      render('team.application_new', { ...complete['team.application_new'], role }, locale).body
    for (const role of [null, undefined, '', ' . ', 7])
      expect(body(role)).toBe('Новая заявка в «Eco Coders»: любая роль.')
    expect(body('Инженер 3D.')).toBe('Новая заявка в «Eco Coders»: Инженер 3D.')
    expect(body('designer', 'en')).toBe('New application to “Eco Coders”: Designer.')
  })
  it('team.application_decided: declined in neutral words, and nothing claimed about an unknown answer', () => {
    const body = (status: unknown) => render('team.application_decided', { team: 'Eco Coders', status }).body
    expect(body('declined')).toBe('Команда выбрала другого участника. Посмотри другие команды.')
    for (const status of [null, 'pending', 'withdrawn', 1]) expect(body(status)).toBeNull()
  })
  it('hackathon.registered: the title alone without the team or the hackathon', () => {
    expect(render('hackathon.registered', { title: 'BINOM Hack' })).toEqual({
      art: 'trophy',
      title: 'Хакатон',
      body: null,
    })
    expect(render('hackathon.registered', { team: 'Eco Coders' }).body).toBeNull()
  })
  it('work.reviewed: the mark stays in the work, whoever looks at the list over a shoulder', () => {
    for (const locale of ['ru', 'kk', 'en'] as const) {
      const { title, body } = render('work.reviewed', { ...complete['work.reviewed'], grade: 2 }, locale)
      expect(`${title} ${body}`).not.toMatch(/\d/)
    }
  })
  it('work.hidden: the title alone when nobody has said why', () => {
    for (const reason of [null, undefined, '', ' . '])
      expect(render('work.hidden', { ...complete['work.hidden'], reason })).toEqual({
        art: 'shield',
        title: 'Работа скрыта',
        body: null,
      })
  })
  it('report.new: the reason in the words of the reader, never a code', () => {
    const body = (reason: unknown, locale?: Locale) => render('report.new', { reason }, locale).body
    expect(body('personal_data')).toBe('Новая жалоба: Личные данные.')
    expect(body('personal_data', 'kk')).toBe('Жаңа шағым: Жеке деректер.')
    expect(body('plagiarism', 'en')).toBe('New report: Plagiarism.')
    for (const reason of [null, undefined, 'politics', 'constructor', 'bullying.', 7]) expect(body(reason)).toBeNull()
  })
  it('a reason that ends with a full stop does not get a second one', () => {
    expect(render('initiative.cancelled', { ...action, reason: 'Сильный мороз. ' }).body).toBe(
      '«Субботник» отменили: Сильный мороз.',
    )
  })
})

describe('payloads nobody can trust', () => {
  it('an unknown kind gets the general title', () => {
    const fallback = { art: 'envelope', title: 'Новое уведомление', body: null }
    for (const kind of ['digest.teacher', 'team.recruiting', '', 'constructor', '__proto__', 'toString'])
      expect(render(kind, { title: 'x' })).toEqual(fallback)
  })
  it('never throws, never shows a hole, a key or a wrong type', () => {
    const errors = vi.fn()
    const junk = [null, undefined, 'text', 7, [], {}]
    const values = [null, undefined, '', '   ', {}, [], true, Number.NaN, -1, '2026-13-45T99:99:99Z']
    for (const locale of ['ru', 'kk', 'en'] as const) {
      const t = translator(locale, errors)
      for (const kind of KNOWN_KINDS) {
        const full = complete[kind]!
        const broken = Object.keys(full).flatMap((key) => values.map((value) => ({ ...full, [key]: value })))
        for (const payload of [...junk, ...broken]) {
          const { title, body } = renderNotification(kind, payload, t, format(locale))
          expect(title).toBeTruthy()
          for (const text of [title, body ?? ''])
            expect(text).not.toMatch(
              /null|undefined|NaN|\[object|Invalid|[{}]|«\s*»|“\s*”|: *\.|, *\.|_|true|(?<!\d)-1/,
            )
        }
      }
    }
    expect(errors).not.toHaveBeenCalled()
  })
  it('says everything in the three languages', () => {
    for (const locale of ['ru', 'kk', 'en'] as const)
      for (const kind of KNOWN_KINDS) expect(render(kind, complete[kind], locale).body).toBeTruthy()
  })
})
