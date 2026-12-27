import { inflateRawSync } from 'node:zlib'

// A reader for the spreadsheets of the tests: it knows the zip format and as much of the XML as the cells need. A program for
// spreadsheets sees the same: the kind of a cell stands in the file, not in our code.

/** The files in a zip, found through the directory at its end */
export function unzip(bytes: Uint8Array): Map<string, string> {
  const zip = Buffer.from(bytes)
  const end = zip.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'))
  const files = new Map<string, string>()
  let at = zip.readUInt32LE(end + 16)
  for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
    const [packed, size, start] = [
      zip.readUInt16LE(at + 10) === 8,
      zip.readUInt32LE(at + 20),
      zip.readUInt32LE(at + 42),
    ]
    const [name, extra, comment] = [28, 30, 32].map((field) => zip.readUInt16LE(at + field)) as [number, number, number]
    const from = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28)
    const data = zip.subarray(from, from + size)
    files.set(zip.toString('utf8', at + 46, at + 46 + name), (packed ? inflateRawSync(data) : data).toString('utf8'))
    at += 46 + name + extra + comment
  }
  return files
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const plain = (xml: string) =>
  xml.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) =>
    name ? (ENTITIES[name] ?? all) : String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16)),
  )
const attribute = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1]

export type Cell = string | number | null
export type Sheet = {
  name: string
  rows: Cell[][]
  /** `A2` → its format, e.g. `dd.mm.yyyy` */ formats: Map<string, string>
  formulas: number
}

/** Every sheet with its cells; a date is the number of days since 30 December 1899, as in the file */
export function readXlsx(bytes: Uint8Array): Sheet[] {
  const files = unzip(bytes)
  const xml = (path: string) => files.get(path) ?? ''
  const strings = [...xml('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(([, si]) =>
    plain([...si!.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(([, text]) => text).join('')),
  )
  const styles = xml('xl/styles.xml')
  const formats = new Map(
    [...styles.matchAll(/<numFmt [^>]*>/g)].map(([tag]) => [
      attribute(tag, 'numFmtId'),
      plain(attribute(tag, 'formatCode')!),
    ]),
  )
  const cellStyles = [.../<cellXfs[\s\S]*?<\/cellXfs>/.exec(styles)![0].matchAll(/<xf [^>]*>/g)].map(([tag]) =>
    attribute(tag, 'numFmtId') === '49' ? '@' : (formats.get(attribute(tag, 'numFmtId')) ?? ''),
  )
  return [...xml('xl/workbook.xml').matchAll(/<sheet [^>]*>/g)].map(([tag], i) => {
    const sheet = xml(`xl/worksheets/sheet${i + 1}.xml`)
    const cellFormats = new Map<string, string>()
    const rows = [...sheet.matchAll(/<row [^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].map(([, row = '']) => {
      const cells: Cell[] = []
      for (const [, open, , value = ''] of row.matchAll(/<c ([^>]*?)(\/>|>([\s\S]*?)<\/c>)/g)) {
        const at = attribute(open!, 'r')!
        const column = [...at.replace(/\d/g, '')].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1
        const content = /<v>([\s\S]*?)<\/v>/.exec(value)?.[1]
        while (cells.length < column) cells.push(null)
        cells[column] =
          content === undefined ? null : attribute(open!, 't') === 's' ? strings[Number(content)]! : Number(content)
        cellFormats.set(at, cellStyles[Number(attribute(open!, 's') ?? 0)]!)
      }
      return cells
    })
    return {
      name: plain(attribute(tag, 'name')!),
      rows,
      formats: cellFormats,
      formulas: [...sheet.matchAll(/<f[ >]/g)].length,
    }
  })
}
