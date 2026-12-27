
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "activity_days": {
                  Row: {
                    "day": string,"role": Database["public"]['Enums']["app_role"],"school_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"role": Database["public"]['Enums']["app_role"],"school_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "day"?: string,"role"?: Database["public"]['Enums']["app_role"],"school_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "activity_days_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "activity_days_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"analytics_events": {
                  Row: {
                    "actor_key": string | null,"created_at": string,"event": string,"id": number,"props": NonNullable<Json>,"role": Database["public"]['Enums']["app_role"] | null,"school_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_key"?: string | null,"created_at"?: string,"event": string,"id"?: never,"props"?: NonNullable<Json>,"role"?: Database["public"]['Enums']["app_role"] | null,"school_id"?: string | null
                  }
                  Update: {
                    "actor_key"?: string | null,"created_at"?: string,"event"?: string,"id"?: never,"props"?: NonNullable<Json>,"role"?: Database["public"]['Enums']["app_role"] | null,"school_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "analytics_events_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_role": Database["public"]['Enums']["app_role"] | null,"created_at": string,"details": NonNullable<Json>,"id": number,"school_id": string | null,"target_id": string | null,"target_table": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_role"?: Database["public"]['Enums']["app_role"] | null,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: never,"school_id"?: string | null,"target_id"?: string | null,"target_table"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_role"?: Database["public"]['Enums']["app_role"] | null,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: never,"school_id"?: string | null,"target_id"?: string | null,"target_table"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_log_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"campaigns": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"eligible_roles": (Database["public"]['Enums']["app_role"])[],"id": string,"initiative_id": string | null,"issuance_paused": boolean,"issued_count": number,"live_since": string | null,"max_coupons": number | null,"mode": Database["public"]['Enums']["campaign_mode"],"prize_label": NonNullable<Json>,"redeem_ends_at": string | null,"redeem_location": NonNullable<Json>,"redeem_starts_at": string | null,"redeemed_count": number,"registration_ends_at": string | null,"registration_starts_at": string | null,"require_telegram": boolean,"school_id": string,"slug": string,"status": Database["public"]['Enums']["campaign_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"eligible_roles"?: (Database["public"]['Enums']["app_role"])[],"id"?: string,"initiative_id"?: string | null,"issuance_paused"?: boolean,"issued_count"?: number,"live_since"?: string | null,"max_coupons"?: number | null,"mode"?: Database["public"]['Enums']["campaign_mode"],"prize_label"?: NonNullable<Json>,"redeem_ends_at"?: string | null,"redeem_location"?: NonNullable<Json>,"redeem_starts_at"?: string | null,"redeemed_count"?: number,"registration_ends_at"?: string | null,"registration_starts_at"?: string | null,"require_telegram"?: boolean,"school_id": string,"slug": string,"status"?: Database["public"]['Enums']["campaign_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"eligible_roles"?: (Database["public"]['Enums']["app_role"])[],"id"?: string,"initiative_id"?: string | null,"issuance_paused"?: boolean,"issued_count"?: number,"live_since"?: string | null,"max_coupons"?: number | null,"mode"?: Database["public"]['Enums']["campaign_mode"],"prize_label"?: NonNullable<Json>,"redeem_ends_at"?: string | null,"redeem_location"?: NonNullable<Json>,"redeem_starts_at"?: string | null,"redeemed_count"?: number,"registration_ends_at"?: string | null,"registration_starts_at"?: string | null,"require_telegram"?: boolean,"school_id"?: string,"slug"?: string,"status"?: Database["public"]['Enums']["campaign_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaigns_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaigns_initiative_id_fkey"
      columns: ["initiative_id"]
isOneToOne: false
      referencedRelation: "initiative_feed"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaigns_initiative_id_fkey"
      columns: ["initiative_id"]
isOneToOne: false
      referencedRelation: "initiatives"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaigns_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"certificates": {
                  Row: {
                    "code": string,"created_at": string,"grade": number | null,"hackathon_id": string | null,"hours": number | null,"id": string,"initiative_id": string | null,"issued_at": string,"issued_by": string | null,"kind": Database["public"]['Enums']["certificate_kind"],"partner_ids": (string)[],"pdf_path": string | null,"recipient_id": string | null,"recipient_name": string,"review_id": string | null,"revoke_reason": string | null,"revoked_at": string | null,"revoked_by": string | null,"school_id": string,"signup_id": string | null,"snapshot": NonNullable<Json>,"status": Database["public"]['Enums']["certificate_status"],"title": string,"updated_at": string,"work_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"grade"?: number | null,"hackathon_id"?: string | null,"hours"?: number | null,"id"?: string,"initiative_id"?: string | null,"issued_at"?: string,"issued_by"?: string | null,"kind": Database["public"]['Enums']["certificate_kind"],"partner_ids"?: (string)[],"pdf_path"?: string | null,"recipient_id"?: string | null,"recipient_name": string,"review_id"?: string | null,"revoke_reason"?: string | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"school_id": string,"signup_id"?: string | null,"snapshot"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["certificate_status"],"title": string,"updated_at"?: string,"work_id"?: string | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"grade"?: number | null,"hackathon_id"?: string | null,"hours"?: number | null,"id"?: string,"initiative_id"?: string | null,"issued_at"?: string,"issued_by"?: string | null,"kind"?: Database["public"]['Enums']["certificate_kind"],"partner_ids"?: (string)[],"pdf_path"?: string | null,"recipient_id"?: string | null,"recipient_name"?: string,"review_id"?: string | null,"revoke_reason"?: string | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"school_id"?: string,"signup_id"?: string | null,"snapshot"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["certificate_status"],"title"?: string,"updated_at"?: string,"work_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificates_hackathon_id_fkey"
      columns: ["hackathon_id"]
isOneToOne: false
      referencedRelation: "hackathons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_initiative_id_fkey"
      columns: ["initiative_id"]
isOneToOne: false
      referencedRelation: "initiative_feed"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_initiative_id_fkey"
      columns: ["initiative_id"]
isOneToOne: false
      referencedRelation: "initiatives"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_issued_by_fkey"
      columns: ["issued_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "work_reviews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_revoked_by_fkey"
      columns: ["revoked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_signup_id_fkey"
      columns: ["signup_id"]
isOneToOne: true
      referencedRelation: "initiative_signups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"committee_invites": {
                  Row: {
                    "code_hash": string,"code_hint": string,"created_at": string,"created_by": string | null,"expires_at": string,"id": string,"institution_name": string,"max_uses": number,"revoked_at": string | null,"used_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code_hash": string,"code_hint": string,"created_at"?: string,"created_by"?: string | null,"expires_at": string,"id"?: string,"institution_name": string,"max_uses"?: number,"revoked_at"?: string | null,"used_count"?: number
                  }
                  Update: {
                    "code_hash"?: string,"code_hint"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"id"?: string,"institution_name"?: string,"max_uses"?: number,"revoked_at"?: string | null,"used_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "committee_invites_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"committee_members": {
                  Row: {
                    "created_at": string,"institution_name": string,"invite_id": string | null,"position": string | null,"revoked_at": string | null,"updated_at": string,"user_id": string,"verified_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"institution_name": string,"invite_id"?: string | null,"position"?: string | null,"revoked_at"?: string | null,"updated_at"?: string,"user_id": string,"verified_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"institution_name"?: string,"invite_id"?: string | null,"position"?: string | null,"revoked_at"?: string | null,"updated_at"?: string,"user_id"?: string,"verified_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "committee_members_invite_id_fkey"
      columns: ["invite_id"]
isOneToOne: false
      referencedRelation: "committee_invites"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "committee_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"coordinator_grants": {
                  Row: {
                    "campaign_id": string | null,"created_at": string,"expires_at": string | null,"granted_by": string | null,"id": string,"initiative_id": string | null,"note": string | null,"revoked_at": string | null,"revoked_by": string | null,"school_id": string | null,"scope": Database["public"]['Enums']["coordinator_scope"],"scope_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id"?: string | null,"created_at"?: string,"expires_at"?: string | null,"granted_by"?: string | null,"id"?: string,"initiative_id"?: string | null,"note"?: string | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"school_id"?: string | null,"scope": Database["public"]['Enums']["coordinator_scope"],"scope_id"?: never,"user_id": string
                  }
                  Update: {
                    "campaign_id"?: string | null,"created_at"?: string,"expires_at"?: string | null,"granted_by"?: string | null,"id"?: string,"initiative_id"?: string | null,"note"?: string | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"school_id"?: string | null,"scope"?: Database["public"]['Enums']["coordinator_scope"],"scope_id"?: never,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coordinator_grants_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coordinator_grants_granted_by_fkey"
      columns: ["granted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coordinator_grants_initiative_id_fkey"
      columns: ["initiative_id"]
isOneToOne: false
      referencedRelation: "initiative_feed"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coordinator_grants_initiative_id_fkey"
      columns: ["initiative_id"]
isOneToOne: false
      referencedRelation: "initiatives"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coordinator_grants_revoked_by_fkey"
      columns: ["revoked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coordinator_grants_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coordinator_grants_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"coupon_scans": {
                  Row: {
                    "campaign_id": string | null,"client_latency_ms": number | null,"coupon_id": string | null,"id": number,"input_kind": string | null,"is_test": boolean,"reason": string | null,"result": Database["public"]['Enums']["scan_result"],"scanned_at": string,"scanned_by": string | null,"self_repeat": boolean,"server_ms": number | null,"token_prefix": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id"?: string | null,"client_latency_ms"?: number | null,"coupon_id"?: string | null,"id"?: never,"input_kind"?: string | null,"is_test"?: boolean,"reason"?: string | null,"result": Database["public"]['Enums']["scan_result"],"scanned_at"?: string,"scanned_by"?: string | null,"self_repeat"?: boolean,"server_ms"?: number | null,"token_prefix"?: string | null
                  }
                  Update: {
                    "campaign_id"?: string | null,"client_latency_ms"?: number | null,"coupon_id"?: string | null,"id"?: never,"input_kind"?: string | null,"is_test"?: boolean,"reason"?: string | null,"result"?: Database["public"]['Enums']["scan_result"],"scanned_at"?: string,"scanned_by"?: string | null,"self_repeat"?: boolean,"server_ms"?: number | null,"token_prefix"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "coupon_scans_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_scans_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_scans_scanned_by_fkey"
      columns: ["scanned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"coupons": {
                  Row: {
                    "campaign_id": string,"created_at": string,"entry_source": string | null,"id": string,"is_test": boolean,"issued_at": string,"redeemed_at": string | null,"redeemed_by": string | null,"short_code": string,"status": Database["public"]['Enums']["coupon_status"],"time_to_coupon_ms": number | null,"token": string,"updated_at": string,"user_id": string,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"created_at"?: string,"entry_source"?: string | null,"id"?: string,"is_test"?: boolean,"issued_at"?: string,"redeemed_at"?: string | null,"redeemed_by"?: string | null,"short_code": string,"status"?: Database["public"]['Enums']["coupon_status"],"time_to_coupon_ms"?: number | null,"token": string,"updated_at"?: string,"user_id": string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "campaign_id"?: string,"created_at"?: string,"entry_source"?: string | null,"id"?: string,"is_test"?: boolean,"issued_at"?: string,"redeemed_at"?: string | null,"redeemed_by"?: string | null,"short_code"?: string,"status"?: Database["public"]['Enums']["coupon_status"],"time_to_coupon_ms"?: number | null,"token"?: string,"updated_at"?: string,"user_id"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "coupons_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupons_redeemed_by_fkey"
      columns: ["redeemed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupons_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupons_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"hackathon_teams": {
                  Row: {
                    "created_at": string,"hackathon_id": string,"id": string,"rank": number | null,"registered_at": string,"registered_by": string | null,"score": number | null,"submission_work_id": string | null,"submitted_at": string | null,"team_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"hackathon_id": string,"id"?: string,"rank"?: number | null,"registered_at"?: string,"registered_by"?: string | null,"score"?: number | null,"submission_work_id"?: string | null,"submitted_at"?: string | null,"team_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"hackathon_id"?: string,"id"?: string,"rank"?: number | null,"registered_at"?: string,"registered_by"?: string | null,"score"?: number | null,"submission_work_id"?: string | null,"submitted_at"?: string | null,"team_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hackathon_teams_hackathon_id_fkey"
      columns: ["hackathon_id"]
isOneToOne: false
      referencedRelation: "hackathons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hackathon_teams_registered_by_fkey"
      columns: ["registered_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hackathon_teams_submission_work_id_fkey"
      columns: ["submission_work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hackathon_teams_team_id_fkey"
      columns: ["team_id"]
isOneToOne: true
      referencedRelation: "team_calls"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hackathon_teams_team_id_fkey"
      columns: ["team_id"]
isOneToOne: true
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"hackathons": {
                  Row: {
                    "cover_path": string | null,"created_at": string,"created_by": string | null,"description": string | null,"ends_at": string,"id": string,"max_team_size": number,"max_teams": number | null,"min_team_size": number,"partner_id": string | null,"registration_closes_at": string | null,"registration_opens_at": string | null,"school_id": string,"search_tsv": unknown,"starts_at": string,"status": Database["public"]['Enums']["hackathon_status"],"submission_deadline": string | null,"summary": string | null,"tags": (string)[],"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at": string,"id"?: string,"max_team_size"?: number,"max_teams"?: number | null,"min_team_size"?: number,"partner_id"?: string | null,"registration_closes_at"?: string | null,"registration_opens_at"?: string | null,"school_id": string,"search_tsv"?: never,"starts_at": string,"status"?: Database["public"]['Enums']["hackathon_status"],"submission_deadline"?: string | null,"summary"?: string | null,"tags"?: (string)[],"title": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at"?: string,"id"?: string,"max_team_size"?: number,"max_teams"?: number | null,"min_team_size"?: number,"partner_id"?: string | null,"registration_closes_at"?: string | null,"registration_opens_at"?: string | null,"school_id"?: string,"search_tsv"?: never,"starts_at"?: string,"status"?: Database["public"]['Enums']["hackathon_status"],"submission_deadline"?: string | null,"summary"?: string | null,"tags"?: (string)[],"title"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "hackathons_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hackathons_partner_id_fkey"
      columns: ["partner_id"]
isOneToOne: false
      referencedRelation: "partners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hackathons_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"hours_ledger": {
                  Row: {
                    "approved_by": string | null,"created_at": string,"hours": number,"id": string,"initiative_id": string | null,"kind": string,"note": string | null,"school_id": string | null,"signup_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_by"?: string | null,"created_at"?: string,"hours": number,"id"?: string,"initiative_id"?: string | null,"kind"?: string,"note"?: string | null,"school_id"?: string | null,"signup_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "approved_by"?: string | null,"created_at"?: string,"hours"?: number,"id"?: string,"initiative_id"?: string | null,"kind"?: string,"note"?: string | null,"school_id"?: string | null,"signup_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hours_ledger_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hours_ledger_initiative_id_fkey"
      columns: ["initiative_id"]
isOneToOne: false
      referencedRelation: "initiative_feed"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hours_ledger_initiative_id_fkey"
      columns: ["initiative_id"]
isOneToOne: false
      referencedRelation: "initiatives"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hours_ledger_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hours_ledger_signup_id_fkey"
      columns: ["signup_id"]
isOneToOne: true
      referencedRelation: "initiative_signups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hours_ledger_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"initiative_signups": {
                  Row: {
                    "attendance_marked_by": string | null,"attendance_method": string | null,"attended_at": string | null,"confirmed_at": string | null,"confirmed_by": string | null,"created_at": string,"dispute_message": string | null,"disputed_at": string | null,"hours": number | null,"id": string,"initiative_id": string,"registered_at": string,"status": Database["public"]['Enums']["signup_status"],"status_changed_at": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attendance_marked_by"?: string | null,"attendance_method"?: string | null,"attended_at"?: string | null,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"dispute_message"?: string | null,"disputed_at"?: string | null,"hours"?: number | null,"id"?: string,"initiative_id": string,"registered_at"?: string,"status": Database["public"]['Enums']["signup_status"],"status_changed_at"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "attendance_marked_by"?: string | null,"attendance_method"?: string | null,"attended_at"?: string | null,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"dispute_message"?: string | null,"disputed_at"?: string | null,"hours"?: number | null,"id"?: string,"initiative_id"?: string,"registered_at"?: string,"status"?: Database["public"]['Enums']["signup_status"],"status_changed_at"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "initiative_signups_attendance_marked_by_fkey"
      columns: ["attendance_marked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "initiative_signups_confirmed_by_fkey"
      columns: ["confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "initiative_signups_initiative_id_fkey"
      columns: ["initiative_id"]
isOneToOne: false
      referencedRelation: "initiative_feed"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "initiative_signups_initiative_id_fkey"
      columns: ["initiative_id"]
isOneToOne: false
      referencedRelation: "initiatives"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "initiative_signups_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"initiatives": {
                  Row: {
                    "adult_on_site": boolean,"approved_at": string | null,"approved_by": string | null,"capacity": number | null,"category": string,"cover_path": string | null,"created_at": string,"created_by": string | null,"curator_label": string | null,"description": string | null,"ends_at": string,"format": Database["public"]['Enums']["initiative_format"],"grade_max": number | null,"grade_min": number | null,"hours_awarded": number,"id": string,"location": string | null,"off_campus": boolean,"online_url": string | null,"organized_by_school": boolean,"organizer_label": string | null,"partner_ids": (string)[],"preferred_curator_id": string | null,"proposed_by_student": boolean,"registered_count": number,"school_id": string,"search_tsv": unknown,"signup_deadline": string | null,"starts_at": string,"status": Database["public"]['Enums']["initiative_status"],"summary": string | null,"tags": (string)[],"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"],"waitlist_count": number,"waitlist_enabled": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "adult_on_site"?: boolean,"approved_at"?: string | null,"approved_by"?: string | null,"capacity"?: number | null,"category"?: string,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"curator_label"?: string | null,"description"?: string | null,"ends_at": string,"format"?: Database["public"]['Enums']["initiative_format"],"grade_max"?: number | null,"grade_min"?: number | null,"hours_awarded"?: number,"id"?: string,"location"?: string | null,"off_campus"?: boolean,"online_url"?: string | null,"organized_by_school"?: boolean,"organizer_label"?: string | null,"partner_ids"?: (string)[],"preferred_curator_id"?: string | null,"proposed_by_student"?: boolean,"registered_count"?: number,"school_id": string,"search_tsv"?: never,"signup_deadline"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["initiative_status"],"summary"?: string | null,"tags"?: (string)[],"title": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"],"waitlist_count"?: number,"waitlist_enabled"?: boolean
                  }
                  Update: {
                    "adult_on_site"?: boolean,"approved_at"?: string | null,"approved_by"?: string | null,"capacity"?: number | null,"category"?: string,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"curator_label"?: string | null,"description"?: string | null,"ends_at"?: string,"format"?: Database["public"]['Enums']["initiative_format"],"grade_max"?: number | null,"grade_min"?: number | null,"hours_awarded"?: number,"id"?: string,"location"?: string | null,"off_campus"?: boolean,"online_url"?: string | null,"organized_by_school"?: boolean,"organizer_label"?: string | null,"partner_ids"?: (string)[],"preferred_curator_id"?: string | null,"proposed_by_student"?: boolean,"registered_count"?: number,"school_id"?: string,"search_tsv"?: never,"signup_deadline"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["initiative_status"],"summary"?: string | null,"tags"?: (string)[],"title"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"],"waitlist_count"?: number,"waitlist_enabled"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "initiatives_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "initiatives_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "initiatives_preferred_curator_id_fkey"
      columns: ["preferred_curator_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "initiatives_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"link": string | null,"payload": NonNullable<Json>,"read_at": string | null,"telegram_sent_at": string | null,"telegram_status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": string,"link"?: string | null,"payload"?: NonNullable<Json>,"read_at"?: string | null,"telegram_sent_at"?: string | null,"telegram_status"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"link"?: string | null,"payload"?: NonNullable<Json>,"read_at"?: string | null,"telegram_sent_at"?: string | null,"telegram_status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"partners": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"kind": string,"logo_path": string | null,"name_en": string | null,"name_kk": string | null,"name_ru": string,"seal_path": string | null,"slug": string,"sort_order": number,"updated_at": string,"website_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"kind"?: string,"logo_path"?: string | null,"name_en"?: string | null,"name_kk"?: string | null,"name_ru": string,"seal_path"?: string | null,"slug": string,"sort_order"?: number,"updated_at"?: string,"website_url"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"kind"?: string,"logo_path"?: string | null,"name_en"?: string | null,"name_kk"?: string | null,"name_ru"?: string,"seal_path"?: string | null,"slug"?: string,"sort_order"?: number,"updated_at"?: string,"website_url"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"profile_private": {
                  Row: {
                    "author_display_default": Database["public"]['Enums']["author_display"],"birth_year": number | null,"consent_requested_at": string | null,"created_at": string,"deletion_requested_at": string | null,"email": string | null,"first_name": string | null,"full_name": string | null,"guardian_consent_at": string | null,"guardian_consent_method": string | null,"guardian_consent_recorded_by": string | null,"guardian_contact": string | null,"guardian_name": string | null,"last_name": string | null,"membership_declined_at": string | null,"notification_prefs": NonNullable<Json>,"patronymic": string | null,"phone": string | null,"privacy_version": string | null,"pseudonym": string | null,"school_admin_requested_at": string | null,"signup_campaign_id": string | null,"terms_accepted_at": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_display_default"?: Database["public"]['Enums']["author_display"],"birth_year"?: number | null,"consent_requested_at"?: string | null,"created_at"?: string,"deletion_requested_at"?: string | null,"email"?: string | null,"first_name"?: string | null,"full_name"?: never,"guardian_consent_at"?: string | null,"guardian_consent_method"?: string | null,"guardian_consent_recorded_by"?: string | null,"guardian_contact"?: string | null,"guardian_name"?: string | null,"last_name"?: string | null,"membership_declined_at"?: string | null,"notification_prefs"?: NonNullable<Json>,"patronymic"?: string | null,"phone"?: string | null,"privacy_version"?: string | null,"pseudonym"?: string | null,"school_admin_requested_at"?: string | null,"signup_campaign_id"?: string | null,"terms_accepted_at"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "author_display_default"?: Database["public"]['Enums']["author_display"],"birth_year"?: number | null,"consent_requested_at"?: string | null,"created_at"?: string,"deletion_requested_at"?: string | null,"email"?: string | null,"first_name"?: string | null,"full_name"?: never,"guardian_consent_at"?: string | null,"guardian_consent_method"?: string | null,"guardian_consent_recorded_by"?: string | null,"guardian_contact"?: string | null,"guardian_name"?: string | null,"last_name"?: string | null,"membership_declined_at"?: string | null,"notification_prefs"?: NonNullable<Json>,"patronymic"?: string | null,"phone"?: string | null,"privacy_version"?: string | null,"pseudonym"?: string | null,"school_admin_requested_at"?: string | null,"signup_campaign_id"?: string | null,"terms_accepted_at"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_private_campaign_fk"
      columns: ["signup_campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profile_private_guardian_consent_recorded_by_fkey"
      columns: ["guardian_consent_recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profile_private_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"avatar_preset": string | null,"bio": string | null,"committee_visible": boolean,"created_at": string,"display_name": string,"grade": number | null,"id": string,"interests": (string)[],"last_active_on": string | null,"locale": string,"onboarded_at": string | null,"role": Database["public"]['Enums']["app_role"],"school_id": string | null,"school_verified_at": string | null,"school_verified_via": string | null,"search_tsv": unknown,"skills": (string)[],"staff_title": string | null,"subjects": (string)[],"teacher_status": Database["public"]['Enums']["teacher_status"],"teacher_status_changed_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"avatar_preset"?: string | null,"bio"?: string | null,"committee_visible"?: boolean,"created_at"?: string,"display_name": string,"grade"?: number | null,"id": string,"interests"?: (string)[],"last_active_on"?: string | null,"locale"?: string,"onboarded_at"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"school_id"?: string | null,"school_verified_at"?: string | null,"school_verified_via"?: string | null,"search_tsv"?: never,"skills"?: (string)[],"staff_title"?: string | null,"subjects"?: (string)[],"teacher_status"?: Database["public"]['Enums']["teacher_status"],"teacher_status_changed_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"avatar_preset"?: string | null,"bio"?: string | null,"committee_visible"?: boolean,"created_at"?: string,"display_name"?: string,"grade"?: number | null,"id"?: string,"interests"?: (string)[],"last_active_on"?: string | null,"locale"?: string,"onboarded_at"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"school_id"?: string | null,"school_verified_at"?: string | null,"school_verified_via"?: string | null,"search_tsv"?: never,"skills"?: (string)[],"staff_title"?: string | null,"subjects"?: (string)[],"teacher_status"?: Database["public"]['Enums']["teacher_status"],"teacher_status_changed_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"reports": {
                  Row: {
                    "created_at": string,"details": string | null,"id": string,"reason": string,"reporter_id": string | null,"resolution_note": string | null,"resolved_at": string | null,"resolved_by": string | null,"school_id": string | null,"status": string,"target_id": string,"target_type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"details"?: string | null,"id"?: string,"reason": string,"reporter_id"?: string | null,"resolution_note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"school_id"?: string | null,"status"?: string,"target_id": string,"target_type": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"details"?: string | null,"id"?: string,"reason"?: string,"reporter_id"?: string | null,"resolution_note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"school_id"?: string | null,"status"?: string,"target_id"?: string,"target_type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_resolved_by_fkey"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"school_partners": {
                  Row: {
                    "on_certificates": boolean,"partner_id": string,"school_id": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "on_certificates"?: boolean,"partner_id": string,"school_id": string,"sort_order"?: number
                  }
                  Update: {
                    "on_certificates"?: boolean,"partner_id"?: string,"school_id"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "school_partners_partner_id_fkey"
      columns: ["partner_id"]
isOneToOne: false
      referencedRelation: "partners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "school_partners_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"schools": {
                  Row: {
                    "allow_public_indexing": boolean,"allow_student_photos": boolean,"city": string | null,"created_at": string,"email_domains": (string)[],"id": string,"is_active": boolean,"name_en": string | null,"name_kk": string | null,"name_ru": string,"require_guardian_consent": boolean,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_public_indexing"?: boolean,"allow_student_photos"?: boolean,"city"?: string | null,"created_at"?: string,"email_domains"?: (string)[],"id"?: string,"is_active"?: boolean,"name_en"?: string | null,"name_kk"?: string | null,"name_ru": string,"require_guardian_consent"?: boolean,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "allow_public_indexing"?: boolean,"allow_student_photos"?: boolean,"city"?: string | null,"created_at"?: string,"email_domains"?: (string)[],"id"?: string,"is_active"?: boolean,"name_en"?: string | null,"name_kk"?: string | null,"name_ru"?: string,"require_guardian_consent"?: boolean,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"shortlists": {
                  Row: {
                    "created_at": string,"id": string,"note": string | null,"owner_id": string,"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"note"?: string | null,"owner_id": string,"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"note"?: string | null,"owner_id"?: string,"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shortlists_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shortlists_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"team_applications": {
                  Row: {
                    "applicant_id": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"id": string,"message": string | null,"status": Database["public"]['Enums']["application_status"],"team_id": string,"team_role_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applicant_id": string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"message"?: string | null,"status"?: Database["public"]['Enums']["application_status"],"team_id": string,"team_role_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "applicant_id"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"message"?: string | null,"status"?: Database["public"]['Enums']["application_status"],"team_id"?: string,"team_role_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_applications_applicant_id_fkey"
      columns: ["applicant_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_applications_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_applications_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "team_calls"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_applications_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_applications_team_role_id_fkey"
      columns: ["team_role_id"]
isOneToOne: false
      referencedRelation: "team_roles"
      referencedColumns: ["id"]
    }
                  ]
                },"team_members": {
                  Row: {
                    "is_lead": boolean,"joined_at": string,"role_title": string | null,"team_id": string,"team_role_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "is_lead"?: boolean,"joined_at"?: string,"role_title"?: string | null,"team_id": string,"team_role_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "is_lead"?: boolean,"joined_at"?: string,"role_title"?: string | null,"team_id"?: string,"team_role_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_members_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "team_calls"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_members_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_members_team_role_id_fkey"
      columns: ["team_role_id"]
isOneToOne: false
      referencedRelation: "team_roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"team_roles": {
                  Row: {
                    "created_at": string,"description": string | null,"filled_count": number,"id": string,"is_open": boolean,"slots": number,"sort_order": number,"team_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"filled_count"?: number,"id"?: string,"is_open"?: boolean,"slots"?: number,"sort_order"?: number,"team_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"filled_count"?: number,"id"?: string,"is_open"?: boolean,"slots"?: number,"sort_order"?: number,"team_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_roles_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "team_calls"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_roles_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"teams": {
                  Row: {
                    "created_at": string,"description": string | null,"hackathon_id": string | null,"id": string,"is_recruiting": boolean,"name": string,"owner_id": string,"school_id": string,"search_tsv": unknown,"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"hackathon_id"?: string | null,"id"?: string,"is_recruiting"?: boolean,"name": string,"owner_id": string,"school_id": string,"search_tsv"?: never,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"hackathon_id"?: string | null,"id"?: string,"is_recruiting"?: boolean,"name"?: string,"owner_id"?: string,"school_id"?: string,"search_tsv"?: never,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "teams_hackathon_id_fkey"
      columns: ["hackathon_id"]
isOneToOne: false
      referencedRelation: "hackathons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teams_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teams_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"telegram_link_tokens": {
                  Row: {
                    "consumed_at": string | null,"consumed_by_telegram_user_id": number | null,"created_at": string,"expires_at": string,"token_hash": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consumed_at"?: string | null,"consumed_by_telegram_user_id"?: number | null,"created_at"?: string,"expires_at": string,"token_hash": string,"user_id": string
                  }
                  Update: {
                    "consumed_at"?: string | null,"consumed_by_telegram_user_id"?: number | null,"created_at"?: string,"expires_at"?: string,"token_hash"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "telegram_link_tokens_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"telegram_links": {
                  Row: {
                    "chat_id": number,"is_blocked": boolean,"last_interaction_at": string | null,"linked_at": string,"telegram_user_id": number,"user_id": string,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "chat_id": number,"is_blocked"?: boolean,"last_interaction_at"?: string | null,"linked_at"?: string,"telegram_user_id": number,"user_id": string,"username"?: string | null
                  }
                  Update: {
                    "chat_id"?: number,"is_blocked"?: boolean,"last_interaction_at"?: string | null,"linked_at"?: string,"telegram_user_id"?: number,"user_id"?: string,"username"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "telegram_links_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_files": {
                  Row: {
                    "created_at": string,"file_name": string,"id": string,"mime_type": string,"size_bytes": number,"sort_order": number,"storage_path": string,"uploaded_by": string | null,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_name": string,"id"?: string,"mime_type": string,"size_bytes": number,"sort_order"?: number,"storage_path": string,"uploaded_by"?: string | null,"work_id": string
                  }
                  Update: {
                    "created_at"?: string,"file_name"?: string,"id"?: string,"mime_type"?: string,"size_bytes"?: number,"sort_order"?: number,"storage_path"?: string,"uploaded_by"?: string | null,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_files_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_files_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"work_reviews": {
                  Row: {
                    "comment": string | null,"created_at": string,"decision": Database["public"]['Enums']["work_status"],"defended_at": string | null,"grade": number | null,"id": string,"reviewer_id": string | null,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comment"?: string | null,"created_at"?: string,"decision": Database["public"]['Enums']["work_status"],"defended_at"?: string | null,"grade"?: number | null,"id"?: string,"reviewer_id"?: string | null,"work_id": string
                  }
                  Update: {
                    "comment"?: string | null,"created_at"?: string,"decision"?: Database["public"]['Enums']["work_status"],"defended_at"?: string | null,"grade"?: number | null,"id"?: string,"reviewer_id"?: string | null,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_reviews_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_reviews_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"works": {
                  Row: {
                    "author_display": Database["public"]['Enums']["author_display"],"author_id": string,"author_label": string | null,"body": string | null,"cover_path": string | null,"created_at": string,"defended_at": string | null,"hackathon_id": string | null,"hidden_reason": string | null,"id": string,"is_hidden": boolean,"last_grade": number | null,"links": NonNullable<Json>,"public_author_label": string | null,"public_hold": boolean,"reviewed_at": string | null,"reviewer_id": string | null,"revision_count": number,"school_id": string,"search_tsv": unknown,"status": Database["public"]['Enums']["work_status"],"subject": string | null,"submitted_at": string | null,"summary": string | null,"tags": (string)[],"team_id": string | null,"title": string,"type": Database["public"]['Enums']["work_type"],"updated_at": string,"visibility": Database["public"]['Enums']["visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "author_display": Database["public"]['Enums']["author_display"],"author_id": string,"author_label"?: string | null,"body"?: string | null,"cover_path"?: string | null,"created_at"?: string,"defended_at"?: string | null,"hackathon_id"?: string | null,"hidden_reason"?: string | null,"id"?: string,"is_hidden"?: boolean,"last_grade"?: number | null,"links"?: NonNullable<Json>,"public_author_label"?: string | null,"public_hold"?: boolean,"reviewed_at"?: string | null,"reviewer_id"?: string | null,"revision_count"?: number,"school_id": string,"search_tsv"?: never,"status"?: Database["public"]['Enums']["work_status"],"subject"?: string | null,"submitted_at"?: string | null,"summary"?: string | null,"tags"?: (string)[],"team_id"?: string | null,"title": string,"type": Database["public"]['Enums']["work_type"],"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Update: {
                    "author_display"?: Database["public"]['Enums']["author_display"],"author_id"?: string,"author_label"?: string | null,"body"?: string | null,"cover_path"?: string | null,"created_at"?: string,"defended_at"?: string | null,"hackathon_id"?: string | null,"hidden_reason"?: string | null,"id"?: string,"is_hidden"?: boolean,"last_grade"?: number | null,"links"?: NonNullable<Json>,"public_author_label"?: string | null,"public_hold"?: boolean,"reviewed_at"?: string | null,"reviewer_id"?: string | null,"revision_count"?: number,"school_id"?: string,"search_tsv"?: never,"status"?: Database["public"]['Enums']["work_status"],"subject"?: string | null,"submitted_at"?: string | null,"summary"?: string | null,"tags"?: (string)[],"team_id"?: string | null,"title"?: string,"type"?: Database["public"]['Enums']["work_type"],"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "works_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "works_hackathon_id_fkey"
      columns: ["hackathon_id"]
isOneToOne: false
      referencedRelation: "hackathons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "works_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "works_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "works_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "team_calls"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "works_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "hours_totals": {
                  Row: {
                    "confirmed_events": number | null,"last_entry_at": string | null,"total_hours": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "hours_ledger_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"initiative_feed": {
                  Row: {
                    "adult_on_site": boolean,"capacity": number | null,"category": string,"cover_path": string | null,"curator_label": string | null,"ends_at": string,"format": Database["public"]['Enums']["initiative_format"],"grade_max": number | null,"grade_min": number | null,"hours_awarded": number,"id": string,"is_full": boolean | null,"location": string | null,"matches_interests": boolean | null,"my_confirmed_at": string | null,"my_signup_status": Database["public"]['Enums']["signup_status"] | null,"my_waitlist_position": number | null,"off_campus": boolean,"organized_by_school": boolean,"organizer_label": string | null,"proposed_by_student": boolean,"registered_count": number,"school_id": string,"signup_deadline": string | null,"spots_left": number | null,"starts_at": string,"status": Database["public"]['Enums']["initiative_status"],"summary": string | null,"tags": (string)[],"title": string,"visibility": Database["public"]['Enums']["visibility"],"waitlist_count": number,"waitlist_enabled": boolean
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "initiatives_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"team_calls": {
                  Row: {
                    "created_at": string,"description": string | null,"hackathon_id": string | null,"id": string,"name": string,"open_role_titles": (string)[] | null,"open_roles": number | null,"owner_id": string,"school_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "teams_hackathon_id_fkey"
      columns: ["hackathon_id"]
isOneToOne: false
      referencedRelation: "hackathons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teams_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teams_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "adjust_hours":
{ Args: { "p_hours": number,"p_note": string,"p_signup_id": string }; Returns: undefined
                           },
"admin_health":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_reset_campaign_test_data":
{ Args: { "p_campaign_id": string }; Returns: Json
                           },
"admin_set_campaign_mode":
{ Args: { "p_campaign_id": string,"p_mode": Database["public"]['Enums']["campaign_mode"] }; Returns: Json
                           },
"apply_to_team":
{ Args: { "p_message"?: string,"p_team_id": string,"p_team_role_id"?: string }; Returns: string
                           },
"campaign_live_stats":
{ Args: { "p_campaign_id": string }; Returns: Json
                           },
"cancel_account_deletion":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"check_committee_invite":
{ Args: { "p_invite_code": string }; Returns: string
                           },
"claim_job":
{ Args: { "p_every": string,"p_task": string }; Returns: boolean
                           },
"claim_telegram_batch":
{ Args: { "p_limit"?: number }; Returns: {
              "chat_id": number,"kind": string,"link": string,"locale": string,"notification_id": string,"payload": Json,"role": Database["public"]['Enums']["app_role"],"user_id": string
            }[]
                           },
"committee_search":
{ Args: { "p_certificate_kinds"?: (Database["public"]['Enums']["certificate_kind"])[],"p_grade_max"?: number,"p_grade_min"?: number,"p_limit"?: number,"p_min_hours"?: number,"p_offset"?: number,"p_query"?: string,"p_school_id"?: string,"p_skills"?: (string)[],"p_topics"?: (string)[],"p_work_type"?: Database["public"]['Enums']["work_type"] }; Returns: {
              "avatar_preset": string,"certificates_count": number,"display_name": string,"grade": number,"hours_total": number,"interests": (string)[],"project_count": number,"rank": number,"research_count": number,"school": Json,"school_id": string,"skills": (string)[],"student_id": string
            }[]
                           },
"committee_shortlist_detail":
{ Args: Record<PropertyKey, never>; Returns: {
              "note": string,"student": Json
            }[]
                           },
"committee_student_detail":
{ Args: { "p_student_id": string }; Returns: Json
                           },
"complete_onboarding":
{ Args: { "p_accept_terms"?: boolean,"p_birth_year"?: number,"p_campaign_slug"?: string,"p_display_name"?: string,"p_first_name": string,"p_grade"?: number,"p_invite_code"?: string,"p_join_code"?: string,"p_last_name": string,"p_locale"?: string,"p_patronymic"?: string,"p_privacy_version"?: string,"p_request_school_admin"?: boolean,"p_role": Database["public"]['Enums']["app_role"],"p_school_id"?: string,"p_staff_title"?: string,"p_subjects"?: (string)[] }; Returns: {
              "avatar_path": string | null,
"avatar_preset": string | null,
"bio": string | null,
"committee_visible": boolean,
"created_at": string,
"display_name": string,
"grade": number | null,
"id": string,
"interests": (string)[],
"last_active_on": string | null,
"locale": string,
"onboarded_at": string | null,
"role": Database["public"]['Enums']["app_role"],
"school_id": string | null,
"school_verified_at": string | null,
"school_verified_via": string | null,
"search_tsv": unknown,
"skills": (string)[],
"staff_title": string | null,
"subjects": (string)[],
"teacher_status": Database["public"]['Enums']["teacher_status"],
"teacher_status_changed_at": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: true
        isSetofReturn: false
      } },
"confirm_attendance":
{ Args: { "p_hours"?: number,"p_initiative_id": string,"p_signup_ids"?: (string)[] }; Returns: {
              "capped": boolean,"certificate_code": string,"hours": number,"signup_id": string,"user_id": string
            }[]
                           },
"consume_telegram_link_token":
{ Args: { "p_chat_id": number,"p_telegram_user_id": number,"p_token": string,"p_username"?: string }; Returns: string
                           },
"coupon_public_info":
{ Args: { "p_token": string }; Returns: {
              "campaign_title": string,"can_redeem": boolean,"is_mine": boolean,"prize_label": Json,"redeemed_at": string,"status": Database["public"]['Enums']["coupon_status"]
            }[]
                           },
"create_committee_invite":
{ Args: { "p_institution_name": string,"p_max_uses"?: number,"p_valid_days"?: number }; Returns: string
                           },
"create_telegram_link_token":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"decide_application":
{ Args: { "p_accept": boolean,"p_application_id": string }; Returns: Database["public"]['Enums']["application_status"]
                           },
"dispute_hours":
{ Args: { "p_message": string,"p_signup_id": string }; Returns: undefined
                           },
"email_domain_allowed":
{ Args: { "p_email": string }; Returns: boolean
                           },
"enqueue_notifications":
{ Args: { "p_kind": string,"p_link": string,"p_payload": Json,"p_user_ids": (string)[] }; Returns: number
                           },
"export_my_data":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"finish_hackathon":
{ Args: { "p_hackathon_id": string,"p_places": Json }; Returns: Json
                           },
"get_my_participant_token":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"get_work":
{ Args: { "p_work_id": string }; Returns: Json
                           },
"global_search":
{ Args: { "p_limit"?: number,"p_query": string,"p_sections"?: (string)[] }; Returns: {
              "id": string,"rank": number,"section": string,"subtitle": string,"title": string,"url": string
            }[]
                           },
"grant_coordinator":
{ Args: { "p_expires_at"?: string,"p_note"?: string,"p_scope": Database["public"]['Enums']["coordinator_scope"],"p_scope_id": string,"p_user_id": string }; Returns: string
                           },
"hackathon_submissions":
{ Args: { "p_hackathon_id": string }; Returns: {
              "submitted_at": string,"team_id": string,"work_id": string
            }[]
                           },
"initiative_link":
{ Args: { "p_initiative_id": string }; Returns: string
                           },
"issue_award_certificate":
{ Args: { "p_hackathon_id"?: string,"p_kind"?: Database["public"]['Enums']["certificate_kind"],"p_title": string,"p_user_id": string }; Returns: string
                           },
"issue_launch_coupon":
{ Args: { "p_campaign_slug": string }; Returns: {
              "coupon_id": string,"redeemed_at": string,"status": Database["public"]['Enums']["coupon_status"],"token": string
            }[]
                           },
"join_initiative":
{ Args: { "p_initiative_id": string }; Returns: {
              "signup_id": string,"status": Database["public"]['Enums']["signup_status"],"waitlist_position": number
            }[]
                           },
"leave_initiative":
{ Args: { "p_initiative_id": string }; Returns: {
              "promoted": number,"status": Database["public"]['Enums']["signup_status"]
            }[]
                           },
"mark_attendance":
{ Args: { "p_allow_walk_in"?: boolean,"p_initiative_id": string,"p_participant_token"?: string,"p_present"?: boolean,"p_user_id"?: string }; Returns: {
              "avatar_preset": string,"display_name": string,"grade": number,"result": string,"signup_id": string,"status": Database["public"]['Enums']["signup_status"],"user_id": string
            }[]
                           },
"moderate_work":
{ Args: { "p_hidden": boolean,"p_reason"?: string,"p_work_id": string }; Returns: undefined
                           },
"my_profile_views":
{ Args: { "p_limit"?: number }; Returns: {
              "institution": string,"viewed_at": string
            }[]
                           },
"prepare_account_deletion":
{ Args: { "p_user_id": string }; Returns: Json
                           },
"reapply_teacher":
{ Args: { "p_school_id"?: string }; Returns: Database["public"]['Enums']["teacher_status"]
                           },
"record_guardian_consent":
{ Args: { "p_granted": boolean,"p_guardian_contact"?: string,"p_guardian_name"?: string,"p_method"?: string,"p_user_id": string }; Returns: boolean
                           },
"redeem_coupon":
{ Args: { "p_token": string }; Returns: {
              "campaign_id": string,"campaign_title": string,"holder_first_name": string,"holder_grade": number,"is_test": boolean,"reason": string,"redeemed_at": string,"redeemed_by_me": boolean,"redeemed_by_name": string,"result": Database["public"]['Enums']["scan_result"],"scan_ref": number,"seconds_since_redeemed": number
            }[]
                           },
"register_hackathon_team":
{ Args: { "p_hackathon_id": string,"p_team_id": string }; Returns: string
                           },
"reissue_certificate":
{ Args: { "p_code": string,"p_hours"?: number,"p_reason": string,"p_title"?: string }; Returns: string
                           },
"report_scan_latency":
{ Args: { "p_ms": number,"p_scan_ref": number }; Returns: undefined
                           },
"report_time_to_coupon":
{ Args: { "p_coupon_id": string,"p_ms": number,"p_src": string }; Returns: undefined
                           },
"request_account_deletion":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"request_guardian_consent":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"review_work":
{ Args: { "p_comment"?: string,"p_decision": Database["public"]['Enums']["work_status"],"p_defended"?: boolean,"p_defended_on"?: string,"p_expected"?: Database["public"]['Enums']["work_status"],"p_grade"?: number,"p_submitted_at"?: string,"p_work_id": string }; Returns: {
              "certificate_codes": (string)[],"review_id": string,"status": Database["public"]['Enums']["work_status"]
            }[]
                           },
"revoke_certificate":
{ Args: { "p_code": string,"p_reason"?: string,"p_reinstate"?: boolean }; Returns: Database["public"]['Enums']["certificate_status"]
                           },
"revoke_committee_invite":
{ Args: { "p_invite_id": string }; Returns: undefined
                           },
"revoke_committee_member":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"revoke_coordinator":
{ Args: { "p_grant_id": string }; Returns: undefined
                           },
"rotate_participant_token":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"rotate_school_join_code":
{ Args: { "p_school_id": string }; Returns: string
                           },
"run_retention":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"school_works":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_query"?: string,"p_tag"?: string,"p_type"?: Database["public"]['Enums']["work_type"] }; Returns: {
              "author_display": Database["public"]['Enums']["author_display"],"author_id": string,"author_label": string,"cover_path": string,"id": string,"reviewed_at": string,"subject": string,"summary": string,"tags": (string)[],"team_id": string,"title": string,"type": Database["public"]['Enums']["work_type"],"visibility": Database["public"]['Enums']["visibility"]
            }[]
                           },
"set_committee_visibility":
{ Args: { "p_visible": boolean }; Returns: boolean
                           },
"set_hackathon_status":
{ Args: { "p_hackathon_id": string,"p_status": Database["public"]['Enums']["hackathon_status"] }; Returns: Database["public"]['Enums']["hackathon_status"]
                           },
"set_initiative_status":
{ Args: { "p_hours"?: number,"p_initiative_id": string,"p_reason"?: string,"p_status": Database["public"]['Enums']["initiative_status"] }; Returns: Database["public"]['Enums']["initiative_status"]
                           },
"set_signup_hours":
{ Args: { "p_hours": number,"p_reason": string,"p_signup_id": string }; Returns: number
                           },
"set_student_grade":
{ Args: { "p_grade": number,"p_user_id": string }; Returns: number
                           },
"set_teacher_status":
{ Args: { "p_reason"?: string,"p_status": Database["public"]['Enums']["teacher_status"],"p_user_id": string }; Returns: Database["public"]['Enums']["teacher_status"]
                           },
"set_user_role":
{ Args: { "p_role": Database["public"]['Enums']["app_role"],"p_user_id": string }; Returns: Database["public"]['Enums']["app_role"]
                           },
"set_work_visibility":
{ Args: { "p_author_display"?: Database["public"]['Enums']["author_display"],"p_visibility"?: Database["public"]['Enums']["visibility"],"p_work_id": string }; Returns: undefined
                           },
"showcase_hackathons":
{ Args: { "p_limit"?: number }; Returns: {
              "cover_path": string,"ends_at": string,"id": string,"max_team_size": number,"min_team_size": number,"partner": Json,"registration_closes_at": string,"results": Json,"school": Json,"starts_at": string,"status": Database["public"]['Enums']["hackathon_status"],"summary": string,"teams_count": number,"title": string
            }[]
                           },
"showcase_initiative":
{ Args: { "p_initiative_id": string }; Returns: Json
                           },
"showcase_initiatives":
{ Args: { "p_format"?: Database["public"]['Enums']["initiative_format"],"p_from"?: string,"p_has_spots"?: boolean,"p_limit"?: number,"p_offset"?: number,"p_query"?: string,"p_school_id"?: string,"p_to"?: string }; Returns: {
              "adult_on_site": boolean,"capacity": number,"category": string,"cover_path": string,"curator_label": string,"ends_at": string,"format": Database["public"]['Enums']["initiative_format"],"id": string,"location": string,"organized_by_school": boolean,"organizer_label": string,"registered_count": number,"school": Json,"spots_left": number,"starts_at": string,"status": Database["public"]['Enums']["initiative_status"],"summary": string,"tags": (string)[],"title": string
            }[]
                           },
"showcase_work":
{ Args: { "p_work_id": string }; Returns: Json
                           },
"showcase_works":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_query"?: string,"p_school_id"?: string,"p_subject"?: string,"p_tag"?: string,"p_type"?: Database["public"]['Enums']["work_type"] }; Returns: {
              "author_display": Database["public"]['Enums']["author_display"],"author_label": string,"cover_path": string,"defended": boolean,"id": string,"reviewed_at": string,"school": Json,"subject": string,"summary": string,"tags": (string)[],"title": string,"type": Database["public"]['Enums']["work_type"]
            }[]
                           },
"signup_details":
{ Args: { "p_initiative_id"?: string }; Returns: {
              "dispute_message": string,"hours": number,"signup_id": string
            }[]
                           },
"staff_export_campaign":
{ Args: { "p_campaign_id": string }; Returns: {
              "coordinator": string,"entry_source": string,"holder_grade": number,"is_test": boolean,"issued_at": string,"redeemed_at": string,"short_code": string,"status": Database["public"]['Enums']["coupon_status"],"time_to_coupon_ms": number
            }[]
                           },
"staff_find_coupons":
{ Args: { "p_campaign_id": string,"p_query": string }; Returns: Json
                           },
"staff_issue_probe_coupon":
{ Args: { "p_campaign_id": string }; Returns: {
              "coupon_id": string,"short_code": string,"token": string
            }[]
                           },
"staff_set_campaign_switches":
{ Args: { "p_campaign_id": string,"p_issuance_paused"?: boolean,"p_status"?: Database["public"]['Enums']["campaign_status"] }; Returns: Json
                           },
"stats":
{ Args: { "p_school_id"?: string }; Returns: Json
                           },
"student_guardian":
{ Args: { "p_user_id": string }; Returns: {
              "guardian_contact": string,"guardian_name": string
            }[]
                           },
"submit_hackathon_materials":
{ Args: { "p_hackathon_id": string,"p_team_id": string,"p_work_id": string }; Returns: undefined
                           },
"submit_school_join_code":
{ Args: { "p_join_code": string }; Returns: boolean
                           },
"submit_work":
{ Args: { "p_reviewer_id"?: string,"p_work_id": string }; Returns: Database["public"]['Enums']["work_status"]
                           },
"telegram_user_context":
{ Args: { "p_telegram_user_id": number }; Returns: Json
                           },
"touch_activity":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"transfer_team_ownership":
{ Args: { "p_new_owner": string,"p_team_id": string }; Returns: undefined
                           },
"verify_certificate":
{ Args: { "p_code": string }; Returns: {
              "code": string,"holder": string,"hours": number,"issued_at": string,"kind": Database["public"]['Enums']["certificate_kind"],"partners": Json,"revoked_at": string,"revoked_reason": string,"school": Json,"signatory": Json,"status": Database["public"]['Enums']["certificate_status"],"title": string
            }[]
                           },
"verify_student_membership":
{ Args: { "p_user_id": string,"p_verified"?: boolean }; Returns: boolean
                           },
"void_coupon":
{ Args: { "p_coupon_id": string,"p_reason"?: string,"p_reinstate"?: boolean }; Returns: Database["public"]['Enums']["coupon_status"]
                           },
"withdraw_application":
{ Args: { "p_application_id": string }; Returns: Database["public"]['Enums']["application_status"]
                           },
"withdraw_work":
{ Args: { "p_work_id": string }; Returns: Database["public"]['Enums']["work_status"]
                           }
          }
          Enums: {
            "app_role": "student"|"teacher"|"school_admin"|"committee"|"admin","application_status": "pending"|"accepted"|"declined"|"withdrawn","author_display": "name"|"pseudonym"|"anonymous","campaign_mode": "test"|"live","campaign_status": "draft"|"live"|"closed","certificate_kind": "participation"|"volunteer_hours"|"project_defense"|"hackathon"|"award","certificate_status": "issued"|"revoked","coordinator_scope": "school"|"initiative"|"campaign","coupon_status": "active"|"redeemed"|"void","hackathon_status": "announced"|"registration_open"|"in_progress"|"judging"|"finished","initiative_format": "offline"|"online"|"hybrid","initiative_status": "draft"|"pending_approval"|"published"|"cancelled"|"completed","scan_result": "redeemed"|"already_used"|"invalid"|"not_authorized"|"campaign_closed","signup_status": "registered"|"waitlisted"|"cancelled"|"attended"|"no_show","teacher_status": "none"|"pending"|"verified"|"rejected"|"revoked","visibility": "private"|"school"|"public","work_status": "draft"|"submitted"|"needs_revision"|"reviewed","work_type": "project"|"research"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "app_role": ["student", "teacher", "school_admin", "committee", "admin"],"application_status": ["pending", "accepted", "declined", "withdrawn"],"author_display": ["name", "pseudonym", "anonymous"],"campaign_mode": ["test", "live"],"campaign_status": ["draft", "live", "closed"],"certificate_kind": ["participation", "volunteer_hours", "project_defense", "hackathon", "award"],"certificate_status": ["issued", "revoked"],"coordinator_scope": ["school", "initiative", "campaign"],"coupon_status": ["active", "redeemed", "void"],"hackathon_status": ["announced", "registration_open", "in_progress", "judging", "finished"],"initiative_format": ["offline", "online", "hybrid"],"initiative_status": ["draft", "pending_approval", "published", "cancelled", "completed"],"scan_result": ["redeemed", "already_used", "invalid", "not_authorized", "campaign_closed"],"signup_status": ["registered", "waitlisted", "cancelled", "attended", "no_show"],"teacher_status": ["none", "pending", "verified", "rejected", "revoked"],"visibility": ["private", "school", "public"],"work_status": ["draft", "submitted", "needs_revision", "reviewed"],"work_type": ["project", "research"]
          }
        }
} as const
