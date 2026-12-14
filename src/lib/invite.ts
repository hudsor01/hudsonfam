import prisma from "@/lib/prisma";

/** httpOnly invite cookie; read only by the Better Auth hooks. */
export const INVITE_COOKIE = "hf_invite";
/** Covers /api/auth/sign-up/email and /api/auth/callback/google (D-02). */
export const INVITE_COOKIE_PATH = "/api/auth";
export const INVITE_COOKIE_MAX_AGE_SECONDS = 3600;
/** A claim (usedAt set, never finalized) older than this is reclaimable. */
export const INVITE_RESERVATION_MS = 5 * 60_000;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function inviteCookieMaxAge(expiresAt: Date, now: Date = new Date()): number {
  return Math.max(
    0,
    Math.min(
      INVITE_COOKIE_MAX_AGE_SECONDS,
      Math.floor((expiresAt.getTime() - now.getTime()) / 1000),
    ),
  );
}

/**
 * Pending-invite filter for the owner's list. Matches every invite that can
 * still be claimed (including an abandoned reservation, which classifyInvite
 * treats as valid after INVITE_RESERVATION_MS) so the owner can see and revoke
 * any working link. consumedAt marks an invite as consumed; usedById null never
 * means unconsumed, because the SET NULL foreign key clears it when the user is
 * deleted. A non-null usedById also counts as consumed (finalize writes both).
 */
export function pendingInviteWhere(now: Date = new Date()) {
  return { consumedAt: null, usedById: null, expiresAt: { gt: now } };
}

export type InviteState =
  | { kind: "valid"; email: string; expiresAt: Date }
  | { kind: "used" }
  | { kind: "expired" }
  | { kind: "none" };

/** Read-only classification for the signup page and invite cookie action. */
export async function classifyInvite(
  token: string | null | undefined,
  now: Date = new Date(),
): Promise<InviteState> {
  if (!token) return { kind: "none" };
  const invite = await prisma.inviteToken.findUnique({ where: { token } });
  if (!invite || !invite.email || !invite.email.trim()) return { kind: "none" };

  if (invite.consumedAt || invite.usedById) return { kind: "used" };
  const reservationCutoff = now.getTime() - INVITE_RESERVATION_MS;
  if (invite.usedAt && invite.usedAt.getTime() > reservationCutoff) {
    return { kind: "used" };
  }
  if (invite.expiresAt.getTime() <= now.getTime()) return { kind: "expired" };

  return { kind: "valid", email: normalizeEmail(invite.email), expiresAt: invite.expiresAt };
}
