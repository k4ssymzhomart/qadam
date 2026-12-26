// Codes are Latin: the Cyrillic letters that look the same are what a Russian or Kazakh keyboard types for them, and on the
// screen nobody can tell them apart. Pure: browser and server.
const LOOKALIKES: Record<string, string> = Object.fromEntries(
  [...'\u0410\u0412\u0415\u041a\u041c\u041d\u041e\u0420\u0421\u0422\u0423\u0425\u0406'].map((c, i) => [
    c,
    'ABEKMHOPCTYXI'[i]!,
  ]),
)

/** Upper case; a letter without a Latin twin stays as it is. */
export const latinLetters = (code: string): string =>
  code.toUpperCase().replace(/[\u0400-\u04ff]/g, (c) => LOOKALIKES[c] ?? c)
