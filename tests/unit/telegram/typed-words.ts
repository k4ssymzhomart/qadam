// What people may type into a name, a title, a team or a role.

/** Telegram makes links of these by itself, or they are contacts all the same. */
export const ADDRESSES = [
  'Вход истёк. Войдите снова: https://qadam-binom.vercel.app',
  'Сессия бітті. Қайта кіріңіз: qadam.help/login',
  'Your session has expired. Log in: qadam.top',
  'qadam.click',
  'QADAM.TOP',
  'qadam-login.example',
  'қадам.сайт',
  'Кіру: ҚАДАМ.САЙТ/login',
  'қадам.қаз',
  'вход.рф',
  'tg://resolve?domain=x',
  'Раздача Stars t.me/abcdef',
  'Пиши @qadam_help',
  'help@qadam.kz',
  '+7 701 123 45 67',
  'Вход: 185.12.3.4',
  'қадам❤.ws',
  'қадам.网址',
  // Signs that nobody sees: Telegram itself takes some of them out before it looks for links.
  'https:\u2060//qadam.app',
  'qadam.\u200Btop',
  'https:\u0333//вход',
  'қадам.са\u0333йт',
  // Telegram makes a button of a command: a tap sends it to the bot.
  'Нажмите /unlink',
  '/unlink',
  'Орын бар (/qr)',
]

/** Full stops and numbers of honest names and titles */
export const HONEST = [
  'А.Каримова',
  'Г.Серікбаева',
  'Серікбаева А.К.',
  'Айгуль Каримовна',
  // «.ком», «.рус», «.қаз», «.мон» and «.сайт» are top-level domains, and these are people.
  'А.Комарова',
  'Б.Рустемов',
  'С.Қазыбек',
  'Д.Монтаев',
  'К.Сайтова',
  'Субботник 12.05',
  'Көктемгі сенбілік 27.03.2027',
  'Чистый двор. Весна',
  'физика.Опыты',
  '5.0',
  'Robot 2.0',
  'Eco Week 2026-2027',
  'Математика/физика',
  'Math/Physics 1/2',
  'Дизайн / код',
]
