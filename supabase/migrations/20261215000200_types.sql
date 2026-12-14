-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- Canonical enums (decisions.md)
create type public.app_role as enum ('student', 'teacher', 'school_admin', 'committee', 'admin');
create type public.initiative_format as enum ('offline', 'online', 'hybrid');
create type public.initiative_status as enum ('draft', 'pending_approval', 'published', 'cancelled', 'completed');
create type public.signup_status as enum ('registered', 'waitlisted', 'cancelled', 'attended', 'no_show');
create type public.work_type as enum ('project', 'research');
create type public.work_status as enum ('draft', 'submitted', 'needs_revision', 'reviewed');
create type public.visibility as enum ('private', 'school', 'public');
create type public.author_display as enum ('name', 'pseudonym', 'anonymous');
create type public.application_status as enum ('pending', 'accepted', 'declined', 'withdrawn');
create type public.hackathon_status as enum ('announced', 'registration_open', 'in_progress', 'judging', 'finished');
create type public.certificate_kind as enum ('participation', 'volunteer_hours', 'project_defense', 'hackathon', 'award');
create type public.coupon_status as enum ('active', 'redeemed', 'void');
create type public.scan_result as enum ('redeemed', 'already_used', 'invalid', 'not_authorized', 'campaign_closed');
-- Additions proposed by the data agent (see §14)
create type public.teacher_status as enum ('none', 'pending', 'verified', 'rejected', 'revoked');
create type public.coordinator_scope as enum ('school', 'initiative', 'campaign');
create type public.certificate_status as enum ('issued', 'revoked');
create type public.campaign_status as enum ('draft', 'live', 'closed');
