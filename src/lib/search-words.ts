/** «Имя Фамилия», «Фамилия И.»: names are stored surname first, so a search matches word by word, in any order. */
export const searchWords = (query: string): string[] => query.split(/[\s.,]+/).filter(Boolean)
