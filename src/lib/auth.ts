import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { admin } from "better-auth/plugins";
import { createAuthMiddleware } from "better-auth/api";
import prisma from "@/lib/prisma";
import {
  guardAuthPaths,
  inviteFinalizeAfter,
  inviteGateBefore,
  ownerPromoteOnSession,
  type HookCtx,
} from "@/lib/auth-hooks";

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  // Both the apex and www are valid origins (the non-canonical one 308-redirects
  // to the canonical). Without this, better-auth only trusts baseURL's origin and
  // rejects sign-in requests from the other host with a 403 on /api/auth/sign-in/*.
  // localhost is dev-only — never a trusted origin in production.
  trustedOrigins: [
    "https://thehudsonfam.com",
    "https://www.thehudsonfam.com",
    ...(process.env.NODE_ENV !== "production" ? ["http://localhost:3000"] : []),
  ],
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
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
  ],
  databaseHooks: {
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
  hooks: {
    before: createAuthMiddleware(async (ctx) => guardAuthPaths(ctx as HookCtx)),
  },
  // OAuth callback errors land on the branded /login page, never /api/auth/error.
  onAPIError: {
    errorURL: "/login",
  },
  // No session cookie cache (D-15): every getSession hits the DB, so deleting
  // session rows (ban / role change) takes effect on the next request.
});

export type Session = typeof auth.$Infer.Session;
