// What a certificate keeps of the day it was issued (`certificates.snapshot`), in the reader's language. `verify_certificate`
// answers with the same parts, so the holder and whoever checks the code read one and the same (P7-S1, P7-S2).
import 'server-only'
import type { Locale } from '@/i18n/locales'
import type { createClient } from '@/lib/supabase/server'
import type { Json } from '@/lib/supabase/types'
import type { CertificatePartner } from './types'

type Fields = { [name: string]: Json | undefined }
const isFields = (value: Json | undefined): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
export const fieldsOf = (value: Json | undefined): Fields => (isFields(value) ? value : {})
export const words = (value: Json | undefined): string => (typeof value === 'string' ? value.trim() : '')

/** `private.issue_certificate` writes «ru, kk, en» for the school and «name_ru, …» for a partner; Russian is always there. */
const nameIn = (names: Json | undefined, prefix: '' | 'name_', locale: Locale) =>
  words(fieldsOf(names)[`${prefix}${locale}`]) || words(fieldsOf(names)[`${prefix}ru`])
export const schoolIn = (school: Json | undefined, locale: Locale) => nameIn(school, '', locale)

type Files = Pick<Awaited<ReturnType<typeof createClient>>, 'storage'>
/** The partners with a name. The school stands among them when it has a seal of its own. */
export const partnersIn = ({ storage }: Files, partners: Json | undefined, locale: Locale): CertificatePartner[] =>
  (Array.isArray(partners) ? partners : [])
    .map((partner) => {
      const path = words(fieldsOf(partner).seal_path)
      return {
        name: nameIn(partner, 'name_', locale),
        sealUrl: path ? storage.from('partner-assets').getPublicUrl(path).data.publicUrl : null,
      }
    })
    .filter(({ name }) => name)
