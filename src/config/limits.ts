// Limits of works, teams and applications (P4 §5.6). The database holds the ones that protect others: 20 files and 100 MB
// (`work_files_before_insert`), 8 people in a project team, 5 pending applications, the lengths of the text columns.
const MB = 1024 * 1024

/** docs/01 US-WORK-01 (docs/02 §7.10 says 120: docs/01 owns behaviour) */
export const WORK_TITLE = { min: 5, max: 160 } as const
export const WORK_DESCRIPTION = { min: 100, max: 5000 } as const
export const WORK_SUMMARY_MAX = 280
export const WORK_TAGS_MAX = 5
export const WORK_TAG_MAX = 30
export const WORK_LINKS_MAX = 10

/** The limit of the bucket `work-files`; a photo counts after it was made smaller */
export const FILE_MAX_BYTES = 20 * MB
export const IMAGE_INPUT_MAX_BYTES = 50 * MB
export const FILES_PER_WORK = 20
export const BYTES_PER_STUDENT = 100 * MB
export const IMAGE_MAX_SIDE = 1920
export const COVER_MAX_SIDE = 1280

export const APPLICATION_MESSAGE_MAX = 300
export const PENDING_APPLICATIONS_MAX = 5
export const PROJECT_TEAM_MAX = 8
export const ROLE_SLOTS_MAX = 3
export const CUSTOM_ROLE_MAX = 30

/** «Обычно проверяют за {n} дн.» until P5 knows the school's own median */
export const REVIEW_TURNAROUND_FALLBACK_DAYS = 3

export const SIGNED_URL_FILE_S = 600
export const SIGNED_URL_COVER_S = 3600
