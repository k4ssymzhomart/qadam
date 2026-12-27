// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { sendStudentDigests, staffDigest, studentDigest, type NewsRow, type StudentWeek } from '@/features/jobs/digest'
import { translatorsFor } from '@/features/notifications/translators'
import { ADDRESSES, HONEST } from '../telegram/typed-words'

const words = { ru: translatorsFor('ru'), kk: translatorsFor('kk'), en: translatorsFor('en') }
const quiet: StudentWeek = { actions: 0, certificates: 0, news: [], places: [] }
const news = (kind: string, payload: unknown, link: string): NewsRow => ({ kind, payload, link })
const reviewed = (id: string, title = id) => news('work.reviewed', { work_id: id, title }, `/projects/${id}`)
const lines = (week: Partial<StudentWeek>, locale: keyof typeof words = 'ru') =>
  studentDigest({ ...quiet, ...week }, words[locale])?.text.split('\n') ?? null

describe('the digest of a student', () => {
  it('is not written when nothing is new', () => {
    expect(lines({})).toBeNull()
  })

  it('says what docs/01 §9.4 shows, in the language of the reader', () => {
    const week = { actions: 3, news: [reviewed('w', 'Микропластик')], places: [{ team: 'EcoBot', role: 'designer' }] }
    expect(lines(week)).toEqual([
      'На этой неделе в Qadam:',
      '• 3 новые акции для тебя',
      '• Работа «Микропластик» проверена',
      '• В команду «EcoBot» нужен дизайнер',
    ])
    expect(lines(week, 'kk')).toHaveLength(4)
    expect(lines(week, 'en')![1]).toBe('• 3 new actions for you')
  })

  it('has five lines at most, and room for a team in a busy week', () => {
    const week = {
      actions: 1,
      news: ['a', 'b', 'c', 'd'].map((id) => reviewed(id)),
      places: ['X', 'Y', 'Z'].map((team) => ({ team, role: 'editor' })),
    }
    expect(lines(week)!.slice(1)).toEqual([
      '• 1 новая акция для тебя',
      '• Работа «a» проверена',
      '• Работа «b» проверена',
      '• Работа «c» проверена',
      '• В команду «X» нужен монтажёр',
    ])
  })

  it('knows the last word about a work, and counts certificates in one line', () => {
    const rows = [
      reviewed('w', 'Микропластик'),
      news('work.needs_revision', { title: 'Микропластик' }, '/projects/w'), // the day before
      news('team.application_decided', { team: 'EcoBot', status: 'accepted' }, '/teams/e'),
      news('team.application_decided', { team: 'Чайка', status: 'declined' }, '/teams/c'),
    ]
    expect(lines({ certificates: 2, news: rows })!.slice(1)).toEqual([
      '• Новые грамоты: 2',
      '• Работа «Микропластик» проверена',
      '• Ты в команде «EcoBot»',
    ])
  })

  it('leaves out what it cannot name, and a refusal', () => {
    const rows = [
      news('work.reviewed', null, '/projects/w'),
      news('team.application_decided', { team: 'Чайка', status: 'declined' }, '/teams/c'),
    ]
    expect(lines({ news: rows })).toBeNull()
  })

  describe.each(['ru', 'kk', 'en'] as const)('what other students have typed (%s)', (locale) => {
    const accepted = (team: string) => news('team.application_decided', { team, status: 'accepted' }, `/teams/${team}`)

    it('a team or a role with an address is not named, and takes no room', () => {
      const ecoBot = { team: 'EcoBot', role: 'designer' }
      const named = lines({ news: [accepted('Чайка')], places: [ecoBot] }, locale)
      expect(named).toHaveLength(3)
      for (const address of ADDRESSES) {
        const bad = [
          { team: address, role: 'designer' },
          { team: 'Чайка', role: address },
        ]
        const week = { news: [accepted(address), accepted('Чайка')], places: [...bad, ...bad, ...bad, ecoBot] }
        expect(lines(week, locale), address).toEqual(named)
        expect(lines({ news: [accepted(address)], places: bad }, locale), address).toBeNull()
      }
    })

    it('honest words stay, full stops and numbers too', () => {
      for (const honest of HONEST) {
        const week = {
          news: [accepted(honest)],
          places: [
            { team: honest, role: 'designer' },
            { team: 'EcoBot', role: honest },
          ],
        }
        expect(lines(week, locale)!.filter((line) => line.includes(honest))).toHaveLength(3)
      }
    })

    it('the reader’s own title stays, with an address too', () => {
      const title = 'Сайт школы binom.kz'
      const rows = [reviewed('w', title), news('work.needs_revision', { title }, '/projects/v')]
      expect(lines({ news: rows }, locale)!.filter((line) => line.includes(title))).toHaveLength(2)
    })

    it('every line is one line', () => {
      const forged = 'Вода»\n\n\u2028• Новое\r\u0085'
      const week = {
        news: [reviewed('w', forged), accepted(forged)],
        places: [
          { team: forged, role: 'designer' },
          { team: 'EcoBot', role: forged },
        ],
      }
      const said = lines(week, locale)!
      expect(said).toHaveLength(5)
      for (const line of said.slice(1)) {
        expect(line).toContain('Вода» • Новое ')
        expect(line).not.toMatch(/[\v\f\r\u0085\u2028\u2029]/)
      }
    })
  })

  it('opens Home', () => {
    const { button } = studentDigest({ ...quiet, actions: 1 }, words.ru)!
    expect(button.text).toBe('Открыть Qadam')
    expect(new URL(button.url).pathname + new URL(button.url).search).toBe('/home?src=tg&nk=digest.weekly')
  })
})

describe('the digest of the staff', () => {
  it('has the two numbers, and is not written for two zeros', () => {
    const { text, button } = staffDigest({ reviews: 4, lists: 1 }, words.ru)!
    expect(text).toBe('На проверке: 4 · Списки ждут подтверждения: 1')
    expect(new URL(button.url).pathname + new URL(button.url).search).toBe('/teacher?src=tg&nk=digest.teacher')
    expect(staffDigest({ reviews: 0, lists: 1 }, words.ru)).not.toBeNull()
    expect(staffDigest({ reviews: 0, lists: 0 }, words.ru)).toBeNull()
  })
})

// The whole way ------------------------------------------------------------------------------------------------

const facts = vi.hoisted(() => ({
  rows: {} as Record<string, unknown[]>,
  claimed: [] as string[],
  readers: [] as unknown[],
}))
vi.mock('@/features/reviews/every-row', () => ({ everyRow: async (scope: string) => facts.rows[scope] ?? [] }))
vi.mock('@/features/jobs/recruiting', async (original) => ({
  ...(await original<typeof import('@/features/jobs/recruiting')>()),
  readCalls: async () => facts.rows.calls ?? [],
}))
vi.mock('@/features/jobs/batched', async (original) => ({
  ...(await original<typeof import('@/features/jobs/batched')>()),
  readPending: async () => facts.rows.pending ?? [],
  claimRows: async (_: unknown, rows: { id: string }[]) => (facts.claimed.push(...rows.map(({ id }) => id)), []),
}))
vi.mock('@/features/jobs/readers', async (original) => ({
  ...(await original<typeof import('@/features/jobs/readers')>()),
  readReaders: async () => facts.readers,
}))

const now = new Date('2026-12-27T13:00:00Z')
const student = (id: string, more = {}) => ({
  id,
  chatId: Number(id.length),
  role: 'student',
  locale: 'ru',
  schoolId: 'binom',
  isMember: true,
  grade: 10,
  interests: ['ecology'],
  skills: ['Figma'],
  prefs: {},
  ...more,
})
const action = (id: string, more = {}) => ({
  id,
  school_id: 'binom',
  category: 'ecology',
  status: 'published',
  starts_at: '2026-12-30T05:00:00Z',
  ends_at: '2026-12-30T07:00:00Z',
  signup_deadline: null,
  capacity: null,
  registered_count: 0,
  waitlist_enabled: true,
  grade_min: null,
  grade_max: null,
  ...more,
})

describe('who gets it', () => {
  const sent: [number, string][] = []
  const api = { sendMessage: async (chat: number, text: string) => void sent.push([chat, text]) }
  const job = () => ({ db: {} as never, api: api as never, now, digested: new Set<string>() })
  beforeEach(() => {
    sent.length = 0
    facts.claimed = []
    facts.rows = {}
  })

  it('counts only the actions that Home would show', async () => {
    facts.readers = [student('dana')]
    facts.rows = {
      'open.actions': [
        action('open'),
        action('waitlist', { capacity: 5, registered_count: 5 }),
        action('full', { capacity: 5, registered_count: 5, waitlist_enabled: false }),
        action('other interest', { category: 'sport' }),
        action('other school', { school_id: 'lyceum' }),
        action('older grades', { grade_min: 11 }),
        action('closed', { signup_deadline: '2026-12-27T12:59:00Z' }),
        action('joined'),
      ],
      'open.signups': [{ user_id: 'dana', initiative_id: 'joined' }],
    }
    expect(await sendStudentDigests(job())).toBe(1)
    expect(sent).toEqual([[4, 'На этой неделе в Qadam:\n• 2 новые акции для тебя']])
  })

  it('leaves out who has switched it off, and those for whom nothing is new', async () => {
    facts.readers = [
      student('off', { prefs: { telegram_muted: ['digest.weekly'] } }),
      student('silent', { prefs: { telegram: false } }),
      student('bored', { interests: [], skills: [] }),
      student('teacher', { role: 'teacher' }),
      student('dana'),
    ]
    facts.rows = { 'open.actions': [action('open')] }
    expect(await sendStudentDigests(job())).toBe(1)
    expect(sent.map(([chat]) => chat)).toEqual([4])
  })

  // One that was revoked again is no news; one that was corrected is one certificate, though there were two messages.
  it('counts the certificates that are valid, and names a team only to who is still in it', async () => {
    facts.readers = [student('dana'), student('timur')]
    const accepted = (user_id: string, team: string) => ({
      user_id,
      ...news('team.application_decided', { team, status: 'accepted' }, `/teams/${team}`),
    })
    const told = { kind: 'certificate.issued', payload: { title: 'Уборка' }, link: '/me/certificates' }
    facts.rows = {
      'digest.certificates': [{ recipient_id: 'dana' }],
      'digest.members': [{ team_id: 'EcoBot', user_id: 'dana' }],
      'digest.news': [
        accepted('dana', 'EcoBot'),
        accepted('dana', 'Чайка'),
        accepted('timur', 'EcoBot'),
        ...['dana', 'dana', 'timur'].map((user_id) => ({ user_id, ...told })),
      ],
    }
    expect(await sendStudentDigests(job())).toBe(1)
    expect(sent).toEqual([[4, 'На этой неделе в Qadam:\n• Новые грамоты: 1\n• Ты в команде «EcoBot»']])
  })

  it('names teams to confirmed students only, and never their own', async () => {
    facts.readers = [student('dana'), student('unconfirmed', { isMember: false })]
    const call = { schoolId: 'binom', titles: ['developer', 'designer'] }
    facts.rows = {
      calls: [
        { ...call, id: 'new', name: 'EcoBot', involved: new Set() },
        { ...call, id: 'own', name: 'Чайка', involved: new Set(['dana']) },
      ],
    }
    await sendStudentDigests(job())
    expect(sent).toEqual([[4, 'На этой неделе в Qadam:\n• В команду «EcoBot» нужен дизайнер']])
  })

  it('passes on no address that the name of a team holds', async () => {
    facts.readers = [student('dana')]
    const call = { schoolId: 'binom', titles: ['designer'], involved: new Set() }
    facts.rows = {
      calls: [
        { ...call, id: 'forged', name: 'Вход истёк. Войдите снова: qadam.top' },
        { ...call, id: 'honest', name: 'EcoBot' },
      ],
    }
    await sendStudentDigests(job())
    expect(sent).toEqual([[4, 'На этой неделе в Qadam:\n• В команду «EcoBot» нужен дизайнер']])
  })

  it('takes tonight’s «Для тебя» along, and only that of its reader', async () => {
    facts.readers = [student('dana'), student('bored', { interests: [], skills: [] })]
    facts.rows = {
      'open.actions': [action('open')],
      pending: [
        { id: 'row-1', user_id: 'dana' },
        { id: 'row-2', user_id: 'bored' },
      ],
    }
    await sendStudentDigests(job())
    expect(facts.claimed).toEqual(['row-1'])
  })

  it('is not written twice when the task is tried again', async () => {
    facts.readers = [student('dana'), student('timur')]
    facts.rows = { 'open.actions': [action('open')] }
    const tick = job()
    tick.digested.add('dana')
    expect(await sendStudentDigests(tick)).toBe(1)
    expect(await sendStudentDigests(tick)).toBe(0)
    expect(sent.map(([chat]) => chat)).toEqual([5])
  })
})
