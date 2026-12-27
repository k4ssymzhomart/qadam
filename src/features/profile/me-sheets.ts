// The two sheets of /me about committees (P5 §6.2.11): their addresses, and who has them. Isomorphic.

export const ME_SHEETS = ['committee-preview', 'profile-views'] as const
export type MeSheet = (typeof ME_SHEETS)[number]

export const meSheetHref = (sheet: MeSheet) => `/me?sheet=${sheet}`

/** A committee sees students from grade 9 on (docs/01 §4.2); the younger ones have neither the rows nor the sheets. */
export const hasCommittee = (grade: number | null): boolean => grade !== null && grade >= 9
