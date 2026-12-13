import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { admin, oAuthProxy } from "better-auth/plugins";
import { createAuthMiddleware } from "better-auth/api";
import { after } from "next/server";
import prisma from "@/lib/prisma";
import {
  accountOptions,
  emailAndPasswordOptions,
  emailVerificationOptions,
} from "@/lib/auth-email";
import { resolveAuthOrigins } from "@/lib/auth-origins";
import {
  guardAuthPaths,
  guardOAuthProxyCallback,
  inviteFinalizeAfter,
  inviteGateBefore,
  ownerPromoteOnSession,
  stripOAuthTokens,
  type HookCtx,
} from "@/lib/auth-hooks";

// Base URL + trusted origins per environment (D-20): production uses
// PRODUCTION_URL (the apex, the one registered Google callback host) and the canonical apex/www
// hosts; Vercel previews use their own branch alias / deployment host from
// Vercel system env (no per-branch config); localhost is trusted only outside
// production builds.
const authOrigins = resolveAuthOrigins(process.env);

export const auth = betterAuth({
  baseURL: authOrigins.baseURL,
  trustedOrigins: authOrigins.trustedOrigins,
  // Exact-path 404s for the OAuth proxy hand-off routes: /oauth-proxy-callback
  // everywhere, plus /callback/google/oauth-proxy on production (which only
  // forwards preview profiles from its /callback/:id hook). Case or
  // percent-encoded variants of the latter are not matched here; they reach
  // guardOAuthProxyCallback and the plugin's provider check (auth-origins.ts).
  disabledPaths: authOrigins.disabledPaths,
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: emailAndPasswordOptions,
  emailVerification: emailVerificationOptions,
  account: accountOptions,
  // Better Auth hands sign-up, sign-in and reset sends to Next's after() so the
  // response returns before Resend is called (forgot-password timing does not
  // reveal account existence, D-22); /send-verification-email still awaits its
  // send, so /verify's resend gets honest failures.
  advanced: {
    backgroundTasks: { handler: (promise) => after(promise) },
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
    },
  },
  plugins: [
    admin({
      defaultRole: "member",
    }),
    // Preview Google sign-in goes through production's registered callback and
    // back to the preview, where the account is created (so the hf_invite gate
    // still runs there). Production skips the proxy for same-origin sign-ins.
    // Production and previews must run the same Better Auth version: the
    // state/profile encryption and hand-off path differ between 1.6 and 1.7.
    ...(authOrigins.oAuthProxy
      ? [oAuthProxy(authOrigins.oAuthProxyOptions)]
      : []),
  ],
  // AUTHZ-08: shared DB-backed rate limiting (memory storage does nothing on
  // serverless). Uses the rateLimit table applied in 44-03. Enabled stays at the
  // default (production builds only). /get-session is exempt so session reads
  // never write rows.
  rateLimit: {
    storage: "database",
    customRules: { "/get-session": false },
  },
  databaseHooks: {
    // D-14: Google tokens are unused (nothing in src reads account.accessToken,
    // refreshToken or idToken), so they are nulled on every write.
    account: {
      create: { before: stripOAuthTokens },
      update: { before: stripOAuthTokens },
    },
    user: {
      create: {
        // Invite gate (AUTHZ-01/02): fires for email sign-up AND OAuth account
        // creation; throws INVITE_* codes, forces role "member" (D-10).
        before: (user, ctx) => inviteGateBefore(user, ctx as HookCtx),
        // Records usedById on the claimed invite; promotes verified OWNER_EMAIL.
        after: (user, ctx) => inviteFinalizeAfter(user, ctx as HookCtx),
      },
    },
    // Self-heal the owner role on sign-in too. The create hook above only fires
    // when a user is first created — a user RESTORED from a backup (or one that
    // existed before OWNER_EMAIL was configured) links via OAuth without ever
    // running it, leaving the owner stuck as "member". This idempotent check
    // promotes on session creation, writing only when the role is actually wrong.
    // Promotion requires emailVerified === true (D-16), so an email/password
    // sign-up for OWNER_EMAIL can never claim the owner role.
    session: {
      create: {
        after: async (session) => {
          await ownerPromoteOnSession(session);
        },
      },
    },
  },
  // Every /admin/* endpoint is disabled for every caller (D-12, AUTHZ-03); the
  // admin plugin stays for its role/banned schema and BANNED_USER session block.
  // /sign-up/email needs a valid invite for the submitted email before Better
  // Auth's user-exists check runs (enumeration guard, T-41-05).
  // The hand-off route /callback/:id/oauth-proxy needs a pending OAuth state
  // bound to this browser's signed state cookie (single use, no replay or
  // login CSRF; D-20).
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      await guardOAuthProxyCallback(ctx);
      await guardAuthPaths(ctx as HookCtx);
    }),
  },
  // OAuth callback errors land on the branded /login page, never /api/auth/error.
  onAPIError: {
    errorURL: "/login",
  },
  // No session cookie cache (D-15): every getSession hits the DB, so deleting
  // session rows (ban / role change) takes effect on the next request.
});

export type Session = typeof auth.$Infer.Session;
