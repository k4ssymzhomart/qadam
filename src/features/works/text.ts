// What people type or paste into the forms of works, teams, hackathons and reports, before it is checked and stored: only
// what others will see counts. Pure: browser and server.

/** Marks nobody sees: they make an «empty» title pass, or turn a line around. The joiners inside emoji stay. */
const INVISIBLE = /(?![\n\t])[\p{Cc}\u200B\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/gu

/** A text with paragraphs: a description, a message */
export const tidyText = (text: string): string =>
  text
    .normalize('NFC')
    .replace(/\r\n?|[\v\f\u2028\u2029]/g, '\n') // Word and PowerPoint copy their line breaks like that
    .replace(INVISIBLE, '')
    .trim()

/** One line: a title, a name, a tag */
export const tidyLine = (text: string): string => tidyText(text).replace(/\s+/g, ' ')

/** What a font leaves out: fillers, joiners, direction marks; and the empty Braille cell */
const BLANK = /[\p{Default_Ignorable_Code_Point}\u2800]/gu
/**
 * An emoji is one character for the database and two for the counter of a field: this holds for both. For the minimum only
 * what can be seen counts.
 */
export const fits = (text: string, min: number, max: number): boolean =>
  text.length <= max && [...text.replace(BLANK, '').trim()].length >= min
