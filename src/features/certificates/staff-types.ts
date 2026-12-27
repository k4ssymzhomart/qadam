// What the screens around certificates get from the server (P7): the public check of a code, the lists of the staff and the
// answers of the actions. Dates arrive formatted (docs/02 §8.4). `types.ts` keeps what the holder sees.
import type { Locale } from '@/i18n/locales'
import type { CertificateKind, CertificatePartner } from './types'

// The check of a code ----------------------------------------------------------------------------------------

/**
 * For «Проверено {date}, {time} (Астана)». In every language, because a committee keeps its checks on the device and may
 * change the language after them.
 */
export type CheckedAt = { date: Record<Locale, string>; time: string }

/**
 * What /verify/[code] and the committee's sheet say (P7-S2); `status` is the `data-status` of `verify-result`. About the
 * person it knows «Аружан С.» and nothing else, and once the certificate is revoked not even that. An unknown code and
 * something that is no code at all get the same answer.
 */
export type VerifyView =
  | {
      status: 'valid'
      /** `QDM-XXXX-XXXX` */
      code: string
      kind: CertificateKind
      title: string
      /** «Аружан С.» */
      holder: string
      /** «2,5»; null when the certificate is not about hours */
      hoursLabel: string | null
      /** «19 декабря 2026 г.» */
      issuedOn: string
      school: string
      /** «Нурланова Айгуль Сериковна, завуч» */
      signatory: string | null
      /** The school stands among them only for its seal */
      partners: CertificatePartner[]
      checkedAt: CheckedAt
    }
  | {
      status: 'revoked'
      code: string
      revokedOn: string | null
      /** The holder has deleted the account: «Отозван по запросу владельца» */
      byOwner: boolean
      checkedAt: CheckedAt
    }
  /** The time is for the committee's list of its checks */
  | { status: 'not_found'; checkedAt: CheckedAt }
  /** Supabase answered HTTP 429; we have no limit of our own (§0 item 4) */
  | { status: 'rate_limited' }
  | { status: 'error' }

// The staff --------------------------------------------------------------------------------------------------

/** One certificate for the staff of its school: «Выданные вами награды», a student's «Грамоты», a row of the list. */
export type StaffCertificate = {
  code: string
  kind: CertificateKind
  title: string
  /** The legal name as it is printed on the certificate */
  student: string
  /** The person has another legal name since: a corrected certificate bears `nameNow`, with nothing else to change */
  nameChanged: boolean
  /** Only with `nameChanged` */
  nameNow: string | null
  issuedOn: string
  revoked: boolean
  /** Revoked because a corrected one has taken its place: «Заменена новой» */
  replaced: boolean
  /** What the certificate says; null when it says no hours */
  hours: number | null
  /**
   * What the student's account holds for this action now. «Изменить часы» changes it and leaves the certificate as it is, so
   * the two may differ. null: hours have no place on this certificate (a defence, a hackathon, an award).
   */
  bookedHours: number | null
  /** What this person may do with it now. The database decides again. */
  can: { revoke: boolean; reissue: boolean; reinstate: boolean }
  /** «26 дек., 14:05», the end of the week for corrections; null for the admin, who has no limit, and without `can.reissue` */
  correctUntil: string | null
}

/** One student in the list under the search of the award sheet */
export type StudentOption = {
  id: string
  /** Legal name: the staff may read it */
  name: string
  /** «9 класс» */
  gradeLabel: string | null
  avatarPreset: string | null
}
