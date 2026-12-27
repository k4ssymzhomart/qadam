// Whole files by their outer form, without a picture in them: `data` stands where the pixels would be. For the tests of what
// the admin uploads for a partner (P7-S3).
const bytesOf = (text: string) => [...new TextEncoder().encode(text)]
const number = (value: number, length: number) =>
  Array.from({ length }, (_, i) => (value >> (8 * (length - 1 - i))) & 255)
const data = [1, 2, 3, 4, 5, 6, 7, 8]

const part = (type: string, content: number[]) => [
  ...number(content.length, 4),
  ...bytesOf(type),
  ...content,
  0,
  0,
  0,
  0,
]
export const png = (content = data) => [
  ...[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  ...part('IHDR', Array<number>(13).fill(0)),
  ...part('IDAT', content),
  ...part('IEND', []),
]

const segment = (marker: number, content: number[]) => [0xff, marker, ...number(content.length + 2, 2), ...content]
/** `header`: for what a photo carries besides, like a small picture of itself */
export const jpeg = (content = data, header: number[] = bytesOf('Exif')) => [
  ...[0xff, 0xd8],
  ...segment(0xe1, header),
  ...segment(0xda, [0, 0]),
  ...content,
  ...[0xff, 0xd9],
]
