"use server";

import { cookies } from "next/headers";
import { AUTH_ERROR_CODES } from "@/lib/auth-errors";
import {
  INVITE_COOKIE,
  INVITE_COOKIE_PATH,
  classifyInvite,
  inviteCookieMaxAge,
} from "@/lib/invite";
import { inviteTokenSchema } from "@/lib/schemas";

export type StartInviteSignupResult =
  | { ok: true }
  | {
      ok: false;
      code:
        | typeof AUTH_ERROR_CODES.INVITE_REQUIRED
        | typeof AUTH_ERROR_CODES.INVITE_USED
        | typeof AUTH_ERROR_CODES.INVITE_EXPIRED;
    };

/**
 * Re-validate the invite and hand its token to the Better Auth gate via the
 * httpOnly `hf_invite` cookie (D-02). Called right before signUp.email /
 * signIn.social. Read-only: the invite is consumed only by the auth hook (D-05).
 */
export async function startInviteSignup(token: string): Promise<StartInviteSignupResult> {
  const parsedToken = inviteTokenSchema.safeParse(token);
  if (!parsedToken.success) {
    return { ok: false, code: AUTH_ERROR_CODES.INVITE_REQUIRED };
  }

  const state = await classifyInvite(parsedToken.data);

  if (state.kind === "used") return { ok: false, code: AUTH_ERROR_CODES.INVITE_USED };
  if (state.kind === "expired") return { ok: false, code: AUTH_ERROR_CODES.INVITE_EXPIRED };
  if (state.kind !== "valid") return { ok: false, code: AUTH_ERROR_CODES.INVITE_REQUIRED };

  // Lax survives the top-level Google redirect back to /api/auth/callback/google;
  // maxAge never exceeds one hour or the invite's own expiry.
  (await cookies()).set(INVITE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: INVITE_COOKIE_PATH,
    maxAge: inviteCookieMaxAge(state.expiresAt),
  });

  return { ok: true };
}
