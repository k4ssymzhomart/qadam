// Every SQL error key of docs/03 §8.13 (base rows and delta rows). Each has copy under `errors.<key>`
// in messages/{ru,kk,en}.json; `pnpm i18n:check` fails on a missing one.
export const DB_ERROR_KEYS = new Set<string>([
  // 42501 forbidden
  'not_authenticated', 'forbidden', 'approval_required', 'only_verified_students', 'not_a_verified_student',
  'not_a_verified_member', 'display_name_is_derived', 'birth_year_locked', 'only_author_changes_signature',
  'role_not_allowed',
  // P0002 not found
  'application_not_found', 'campaign_not_found', 'certificate_not_found', 'coupon_not_found', 'grant_not_found',
  'hackathon_not_found', 'initiative_not_found', 'recipient_not_found', 'scope_not_found', 'student_not_found',
  'team_not_found', 'user_not_found', 'work_not_found',
  // 22023 bad input
  'invalid_birth_year', 'invalid_decision', 'invalid_hours', 'invalid_input', 'invalid_kind', 'invalid_method',
  'invalid_status', 'name_required', 'title_required', 'user_required',
  // P0001 business rule
  'account_not_confirmed', 'already_in_another_team_for_hackathon', 'already_member', 'already_onboarded',
  'attendance_window_closed', 'campaign_closed', 'cannot_leave_after_attendance', 'comment_required',
  'description_too_short', 'duplicate_identity', 'event_started', 'file_or_link_required', 'grade_required',
  'guardian_consent_required', 'hackathon_full', 'hackathon_not_open_to_team', 'initiative_full',
  'initiative_not_active', 'initiative_not_open', 'initiative_not_started', 'invalid_transition', 'invite_invalid',
  'member_in_another_team', 'new_owner_must_be_member', 'not_a_student', 'not_a_teacher', 'not_eligible',
  'not_finished_yet', 'not_reviewable', 'not_withdrawable', 'out_of_stock', 'owner_cannot_leave', 'profile_missing',
  'qr_window_closed', 'reason_required', 'recipient_deleted', 'registration_closed', 'reviewer_invalid',
  'role_change_not_supported', 'role_full', 'role_not_open', 'school_required', 'signup_closed',
  'storage_quota_exceeded', 'submission_closed', 'target_must_be_verified_student', 'target_other_school',
  'team_already_registered', 'team_full', 'team_not_recruiting', 'team_not_registered', 'team_size_out_of_range',
  'telegram_already_linked', 'telegram_required', 'terms_required', 'token_invalid', 'too_early', 'too_many_files',
  'work_must_belong_to_team',
  // PT429
  'rate_limited',
  // Deltas: Δ2 · Δ3 · Δ4 · Δ5 · Δ6 · P7 hardening
  'already_verified', 'grade_too_low', 'join_code_invalid',
  'grade_out_of_range', 'too_many_proposals', 'cannot_mark_self', 'initiative_not_finished', 'already_reported',
  'adult_on_site_required', 'signup_already_confirmed',
  'too_many_applications',
  'cannot_report_own',
  'email_domain_blocked', 'live_data_exists',
  'correction_window_closed',
])
