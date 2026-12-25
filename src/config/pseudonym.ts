// Words a pseudonym may not use (P2 §5.5): the product and staff roles, so nobody can pose as them, and common
// profanity. Matched against whole words (digits ignored), so «Мандарин» and "Badminton" stay allowed.
export const bannedWords: ReadonlySet<string> = new Set([
  ...['qadam', 'қадам', 'кадам', 'admin', 'administrator', 'moderator', 'teacher', 'support'],
  ...['админ', 'администратор', 'модератор', 'учитель', 'завуч', 'директор', 'әкімші', 'мұғалім'],
  ...['fuck', 'shit', 'bitch', 'cunt', 'dick', 'nigger', 'faggot', 'whore', 'slut'],
  ...['хуй', 'хуйня', 'пизда', 'пиздец', 'блядь', 'блять', 'сука', 'ебать', 'мудак', 'пидор', 'гандон', 'шлюха'],
  ...['сік', 'сиктир', 'сіктір', 'көт', 'қотақ', 'котак', 'амы', 'жәлеп', 'жалеп'],
])
