export type InviteStatus = 'active' | 'expired' | 'used' | 'revoked'

type Invite = { revoked_at: string | null; expires_at: string; used_count: number; max_uses: number }

/** Revoked and used up are final, so they win over the date. */
export function inviteStatus(invite: Invite, now = Date.now()): InviteStatus {
  if (invite.revoked_at) return 'revoked'
  if (invite.used_count >= invite.max_uses) return 'used'
  return Date.parse(invite.expires_at) <= now ? 'expired' : 'active'
}
