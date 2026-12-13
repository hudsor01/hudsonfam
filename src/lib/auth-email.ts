import "server-only";
import type { BetterAuthOptions } from "better-auth";
import { sendAuthEmail } from "@/lib/email";

// Shared Better Auth option objects. auth.ts and the memoryAdapter tests both
// import these, so the tests run the production options.

export const emailAndPasswordOptions = {
  enabled: true,
  // D-12: sign-up creates no session until the email is verified.
  requireEmailVerification: true,
  // D-11/D-25: explicit even though 3600 is the default.
  resetPasswordTokenExpiresIn: 3600,
  // D-25: a reset signs the user out everywhere.
  revokeSessionsOnPasswordReset: true,
  sendResetPassword: async ({ user, url, token }) => {
    await sendAuthEmail("reset", { user, url, token });
  },
} satisfies NonNullable<BetterAuthOptions["emailAndPassword"]>;

export const emailVerificationOptions = {
  // D-11/D-25: Better Auth defaults to 3600; the verify link lives 24 h.
  expiresIn: 86400,
  sendOnSignUp: true,
  // D-13: an unverified user with the right password gets a fresh link.
  sendOnSignIn: true,
  // D-14: the verify link signs the user in.
  autoSignInAfterVerification: true,
  // sendAuthEmail rewrites callbackURL to /verify/complete (D-24).
  sendVerificationEmail: async ({ user, url, token }) => {
    await sendAuthEmail("verify", { user, url, token });
  },
} satisfies NonNullable<BetterAuthOptions["emailVerification"]>;

// Linking relies on Better Auth's native default (requireLocalEmailVerified is
// true): a Google sign-in only links into an existing user whose email is
// already verified, otherwise it lands on /login?error=account_not_linked
// (D-17, D-26). Do not set the deprecated option or any trusted-provider list.
export const accountOptions = {
  accountLinking: { enabled: true },
} satisfies NonNullable<BetterAuthOptions["account"]>;
