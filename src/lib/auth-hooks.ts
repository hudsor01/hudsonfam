// Better Auth hook functions, kept out of auth.ts so they are unit-testable
// without initializing a Better Auth instance. Do not import "@/lib/auth" here.
import "server-only";
import { hkdfSync } from "node:crypto";
import { getAuthStateVerificationIdentifier } from "better-auth";
import { APIError } from "better-auth/api";
import { symmetricDecrypt, type SymmetricDecryptOptions } from "better-auth/crypto";
import prisma from "@/lib/prisma";
import { errorCode } from "@/lib/error-summary";
import { AUTH_ERROR_CODES } from "@/lib/auth-errors";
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

/** message === code (space-free) so Better Auth redirects with ?error=CODE. */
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

export function isOwnerEmail(email: string): boolean {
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
    isTrustedOrigin: (url: string, settings?: { allowRelativePaths: boolean }) => boolean;
    options: { onAPIError?: { errorURL?: string } };
  };
};

/**
 * The oAuthProxy completion route as hook ctx.path reports it: Better Auth
 * passes the route template (endpoint.path), not the concrete URL path.
 */
export const OAUTH_PROXY_COMPLETION_ROUTE = "/callback/:id/oauth-proxy";

type ProxyKeyPurpose = "oauth-proxy-profile" | "oauth-proxy-package" | "oauth-proxy-state";

const PURPOSE_KEY_SALT = "better-auth:oauth-encryption:v1";

function derivePurposeSecret(secret: string, purpose: ProxyKeyPurpose): string {
  return Buffer.from(
    hkdfSync("sha256", secret, PURPOSE_KEY_SALT, `better-auth:${purpose}:v1`, 32),
  ).toString("hex");
}

/**
 * Mirrors the non-exported derivePurposeKey of the better-auth version pinned
 * in package.json
 * (dist/crypto/purpose.mjs): standard HKDF-SHA256 (no custom crypto) with the
 * upstream salt and info, 32 bytes, hex. A versioned secret config keeps its
 * shape and currentVersion with every key (and legacySecret) derived. A parity
 * test against the upstream module trips on any upstream change.
 */
export function deriveProxyKey(
  secret: SymmetricDecryptOptions["key"],
  purpose: ProxyKeyPurpose,
): SymmetricDecryptOptions["key"] {
  if (typeof secret === "string") return derivePurposeSecret(secret, purpose);
  return {
    keys: new Map(
      Array.from(secret.keys, ([version, value]) => [version, derivePurposeSecret(value, purpose)]),
    ),
    currentVersion: secret.currentVersion,
    ...(secret.legacySecret && {
      legacySecret: derivePurposeSecret(secret.legacySecret, purpose),
    }),
  };
}

/**
 * hooks.before guard for the oAuthProxy hand-off (D-20), written against
 * the pinned Better Auth version (package.json); the deriveProxyKey parity test
 * in src/__tests__/lib/auth-oauth-proxy.test.ts is the upgrade tripwire. The hand-off lands on the completion route
 * /callback/:id/oauth-proxy, whose profile is encrypted with the HKDF
 * "oauth-proxy-profile" purpose key, and pending OAuth states are stored under
 * `auth-state:` identifiers (getAuthStateVerificationIdentifier). 1.7 consumes
 * the state (single use) but still skips the browser binding
 * (`skipStateCookieCheck: true`), so any unexpired profile for a pending state
 * becomes a session in whichever browser opens the URL. This restores what the
 * core /callback/:id enforces: the profile's OAuth state must still be pending
 * and must match the signed state cookie this browser got when it started the
 * sign-in (no leaked-URL replay from another browser, no login CSRF).
 * Undecryptable profiles fall through to the plugin, which rejects them. The
 * deprecated /oauth-proxy-callback is disabled in every environment (D-13), so
 * it needs no guard.
 */
export async function guardOAuthProxyCallback(ctx: ProxyCallbackCtx): Promise<void> {
  if (ctx.path !== OAUTH_PROXY_COMPLETION_ROUTE) return;
  const profile = (ctx.query as { profile?: unknown } | undefined)?.profile;
  if (typeof profile !== "string" || !profile) return;

  let payload: { state?: unknown; errorURL?: unknown };
  try {
    payload = JSON.parse(
      await symmetricDecrypt({
        key: deriveProxyKey(ctx.context.secretConfig, "oauth-proxy-profile"),
        data: profile,
      }),
    ) as typeof payload;
  } catch {
    return;
  }

  const state = typeof payload?.state === "string" ? payload.state : "";
  const stateCookie = ctx.context.createAuthCookie("state");
  const bound = state
    ? await ctx.getSignedCookie(stateCookie.name, ctx.context.secret)
    : null;
  // With database state storage (no secondaryStorage) the plugin's own state
  // parse also rejects a missing auth-state row with state_mismatch, but only
  // after its provider and payload-age checks; this check rejects first and
  // does not depend on that upstream path.
  const pending = bound === state
    ? await ctx.context.internalAdapter.findVerificationValue(
        getAuthStateVerificationIdentifier(state),
      )
    : null;
  if (state && bound === state && pending) return;

  // The payload is sealed with the server secret and its errorURL passed the
  // sign-in origin check, but the redirect target is re-checked here against
  // trustedOrigins (same rule as that check) so it never relies on upstream state.
  const payloadErrorURL = typeof payload?.errorURL === "string" ? payload.errorURL : "";
  const errorURL =
    (payloadErrorURL &&
      ctx.context.isTrustedOrigin(payloadErrorURL, { allowRelativePaths: true }) &&
      payloadErrorURL) ||
    ctx.context.options.onAPIError?.errorURL ||
    "/login";
  throw ctx.redirect(withErrorParam(errorURL, "state_mismatch"));
}

/** Appends ?error=CODE (or &error=CODE) before any #fragment, as Better Auth's redirectOnError does. */
function withErrorParam(url: string, code: string): string {
  const hashAt = url.indexOf("#");
  const base = hashAt === -1 ? url : url.slice(0, hashAt);
  const hash = hashAt === -1 ? "" : url.slice(hashAt);
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}error=${encodeURIComponent(code)}${hash}`;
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
  // INVITE_RESERVATION_MS if user creation fails before finalize sets consumedAt.
  // Every branch requires consumedAt null: usedById alone cannot prove an invite
  // is unconsumed (the SET NULL FK clears it when the user is deleted).
  const { count } = await prisma.inviteToken.updateMany({
    where: {
      token,
      consumedAt: null,
      usedById: null,
      expiresAt: { gt: now },
      OR: [
        { usedAt: null },
        { usedAt: { lt: new Date(now.getTime() - INVITE_RESERVATION_MS) } },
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
      where: { token, consumedAt: null },
      data: { usedById: user.id, consumedAt: new Date() },
    });
    ctx?.setCookie?.(INVITE_COOKIE, "", { maxAge: 0, path: INVITE_COOKIE_PATH });
  } catch (err) {
    // Invite is email-bound and the email is now taken; residual risk is nil.
    // 50 IN-05: a code only. A Prisma message can render the query arguments,
    // which here include the invite token.
    console.error("[auth] invite finalize failed", { code: errorCode(err) });
  }
}

/**
 * D-14: Google tokens are never used by the app; null them on every account
 * create/update (sign-in, link, oAuthProxy hand-off). Columns stay; existing
 * values are cleared once by the owner after deploy (44-16).
 */
export const NULL_OAUTH_TOKENS = {
  accessToken: null,
  refreshToken: null,
  idToken: null,
  accessTokenExpiresAt: null,
  refreshTokenExpiresAt: null,
} as const;

/** databaseHooks.account.{create,update}.before — drops OAuth tokens before the write. */
export async function stripOAuthTokens(): Promise<{ data: typeof NULL_OAUTH_TOKENS }> {
  return { data: { ...NULL_OAUTH_TOKENS } };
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
