-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- Qadam schema v1 · 13/14 · the only place that grants EXECUTE

-- 1. Start from zero (Postgres grants EXECUTE to PUBLIC by default; Supabase adds anon/authenticated).
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

-- 2. Helpers evaluated inside RLS/storage policies, generated columns and SECURITY INVOKER triggers.
--    `private` is not exposed through the Data API, so these are not callable endpoints.
grant execute on function
  private.text_array_to_text(text[]), private.normalize_tags(text[]), private.try_uuid(text),
  private.my_role(), private.is_admin(), private.staff_school_id(), private.school_admin_school_id(),
  private.member_school_id(), private.is_student(), private.is_committee(),
  private.my_team_ids(), private.my_led_team_ids(), private.committee_visible_student_ids(), private.staff_visible_user_ids(),
  private.coordinated_initiative_ids(), private.coordinated_campaign_ids(),
  private.can_upload_avatar(), private.can_manage_initiative(uuid), private.can_view_work(uuid), private.can_edit_work(uuid),
  private.can_view_certificate_owner(uuid), private.compute_author_label(uuid, public.author_display),
  private.compute_organizer_label(uuid), private.work_file_usage(uuid, uuid)
to anon, authenticated;

-- 3. Guest-safe RPCs (lint 0028 expected for these; each returns masked, non-PII columns only).
grant execute on function
  public.showcase_works(text, public.work_type, text, text, uuid, int, int),
  public.showcase_work(uuid),
  public.showcase_initiatives(timestamptz, timestamptz, public.initiative_format, boolean, uuid, text, int, int),
  public.showcase_initiative(uuid),
  public.showcase_hackathons(int),
  public.verify_certificate(text),
  public.coupon_public_info(text),
  public.global_search(text, text[], int),
  public.stats(uuid)
to anon, authenticated;

-- 4. Signed-in RPCs (lint 0029 expected; each checks its own actor rules).
grant execute on function
  public.complete_onboarding(public.app_role, text, text, uuid, smallint, smallint, text, text, text, text, text, text, boolean, text),
  public.reapply_teacher(uuid),
  public.set_teacher_status(uuid, public.teacher_status, text),
  public.set_user_role(uuid, public.app_role),
  public.verify_student_membership(uuid, boolean),
  public.rotate_school_join_code(uuid),
  public.grant_coordinator(uuid, public.coordinator_scope, uuid, timestamptz, text),
  public.revoke_coordinator(uuid),
  public.create_committee_invite(text, int, int),
  public.revoke_committee_member(uuid),
  public.set_committee_visibility(boolean),
  public.record_guardian_consent(uuid, boolean, text, text, text),
  public.get_my_participant_token(),
  public.rotate_participant_token(),
  public.create_telegram_link_token(),
  public.export_my_data(),
  public.request_account_deletion(),
  public.cancel_account_deletion(),
  public.my_profile_views(int),
  public.touch_activity(),
  public.set_initiative_status(uuid, public.initiative_status, text, numeric),
  public.join_initiative(uuid),
  public.leave_initiative(uuid),
  public.mark_attendance(uuid, uuid, text, boolean, boolean),
  public.confirm_attendance(uuid, uuid[], numeric),
  public.submit_work(uuid, uuid),
  public.withdraw_work(uuid),
  public.review_work(uuid, public.work_status, smallint, text, boolean),
  public.set_work_visibility(uuid, public.visibility, public.author_display),
  public.moderate_work(uuid, boolean, text),
  public.apply_to_team(uuid, uuid, text),
  public.withdraw_application(uuid),
  public.decide_application(uuid, boolean),
  public.transfer_team_ownership(uuid, uuid),
  public.register_hackathon_team(uuid, uuid),
  public.submit_hackathon_materials(uuid, uuid, uuid),
  public.set_hackathon_status(uuid, public.hackathon_status),
  public.issue_award_certificate(uuid, text, public.certificate_kind, uuid),
  public.revoke_certificate(text, text, boolean),
  public.issue_launch_coupon(text),
  public.redeem_coupon(text),
  public.void_coupon(uuid, text, boolean),
  public.campaign_live_stats(uuid),
  public.school_works(text, public.work_type, text, int, int),
  public.get_work(uuid),
  public.committee_search(text, text[], text[], uuid, smallint, smallint, numeric, public.certificate_kind[], public.work_type, int, int),
  public.committee_student_detail(uuid)
to authenticated;

-- 5. Server only (secret key): Telegram webhook and the account-deletion job. Admin scripts may call any RPC.
grant execute on function
  public.consume_telegram_link_token(text, bigint, bigint, text),
  public.telegram_user_context(bigint),
  public.prepare_account_deletion(uuid)
to service_role;
grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;
