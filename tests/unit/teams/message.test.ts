import { describe, expect, it } from 'vitest'
import { applicationMessageSchema, hasContacts } from '@/features/teams/message'
import { fieldErrors } from '@/features/works/field-errors'

describe('hasContacts', () => {
  it.each([
    'https://x.kz',
    'www.insta.com',
    't.me/abc',
    'insta.com',
    'a@b.kz',
    '+7 701 000 00 00',
    '8 (701) 000-00-00',
    '87010000000',
  ])('refuses «%s» (the list of the prompt)', (text) => {
    expect(hasContacts(text)).toBe(true)
  })

  it.each([
    'Пишите мне: test@example.com',
    'Мой ник @aru_dev',
    'Тг @aru',
    'Инста aru.k — это instagram.com/aru.k',
    'HTTPS://X.KZ',
    'INSTA.COM',
    'wa.me/77010000000',
    'youtu.be/abc',
    'dev.to/aru',
    'мой сайт: aru.dev',
    'aru.github.io',
    'школа.қаз',
    'вк.ком/aru',
    'т.ме/aru',
    'сайт (example.org)',
    'test @ example.com',
  ])('finds a link or a nick in «%s»', (text) => {
    expect(hasContacts(text)).toBe(true)
  })

  it.each([
    'Звони 87010000000',
    'тел.87010000000',
    '8-701-000-00-00',
    '8.701.000.00.00',
    '8 701 0000000',
    '8 701 00 00 000',
    '+77010000000',
    '+7(701)000-00-00',
    '7 701 000 00 00',
    '701 000 00 00',
    '7010000000',
    '701-000-0000',
    '+7 (7172) 00-00-00',
    '8 912 000 00 00',
    '+998 90 000 00 00',
    '+1 202 555 0100',
    '8\u00A0701\u00A0000\u00A000\u00A000',
    '+7\u200B701\u200B0000000',
    'Мне 15 лет, номер 8 701 000 00 00, пиши',
    'ИИН 000000000000',
  ])('finds a number in «%s»', (text) => {
    expect(hasContacts(text)).toBe(true)
  })

  it.each([
    '8 7 0 1 1 2 3 4 5 6 7',
    '8 701, 123 45 67',
    '8/701/123/45/67',
    '8*701*123*45*67',
    '8_701_123_45_67',
    '8,701,123,45,67',
    '870 123 45678',
    '870 112 34567',
    '87 011 234 567',
    '8 701 12 345 67',
    'пиши: +7 707 12 345 67',
  ])('finds a number that is grouped in its own way: «%s»', (text) => {
    expect(hasContacts(text)).toBe(true)
  })

  it.each(['t.me aru', 't .me/aru', 't. me/aru', 't,me/aru', 't me/aru', 'Т.МЕ/aru', 'пиши в t.me, ник aru'])(
    'finds the messenger in «%s»',
    (text) => {
      expect(hasContacts(text)).toBe(true)
    },
  )

  it.each(['Учусь в 9 классе, пишу на C++ и Python', 'Был на олимпиаде 2025'])(
    'accepts «%s» (the list of the prompt)',
    (text) => {
      expect(hasContacts(text)).toBe(false)
    },
  )

  it.each([
    'Рисую в Figma',
    'Пишу на Python 3.12 и C++17',
    'C++11 2025-2026',
    'Учебный год 2025/2026',
    'Свободен после 10:30, до 18.00',
    'Знаю node.js, React.js и Next.js 16.5.1',
    'Файлы main.py, index.html и data.csv',
    'Работал с ASP.NET, VB.Net и .NET',
    'Чат на socket.io, схемы в draw.io',
    'Средний балл 9.5, по физике 9.8/10',
    'IELTS 7.5 7.0 8.0 7.5 7.0',
    'Был на сборах 7.12.25 - 8.12.25',
    'Был на сборах 07.12.2025-08.12.2025',
    'Олимпиада 2025-12-20 10:00',
    'Люблю физику.Пишу код',
    'I like robotics.By the way, I am in grade 9',
    'I made a game.It is about math.So I can help',
    'Умею всё: монтаж, звук и т.д./и т.п.',
    'Число π = 3.1415926535897',
    'Участвовал в 7, 8, 9, 10 и 11 классе',
    'Классы 7 8 9 10 11',
    'Собрали 700 000 тг, участвовало 1 200 000 человек',
    '1-е место, 2-е место, 3-е место',
    'Дата 12.12.2026, время 10:30, кабинет 305',
    'Есть e-mail рассылка, веду @ чат', // a lonely sign says nothing
    'Мои оценки: 8 7 9 10 8 9 7 10 9',
    'Средние баллы: 8.7, 9.1, 7.8, 8.8, 9.5, 9.0',
    'Оценки 8/7/9/8/9/10, пишу отчёты',
    'Кабинет 705, 10:00, 120 человек',
    'Қай топ: Т, ме?',
    'Был в t, me и других словах не силён',
    'Мен 9-сыныпта оқимын, 2025 жылы жүлде алдым',
    '',
  ])('leaves «%s» alone', (text) => {
    expect(hasContacts(text)).toBe(false)
  })
})

describe('applicationMessageSchema', () => {
  const key = (text: string) => {
    const result = applicationMessageSchema.safeParse(text)
    return result.success ? null : fieldErrors(result.error)['']?.key
  }

  it('tidies the message; an empty one means no message', () => {
    expect(applicationMessageSchema.parse('  Рисую в Figma \n')).toBe('Рисую в Figma')
    expect(applicationMessageSchema.parse('Рисую.\nУчусь в 9 классе.')).toBe('Рисую.\nУчусь в 9 классе.')
    expect(applicationMessageSchema.parse(' \n ')).toBeNull()
  })

  it('has 300 characters', () => {
    expect(key('я'.repeat(300))).toBeNull()
    expect(key(`${'я'.repeat(300)}   `)).toBeNull()
    expect(key('я'.repeat(301))).toBe('teams.messageTooLong')
  })

  it('looks at the length first: a text of any size is answered at once', () => {
    const start = performance.now()
    expect(key('я'.repeat(200_000))).toBe('teams.messageTooLong')
    expect(performance.now() - start).toBeLessThan(500)
  })

  it('asks for a message without contacts', () => {
    expect(key('Пишите мне: test@example.com')).toBe('teams.noContacts')
  })
})
