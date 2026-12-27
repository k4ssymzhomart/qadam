// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { brand } from '@/config/brand'
import { ALL_KINDS, KNOWN_KINDS, renderNotification } from '@/features/notifications/kinds'
import { translatorsFor } from '@/features/notifications/translators'
import { ALWAYS_TELEGRAM, IN_APP_ONLY, MUTABLE_KINDS } from '@/features/telegram/groups'
import { groupForSending, messageFor, rowText } from '@/features/telegram/render'
import type { ClaimedRow } from '@/features/telegram/types'
import { locales } from '@/i18n/locales'
import { EXAMPLES, START } from './kinds'
import { ADDRESSES, HONEST } from './typed-words'

const ru = translatorsFor('ru')
const row = (kind: string, over: Partial<ClaimedRow> = {}): ClaimedRow => ({
  notification_id: `n-${kind}`,
  user_id: 'u1',
  chat_id: 700,
  locale: 'ru',
  role: 'student',
  kind,
  payload: EXAMPLES[kind]!.payload as ClaimedRow['payload'],
  link: EXAMPLES[kind]!.link as string,
  ...over,
})

describe('the text of one notification', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  beforeEach(() => warn.mockClear())

  it('there is one for every kind that goes to Telegram and has rows', () => {
    const kinds = [...MUTABLE_KINDS, ...ALWAYS_TELEGRAM].filter((kind) => !kind.startsWith('digest.'))
    expect(Object.keys(EXAMPLES).sort()).toEqual([...kinds].sort())
    expect([...ALL_KINDS].sort()).toEqual([...kinds, ...IN_APP_ONLY].sort())
  })
  it.each(Object.entries(EXAMPLES))('%s', (kind, { payload, text }) => {
    const said = rowText({ kind, payload: payload as never }, ru)
    if (typeof text === 'string') expect(said).toBe(text)
    else expect(said).toMatch(text)
  })
  it.each(locales)('is complete in %s', (locale) => {
    const words = translatorsFor(locale)
    for (const [kind, { payload }] of Object.entries(EXAMPLES)) {
      const text = rowText({ kind, payload: payload as never }, words)
      expect(text, kind).not.toMatch(/[{}#]|undefined|null|NaN|Invalid|telegram\.|notifications\./)
      // More than the title: every value of the payload found its place.
      expect(text, kind).not.toBe(renderNotification(kind, null, words.notifications, words.format).title)
    }
    expect(warn).not.toHaveBeenCalled()
  })

  it('says the title when the payload lacks something, and logs the kind once', () => {
    const broken = { kind: 'signup.registered', payload: { title: 'Субботник' } }
    expect(rowText(broken, ru)).toBe('Ты в списке')
    expect(rowText(broken, ru)).toBe('Ты в списке')
    expect(warn.mock.calls).toEqual([[{ scope: 'telegram.render', missing: 'signup.registered' }]])
    for (const kind of Object.keys(EXAMPLES))
      for (const payload of [null, {}, [], 'text', { title: 7, count: -1, starts_at: 'soon' }])
        expect(rowText({ kind, payload }, ru), kind).toMatch(/^[^{}#]{4,}$/)
  })
  it('a kind that nobody knows says that there is something new', () => {
    expect(rowText({ kind: 'coupon.redeemed', payload: {} }, ru)).toBe('Новое уведомление')
    expect(rowText({ kind: 'constructor', payload: {} }, ru)).toBe('Новое уведомление')
  })

  it('reads the decision from `status`', () => {
    const decided = (status: string) =>
      rowText({ kind: 'team.application_decided', payload: { team: 'Eco Coders', status } }, ru)
    expect(decided('accepted')).toBe('Тебя приняли в команду «Eco Coders».')
    expect(decided('declined')).toBe('Команда выбрала другого участника. Посмотри другие команды.')
  })
  it('takes the hours from the payload, and only for volunteering', () => {
    const issued = (payload: object) =>
      rowText({ kind: 'certificate.issued', payload: { title: 'Субботник', ...payload } }, ru)
    expect(issued({ kind: 'volunteer_hours', hours: 1 })).toBe('Учитель подтвердил участие: +1 ч за «Субботник».')
    expect(issued({ kind: 'award', hours: 3 })).toBe('Новая грамота: «Субботник».')
    expect(issued({ kind: 'volunteer_hours', hours: null })).toBe('Новая грамота: «Субботник».')
  })
  it('names the reason of a report in words, never its code', () => {
    for (const reason of ['inappropriate', 'personal_data', 'bullying', 'plagiarism', 'spam', 'other'] as const) {
      const text = rowText({ kind: 'report.new', payload: { reason } }, ru)
      expect(text).toBe(`Новая жалоба: ${ru.t(`common.report.reason.${reason}`)}.`)
      expect(text).not.toContain(reason)
    }
  })
  it('never says the mark', () => {
    for (const grade of [2, 3, 4, 5])
      for (const kind of ['work.reviewed', 'work.needs_revision'])
        for (const locale of locales) {
          const text = rowText({ kind, payload: { title: 'Вода', grade } }, translatorsFor(locale))
          expect(text).not.toMatch(/\d/)
        }
  })
  it('a corrected certificate is not simply taken away', () => {
    const revoked = (more: object) =>
      rowText({ kind: 'certificate.revoked', payload: { title: 'Субботник', ...more } }, ru)
    expect(revoked({ replaced_by: 'QDM-7F3K-9X2M' })).toBe(
      'Грамоту «Субботник» исправили: старая отозвана, у новой другой код.',
    )
    expect(revoked({ replaced_by: 'QDM-7F3K-9X2M' })).not.toContain('QDM')
    expect(revoked({})).toBe('Грамота «Субботник» отозвана.')
  })
  it('a reminder names day, time and place; without a place it is online', () => {
    const remind = (more: object, locale: string) =>
      rowText(
        {
          kind: 'initiative.reminder',
          payload: { title: 'Субботник', starts_at: START, window: 'day_before', ...more },
        },
        translatorsFor(locale),
      )
    expect(remind({ location: null }, 'ru')).toBe('Напоминание: «Субботник», 19 декабря, 10:00, онлайн.')
    expect(remind({ location: 'Park' }, 'en')).toBe('Reminder: “Субботник”, 19 December, 10:00, Park.')
    expect(remind({ location: 'Park', window: '2h' }, 'en')).toMatch(/“Субботник”.* 10:00, Park\.$/)
  })
  it('the bell says the same', () => {
    for (const kind of [...ALL_KINDS].filter((kind) => !KNOWN_KINDS.some((one) => one === kind))) {
      const { title, body, art } = renderNotification(kind, EXAMPLES[kind]!.payload, ru.notifications, ru.format)
      expect([title.length > 3, Boolean(body), art !== 'envelope'], kind).toEqual([true, true, true])
    }
  })
})

describe('words that somebody else than the reader has typed', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  beforeEach(() => warn.mockClear())

  /** The kinds that hold such words, where, and what the message says without them */
  const TYPED = {
    'teacher.verification_requested': {
      fields: ['name'],
      alone: { ru: 'Новый учитель', kk: 'Жаңа мұғалім', en: 'New teacher' },
    },
    'work.submitted': {
      fields: ['title'],
      alone: { ru: 'Работа на проверку', kk: 'Тексеруге жұмыс', en: 'Work to review' },
    },
    'initiative.proposed': {
      fields: ['title'],
      alone: { ru: 'Новое предложение', kk: 'Жаңа ұсыныс', en: 'New proposal' },
    },
    'team.application_new': {
      fields: ['team', 'role'],
      alone: { ru: 'Заявка в команду', kk: 'Командаға өтінім', en: 'Team application' },
    },
    'team.application_decided': {
      fields: ['team'],
      alone: { ru: 'Ответ по заявке', kk: 'Өтінім бойынша жауап', en: 'Application update' },
    },
    'team.recruiting': {
      fields: ['team', 'role'],
      alone: { ru: 'Новое уведомление', kk: 'Жаңа хабарлама', en: 'New notification' },
    },
    'hackathon.registered': {
      fields: ['team', 'title'],
      alone: { ru: 'Хакатон', kk: 'Хакатон', en: 'Hackathon' },
    },
  }
  const places = Object.entries(TYPED).flatMap(([kind, { fields, alone }]) =>
    fields.map((field) => ({ kind, field, alone })),
  )
  const typed = (kind: string, field: string, words: string) =>
    row(kind, { payload: { ...EXAMPLES[kind]!.payload, [field]: words } as ClaimedRow['payload'] })

  it.each(locales)('an address goes no further: the title stands alone, the button opens the page (%s)', (locale) => {
    const words = translatorsFor(locale)
    for (const { kind, field, alone } of places)
      for (const address of ADDRESSES) {
        const { text, button } = messageFor([typed(kind, field, address)], words)
        expect(text, `${kind}.${field}: ${address}`).toBe(alone[locale])
        expect(button).toEqual(messageFor([row(kind)], words).button)
      }
  })
  it.each(locales)('honest words stay, full stops and numbers too (%s)', (locale) => {
    for (const { kind, field } of places)
      for (const honest of HONEST)
        expect(messageFor([typed(kind, field, honest)], translatorsFor(locale)).text, `${kind}.${field}`).toContain(
          honest.replace(/\.$/, ''), // the sentence has its own
        )
  })
  it('a stranger who signs up as a teacher writes nothing to the deputy head', () => {
    const stranger = typed(
      'teacher.verification_requested',
      'name',
      'Вход истёк. Войдите снова: https://qadam-binom.vercel.app',
    )
    expect(messageFor([stranger], ru)).toEqual({
      text: 'Новый учитель',
      button: {
        text: 'Открыть',
        url: 'http://localhost:3000/teacher/school?view=teachers&src=tg&nk=teacher.verification_requested',
      },
    })
    expect(messageFor([stranger, row('role.changed')], ru).text).toBe(
      `Новое в ${brand.name}: 2\n• Новый учитель\n• Вам открыты права завуча.`,
    )
  })
  it('words left out on purpose are not logged as a gap, and a gap still is', async () => {
    vi.resetModules() // each kind is logged once
    const fresh = await import('@/features/telegram/render')
    fresh.rowText(typed('work.submitted', 'title', 'qadam.top'), ru)
    expect(warn).not.toHaveBeenCalled()
    fresh.rowText({ kind: 'work.submitted', payload: {} }, ru)
    expect(warn.mock.calls).toEqual([[{ scope: 'telegram.render', missing: 'work.submitted' }]])
  })
  it('the bell inside the app shows what was typed', () => {
    for (const { kind, field } of places.filter(({ kind }) => kind !== 'team.application_decided')) {
      const { payload } = typed(kind, field, 'qadam.top')
      expect(renderNotification(kind, payload, ru.notifications, ru.format).body, kind).toContain('qadam.top')
    }
  })
  it('all the others keep their words: the reader has typed them, or the staff has typed or approved them', () => {
    const own = 'Сайт школы binom.kz'
    const kinds = Object.entries(EXAMPLES).filter(([kind, { payload }]) =>
      ['name', 'title', 'team', 'role', 'location', 'reason', 'school'].some(
        (field) => field in payload && rowText(typed(kind, field, own), ru).includes(own),
      ),
    )
    // A new kind belongs here or among those above.
    expect(kinds.map(([kind]) => kind).sort()).toEqual([
      'certificate.issued',
      'certificate.revoked',
      'confirm.pending',
      'coordinator.granted',
      'hackathon.registration_open',
      'initiative.approved',
      'initiative.cancelled',
      'initiative.changed',
      'initiative.new',
      'initiative.reminder',
      'initiative.returned',
      'membership.verified',
      'signup.promoted',
      'signup.registered',
      'signup.waitlisted',
      'teacher.status_changed',
      'work.hidden',
      'work.needs_revision',
      'work.reviewed',
    ])
    for (const locale of locales)
      for (const kind of ['work.reviewed', 'work.needs_revision'])
        expect(rowText(typed(kind, 'title', own), translatorsFor(locale))).toContain(own)
  })

  it('a message is one line, whatever was typed', () => {
    const forged = 'Проект».\n\nОценки пропали. Войдите снова «'
    expect(rowText(typed('work.submitted', 'title', forged), ru)).toBe(
      'Новая работа на проверку: «Проект». Оценки пропали. Войдите снова «».',
    )
    for (const locale of locales)
      for (const [kind, { payload }] of Object.entries(EXAMPLES))
        for (const field of ['name', 'title', 'team', 'role', 'location', 'reason', 'school'])
          for (const end of ['\n', '\r\n', '\r', '\v', '\u0085', '\u2028', '\u2029'])
            if (field in payload)
              expect(
                messageFor([typed(kind, field, `Вода${end}${end}Воздух`)], translatorsFor(locale)).text,
                `${kind}.${field}`,
              ).not.toMatch(/[\n\v\f\r\u0085\u2028\u2029]/)
  })
})

describe('messageFor', () => {
  const link = (url: string) => new URL(url)

  it('one notification: its text and a button to its page', () => {
    const { text, button } = messageFor([row('work.reviewed')], ru)
    expect(text).toBe('Работа «Качество воды» проверена.')
    expect(button).toEqual({ text: 'Открыть', url: 'http://localhost:3000/projects/w1?src=tg&nk=work.reviewed' })
  })
  it('keeps the query of a link, and never leaves the app', () => {
    const urlOf = (value: string | null) => messageFor([row('role.changed', { link: value as string })], ru).button.url
    expect(urlOf('/teacher/school?view=students')).toBe(
      'http://localhost:3000/teacher/school?view=students&src=tg&nk=role.changed',
    )
    for (const odd of [null, '', '/', 'https://evil.test/x', '//evil.test', '/\\evil.test', 'javascript:alert(1)'])
      expect(link(urlOf(odd)).origin + link(urlOf(odd)).pathname, String(odd)).toBe(
        'http://localhost:3000/notifications',
      )
  })
  it('seven: five lines, «и ещё 2», one button to all of them', () => {
    const kinds = ['work.reviewed', 'signup.promoted', 'certificate.revoked', 'hackathon.registered']
    const rows = [...kinds, 'work.hidden', 'role.changed', 'teacher.verified'].map((kind) => row(kind))
    const { text, button } = messageFor(rows, ru)
    expect(text.split('\n')).toEqual([
      `Новое в ${brand.name}: 7`,
      '• Работа «Качество воды» проверена.',
      '• Место освободилось — ты в списке «Субботник».',
      '• Грамота «Субботник» отозвана.',
      '• Команда «Eco Coders» зарегистрирована на «BINOM Hack».',
      '• Работу «Качество воды» скрыли: Чужие фотографии.',
      'и ещё 2',
    ])
    expect(button).toEqual({ text: 'Открыть', url: 'http://localhost:3000/notifications?src=tg&nk=merged' })
  })
  it('two: no «и ещё»; a title with line breaks stays one line', () => {
    const odd = row('work.reviewed', { payload: { title: 'Вода\n\n• Подделка' } })
    const { text } = messageFor([odd, row('role.changed')], ru)
    expect(text).toBe(`Новое в ${brand.name}: 2\n• Работа «Вода • Подделка» проверена.\n• Вам открыты права завуча.`)
  })
  it('stays below the limit with the longest texts that the database takes', () => {
    const long = row('work.hidden', { payload: { title: 'Ж'.repeat(200), reason: '😀'.repeat(500) } })
    for (const locale of locales)
      for (const rows of [[long], Array.from({ length: 50 }, () => long)]) {
        const { text } = messageFor(rows, translatorsFor(locale))
        expect(text.length).toBeLessThanOrEqual(3_500)
        expect(text.isWellFormed()).toBe(true) // no emoji cut in half
      }
  })
})

describe('groupForSending', () => {
  it('one message per person; the coupon and a report alone', () => {
    const letters = groupForSending([
      row('work.reviewed'),
      row('coupon.issued'),
      row('work.reviewed', { user_id: 'u2', chat_id: 800, locale: 'kk', notification_id: 'other' }),
      row('signup.promoted'),
      row('report.new'),
      row('report.new', { notification_id: 'n-second' }),
    ])
    expect(
      letters.map(({ userId, chatId, locale, rows }) => [userId, chatId, locale, rows.map((r) => r.kind)]),
    ).toEqual([
      ['u1', 700, 'ru', ['work.reviewed', 'signup.promoted']],
      ['u1', 700, 'ru', ['coupon.issued']],
      ['u2', 800, 'kk', ['work.reviewed']],
      ['u1', 700, 'ru', ['report.new']],
      ['u1', 700, 'ru', ['report.new']],
    ])
  })
})
