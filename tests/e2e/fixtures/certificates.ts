// Certificates on their way from the school into the world (P7 §9.3), on the local stack only: issued by the real RPC, read
// as somebody reads the paper, and what the database and the Storage hold afterwards. The school and its people come from
// `moderation.ts` and go with it; a file has no owner in the database, so `dropCertificates` removes the kept ones itself.
import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import { randomInt } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFString } from 'pdf-lib'
import { prepareZXingModule, readBarcodes, ZXING_WASM_VERSION } from 'zxing-wasm/reader'
import type { Database } from '../../../src/lib/supabase/types'
import { addSignup, confirmList, createAction, type TestAction } from './actions'
import { dropCommittee, type Certificate } from './committee'
import { createPeople, type Member } from './moderation'
import { clientFor, service } from './users'

type Tables = Database['public']['Tables']

async function must<T>(answer: PromiseLike<PostgrestSingleResponse<T>>): Promise<T> {
  const { data, error } = await answer
  if (error) throw error
  return data
}

// The people -------------------------------------------------------------------------------------------------------

/** What stands under the name of the teacher on every certificate of a test */
export const STAFF_TITLE = 'учитель биологии'

const holders: string[] = []
/** A student who earns certificates, somebody from the same class, their teacher and the deputy head of their school */
export async function createHolder() {
  const { author: student, reader: classmate, ...staff } = await createPeople()
  holders.push(student.id)
  await must(service.from('profiles').update({ staff_title: STAFF_TITLE }).eq('id', staff.teacher.id))
  return { student, classmate, ...staff }
}

/** Another name in the documents of this person, as the school has it */
export async function rename(member: Member, firstName: string, lastName: string): Promise<Member> {
  const names = { first_name: firstName, last_name: lastName }
  await must(service.from('profile_private').update(names).eq('user_id', member.id))
  return { ...member, firstName, lastName }
}

/** What strangers read under the works of this person, unless a work says otherwise */
export const signAs = (member: Member, author_display_default: Database['public']['Enums']['author_display']) =>
  must(service.from('profile_private').update({ author_display_default }).eq('user_id', member.id))

/** The name of the school in the three languages; a school of a test has only a Russian one. */
export const nameSchool = (
  school: string,
  names: Pick<Tables['schools']['Update'], 'name_ru' | 'name_kk' | 'name_en'>,
) => must(service.from('schools').update(names).eq('id', school))

/** From now on this partner stands on every certificate of the school; its own row is only read. */
export async function printPartner(school: string, slug: string): Promise<string> {
  const partner = await must(service.from('partners').select('id, name_ru').eq('slug', slug).single())
  await must(service.from('school_partners').insert({ school_id: school, partner_id: partner.id }))
  return partner.name_ru
}

// The certificates -------------------------------------------------------------------------------------------------

export type Issued = Certificate & { action: TestAction; signup: string }

/** An action of the school is over and this teacher confirms its list: the hours, the certificate and the news of it */
export async function certify(
  student: Member,
  teacher: Member,
  { hours = 3, title }: { hours?: number; title?: string } = {},
): Promise<Issued> {
  const when = { startsIn: -hours - 2, hours }
  const action = await createAction({ school_id: student.school, teacher, ...when, ...(title && { title }) })
  const signup = await addSignup(action, student, 'attended')
  await confirmList(action)
  const row = await must(service.from('certificates').select('code, title').eq('signup_id', signup).single())
  return { ...row, action, signup }
}

/** «Выдать награду» of this teacher, past the form */
export async function giveAward(teacher: Member, student: Member, title: string): Promise<Certificate> {
  const client = await clientFor(teacher)
  return { title, code: await must(client.rpc('issue_award_certificate', { p_user_id: student.id, p_title: title })) }
}

/** Dates it back, or to this very moment. */
export const issuedAt = ({ code }: Certificate, moment: string) =>
  must(service.from('certificates').update({ issued_at: moment }).eq('code', code))
export const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

/** The letters and digits of a code: no I, L, O and U */
export const CODE_LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
/** Gives it a code in which people mistake two digits and a phone in Russian writes two of the letters. */
export async function recode({ code }: Certificate): Promise<string> {
  const rest = Array.from({ length: 4 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('')
  await must(
    service
      .from('certificates')
      .update({ code: `QDM-0H1K-${rest}` })
      .eq('code', code),
  )
  return `QDM-0H1K-${rest}`
}

/** How it stands now, for the school */
export const stateOf = ({ code }: Pick<Certificate, 'code'>) =>
  must(
    service
      .from('certificates')
      .select('status, title, hours, issued_by, revoked_at, revoked_by, revoke_reason, pdf_path')
      .eq('code', code)
      .single(),
  )

/** Everything this student has got, the oldest first */
export const certificatesOf = ({ id }: Pick<Member, 'id'>) =>
  must(
    service
      .from('certificates')
      .select('code, kind, status, title, hours, issued_by')
      .eq('recipient_id', id)
      .order('issued_at'),
  )

/** The hours in the account of this student, the oldest first */
export const bookedFor = ({ id }: Pick<Member, 'id'>) =>
  must(service.from('hours_ledger').select('hours, kind, note').eq('user_id', id).order('created_at'))

/** What the statistics know of this school */
export const countedFor = (school: string) =>
  must(service.from('analytics_events').select('event, props').eq('school_id', school).order('created_at'))

// The kept files ---------------------------------------------------------------------------------------------------

const kept = service.storage.from('certificates')
const folderOf = (student: Pick<Member, 'id'>, { code }: Pick<Certificate, 'code'>) => `${student.id}/${code}`

async function filesIn(folder: string): Promise<string[]> {
  const { data, error } = await kept.list(folder)
  if (error) throw error
  return data.map(({ name }) => name).sort()
}
/** The PDFs that the server has drawn and keeps: `ru.pdf` … */
export const keptPdfs = (student: Member, certificate: Pick<Certificate, 'code'>) =>
  filesIn(folderOf(student, certificate))

/** Puts another file in the place of a kept one: whoever is given this one has been given the kept one. */
export async function replaceKept(student: Member, certificate: Certificate, lang: string, bytes: Uint8Array) {
  const { error } = await kept.upload(`${folderOf(student, certificate)}/${lang}.pdf`, bytes, {
    upsert: true,
    contentType: 'application/pdf',
  })
  if (error) throw error
}

// The paper --------------------------------------------------------------------------------------------------------

/** Where its QR has to lead: the public address of the app, whatever address it was drawn at */
export const checkUrl = (code: string) =>
  new URL(`/verify/${code}`, process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').href

let reader: Promise<unknown> | undefined
/** The QR codes in a picture, read as a phone reads them */
export async function codesIn(picture: Uint8Array | ImageData): Promise<string[]> {
  reader ??= readFile(`public/vendor/zxing/${ZXING_WASM_VERSION}/zxing_reader.wasm`).then((file) =>
    prepareZXingModule({ overrides: { wasmBinary: new Uint8Array(file).buffer }, fireImmediately: true }),
  )
  await reader
  return (await readBarcodes(picture, { formats: ['QRCode'] })).map(({ text }) => text)
}

const textIn = (stream: unknown) =>
  stream instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1') : ''
/** What a font calls its letters: a PDF holds only their numbers, and this list lets people copy the text out of it. */
function lettersOf(font: PDFDict): Map<string, string> {
  const pairs = textIn(font.lookup(PDFName.of('ToUnicode'))).matchAll(/<([\dA-F]{4})> <([\dA-F]{4,})>/gi)
  return new Map(
    [...pairs].map(([, number, letter]) => [
      number!.toUpperCase(),
      Buffer.from(letter!, 'hex').swap16().toString('utf16le'),
    ]),
  )
}
/** Its pixels as they were drawn, three bytes each, with the fourth that a reader of pictures wants */
function pixelsOf(picture: PDFRawStream): ImageData {
  const [width, height] = ['Width', 'Height'].map((side) => Number(picture.dict.get(PDFName.of(side))))
  const colours = decodePDFRawStream(picture).decode()
  const data = new Uint8ClampedArray(width! * height! * 4).fill(255)
  for (let i = 0; i < width! * height!; i++) data.set(colours.subarray(i * 3, i * 3 + 3), i * 4)
  return { data, width: width!, height: height!, colorSpace: 'srgb' } as ImageData
}

/** A certificate as people have it in front of them: its words from top to bottom, and where its QR and its links lead */
export async function readPaper(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes)
  const { node } = doc.getPage(0)
  const { Font: fonts, XObject: pictures } = node.normalizedEntries()
  const contents = node.Contents()
  const content = contents instanceof PDFArray ? contents.asArray().map((ref) => doc.context.lookup(ref)) : [contents]

  let letters = new Map<string, string>()
  const words: string[] = []
  for (const [, font, line] of content
    .map(textIn)
    .join('\n')
    .matchAll(/\/(\S+) [\d.]+ Tf|<([\dA-F]+)> Tj/gi)) {
    if (font) letters = lettersOf(fonts.lookup(PDFName.of(font), PDFDict))
    if (line)
      words.push(
        line
          .match(/.{4}/g)!
          .map((number) => letters.get(number.toUpperCase()) ?? '\uFFFD')
          .join(''),
      )
  }
  const qr = pictures
    .values()
    .map((ref) => doc.context.lookup(ref))
    .find((one) => one instanceof PDFRawStream && Number(one.dict.get(PDFName.of('Width'))) === 440)
  const links = node.Annots()?.asArray() ?? []
  const { width, height } = doc.getPage(0).getSize()
  return {
    pages: doc.getPageCount(),
    size: [width, height],
    /** One text: where a line ends is a matter of its length */
    words: words.join(' '),
    qr: qr instanceof PDFRawStream ? (await codesIn(pixelsOf(qr)))[0] : undefined,
    links: links.map((ref) => {
      const link = doc.context.lookup(ref, PDFDict).lookup(PDFName.of('A'), PDFDict)
      return link.lookup(PDFName.of('URI'), PDFString).asString()
    }),
    /** What a program shows about the file */
    about: { title: doc.getTitle(), author: doc.getAuthor(), subject: doc.getSubject(), keywords: doc.getKeywords() },
  }
}

// Clean-up ---------------------------------------------------------------------------------------------------------

/** After each test: the kept files of its students, then the officers and the schools with everybody in them. */
export async function dropCertificates() {
  for (const id of holders.splice(0)) {
    const folders = await filesIn(id)
    const files = await Promise.all(
      folders.map(async (code) => (await filesIn(`${id}/${code}`)).map((name) => `${id}/${code}/${name}`)),
    )
    if (files.flat().length === 0) continue
    const { error } = await kept.remove(files.flat())
    if (error) throw error
  }
  await dropCommittee()
}
