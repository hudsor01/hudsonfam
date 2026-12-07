// Better Auth hook functions, kept out of auth.ts so they are unit-testable
// without initializing a Better Auth instance. Do not import "@/lib/auth" here.
import { APIError } from "better-auth/api";
import { symmetricDecrypt, type SymmetricDecryptOptions } from "better-auth/crypto";
import prisma from "@/lib/prisma";
import { AUTH_ERROR_CODES } from "@/lib/auth-errors";
import { OAUTH_PROXY_CALLBACK_PATH } from "@/lib/auth-origins";
import {
  INVITE_COOKIE,
  INVITE_COOKIE_PATH,
  INVITE_RESERVATION_MS,
  classifyInvite,
  normalizeEmail,
} from "@/lib/invite";

export type HookCtx =
  | {
      path?: string;
      body?: unknown;
      getCookie?: (key: string) => string | null | undefined;
      setCookie?: (key: string, value: string, opts?: Record<string, unknown>) => unknown;
      request?: Request;
      headers?: Headers;
    }
  | null
  | undefined;

/** message === code (space-free) so 1.6.12 and 1.7.29 both redirect with ?error=CODE. */
export function inviteError(code: string) {
  return APIError.from("FORBIDDEN", { code, message: code });
}

export function readInviteCookie(ctx: HookCtx): string | null {
  if (!ctx) return null;
  const direct = ctx.getCookie?.(INVITE_COOKIE);
  if (direct) return direct;
  const raw = ctx.request?.headers.get("cookie") ?? ctx.headers?.get("cookie");
  const match = raw?.match(new RegExp(`(?:^|;\\s*)${INVITE_COOKIE}=([^;]+)`));
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function isOwnerEmail(email: string): boolean {
  const owner = process.env.OWNER_EMAIL;
  if (!owner || !owner.trim()) return false;
  return normalizeEmail(email) === normalizeEmail(owner);
}

/**
 * hooks.before guard (D-12, AUTHZ-03): every /admin/* endpoint is disabled for
 * every caller, including the owner.
 *
 * /sign-up/email (T-41-05, D-13): Better Auth checks whether the email already
 * has an account before databaseHooks run, so the invite must be fully validated
 * here. Only the holder of a valid invite for email X ever reaches the
 * user-exists response, and only for X.
 */
export async function guardAuthPaths(ctx: HookCtx): Promise<void> {
  const path = ctx?.path ?? "";
  if (path.startsWith("/admin/")) {
    throw APIError.from("FORBIDDEN", {
      code: AUTH_ERROR_CODES.ADMIN_ENDPOINTS_DISABLED,
      message: AUTH_ERROR_CODES.ADMIN_ENDPOINTS_DISABLED,
    });
  }
  if (path !== "/sign-up/email") return;

  const state = await classifyInvite(readInviteCookie(ctx));
  switch (state.kind) {
    case "none":
      throw inviteError(AUTH_ERROR_CODES.INVITE_REQUIRED);
    case "used":
      throw inviteError(AUTH_ERROR_CODES.INVITE_USED);
    case "expired":
      throw inviteError(AUTH_ERROR_CODES.INVITE_EXPIRED);
  }
  const email = (ctx?.body as { email?: unknown } | undefined)?.email;
  if (typeof email !== "string" || normalizeEmail(email) !== state.email) {
    throw inviteError(AUTH_ERROR_CODES.INVITE_EMAIL_MISMATCH);
  }
}

export type ProxyCallbackCtx = {
  path?: string;
  query?: unknown;
  getSignedCookie: (key: string, secret: string) => Promise<string | false | null>;
  redirect: (url: string) => unknown;
  context: {
    secret: string;
    secretConfig: SymmetricDecryptOptions["key"];
    createAuthCookie: (name: string) => { name: string };
    internalAdapter: { findVerificationValue: (identifier: string) => Promise<unknown> };
    options: { onAPIError?: { errorURL?: string } };
  };
};

/**
 * hooks.before guard for the oAuthProxy hand-off (D-20). Better Auth 1.6.12's
 * /oauth-proxy-callback turns any unexpired encrypted profile into a session:
 * it skips the state-cookie check and swallows the "state already used" error.
 * This restores what the core /callback/:id enforces: the profile's OAuth
 * state must still be pending (single use) and must match the signed state
 * cookie this browser got when it started the sign-in (no replay from another
 * browser, no login CSRF). Undecryptable profiles fall through to the plugin,
 * which rejects them.
 */
export async function guardOAuthProxyCallback(ctx: ProxyCallbackCtx): Promise<void> {
  if (ctx.path !== OAUTH_PROXY_CALLBACK_PATH) return;
  const profile = (ctx.query as { profile?: unknown } | undefined)?.profile;
  if (typeof profile !== "string" || !profile) return;

  let payload: { state?: unknown; errorURL?: unknown };
  try {
    payload = JSON.parse(
      await symmetricDecrypt({ key: ctx.context.secretConfig, data: profile }),
    ) as typeof payload;
  } catch {
    return;
  }

  const state = typeof payload?.state === "string" ? payload.state : "";
  const stateCookie = ctx.context.createAuthCookie("state");
  const bound = state
    ? await ctx.getSignedCookie(stateCookie.name, ctx.context.secret)
    : null;
  const pending = bound === state
    ? await ctx.context.internalAdapter.findVerificationValue(state)
    : null;
  if (state && bound === state && pending) return;

  const errorURL =
    (typeof payload?.errorURL === "string" && payload.errorURL) ||
    ctx.context.options.onAPIError?.errorURL ||
    "/login";
  const sep = errorURL.includes("?") ? "&" : "?";
  throw ctx.redirect(`${errorURL}${sep}error=state_mismatch`);
}

/**
 * databaseHooks.user.create.before — runs for email sign-up and OAuth account
 * creation. Fails closed; the token comes only from the httpOnly cookie.
 */
export async function inviteGateBefore(
  user: { email: string; emailVerified?: boolean | null },
  ctx: HookCtx,
): Promise<{ data: { role: string } }> {
  // D-16: verified OWNER_EMAIL (Google) bypasses the gate for disaster recovery.
  if (user.emailVerified === true && isOwnerEmail(user.email)) return { data: { role: "owner" } };

  if (!ctx) throw inviteError(AUTH_ERROR_CODES.INVITE_REQUIRED);
  const token = readInviteCookie(ctx);
  if (!token) throw inviteError(AUTH_ERROR_CODES.INVITE_REQUIRED);

  const invite = await prisma.inviteToken.findUnique({ where: { token } });
  if (!invite || !invite.email || !invite.email.trim()) {
    throw inviteError(AUTH_ERROR_CODES.INVITE_REQUIRED);
  }

  const now = new Date();
  if (invite.expiresAt.getTime() <= now.getTime()) {
    throw inviteError(AUTH_ERROR_CODES.INVITE_EXPIRED);
  }
  // D-03: checked before claiming so a wrong Google account does not burn the invite.
  if (normalizeEmail(invite.email) !== normalizeEmail(user.email)) {
    throw inviteError(AUTH_ERROR_CODES.INVITE_EMAIL_MISMATCH);
  }

  // D-04: single conditional UPDATE. This write is outside Better Auth's
  // transaction, so it is a reservation (usedAt) that becomes reclaimable after
  // INVITE_RESERVATION_MS if user creation fails before finalize sets usedById.
  const { count } = await prisma.inviteToken.updateMany({
    where: {
      token,
      expiresAt: { gt: now },
      OR: [
        { usedAt: null },
        { usedById: null, usedAt: { lt: new Date(now.getTime() - INVITE_RESERVATION_MS) } },
      ],
    },
    data: { usedAt: now },
  });
  if (count !== 1) throw inviteError(AUTH_ERROR_CODES.INVITE_USED);

  // D-10: invites only ever create members, regardless of invite.role.
  return { data: { role: "member" } };
}

/** databaseHooks.user.create.after — owner promotion or invite finalize. */
export async function inviteFinalizeAfter(
  user: { id: string; email: string; emailVerified?: boolean | null; role?: string | null },
  ctx: HookCtx,
): Promise<void> {
  if (user.emailVerified === true && isOwnerEmail(user.email)) {
    if (user.role !== "owner") {
      await prisma.user.update({ where: { id: user.id }, data: { role: "owner" } });
    }
    return;
  }

  const token = readInviteCookie(ctx);
  if (!token) return;
  try {
    await prisma.inviteToken.updateMany({
      where: { token, usedById: null },
      data: { usedById: user.id },
    });
    ctx?.setCookie?.(INVITE_COOKIE, "", { maxAge: 0, path: INVITE_COOKIE_PATH });
  } catch (err) {
    // Invite is email-bound and the email is now taken; residual risk is nil.
    console.error("[auth] invite finalize failed", err);
  }
}

/**
 * databaseHooks.session.create.after — self-heal the owner role for a user
 * restored from backup (create hook never ran). Requires a verified email (D-16).
 */
export async function ownerPromoteOnSession(session: { userId: string }): Promise<void> {
  if (!process.env.OWNER_EMAIL?.trim()) return;
  const u = await prisma.user.findUnique({ where: { id: session.userId } });
  if (u && u.emailVerified === true && isOwnerEmail(u.email) && u.role !== "owner") {
    await prisma.user.update({ where: { id: u.id }, data: { role: "owner" } });
  }
}
