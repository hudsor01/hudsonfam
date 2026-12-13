import "server-only";
import type { BetterAuthOptions } from "better-auth";
import { after } from "next/server";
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
  sendResetPassword: async ({ user, url, token }, request) => {
    await sendAuthEmail("reset", { user, url, token }, request);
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
  // D-28: never awaited and never rejects. A signed-out /send-verification-email
  // only sends for an existing unverified account and rethrows send errors, so
  // awaiting here would reveal that account through an error or a slower
  // response. The send runs after the response; failures are logged only
  // (sendAuthEmail already logs the reason), matching the reset path (D-22).
  sendVerificationEmail: async ({ user, url, token }, request) => {
    after(() =>
      sendAuthEmail("verify", { user, url, token }, request).catch(() => {
        console.error("[email] verification send failed in background");
      }),
    );
  },
} satisfies NonNullable<BetterAuthOptions["emailVerification"]>;

// Better Auth hands sign-up, sign-in and reset sends to Next's after() so the
// response returns before Resend is called (forgot-password timing does not
// reveal account existence, D-22). Verification sends also defer through
// after() above (D-28).
export const advancedOptions = {
  backgroundTasks: { handler: (promise: Promise<unknown>) => after(promise) },
} satisfies NonNullable<BetterAuthOptions["advanced"]>;

// Linking relies on Better Auth's native default (requireLocalEmailVerified is
// true): a Google sign-in only links into an existing user whose email is
// already verified, otherwise it lands on /login?error=account_not_linked
// (D-17, D-26). Do not set the deprecated option or any trusted-provider list.
export const accountOptions = {
  accountLinking: { enabled: true },
} satisfies NonNullable<BetterAuthOptions["account"]>;
