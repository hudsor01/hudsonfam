import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const { afterSpy } = vi.hoisted(() => ({ afterSpy: vi.fn() }));

vi.mock('@/lib/prisma', () => ({ default: {} }));
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: afterSpy,
}));

import { auth } from '@/lib/auth';
import { OAUTH_PROXY_COMPLETION_PATHS } from '@/lib/auth-origins';
import { stripOAuthTokens } from '@/lib/auth-hooks';

// D-13 tripwire: production disables each provider's canonical
// /callback/:id/oauth-proxy path. A provider added to socialProviders without a
// matching entry would leave its completion route served on production.
describe('auth config', () => {
  it('lists a disabled completion path for every configured social provider', () => {
    const ids = Object.keys(auth.options.socialProviders ?? {});
    expect(ids.length).toBeGreaterThan(0);
    expect([...OAUTH_PROXY_COMPLETION_PATHS].sort()).toEqual(
      ids.map((id) => `/callback/${id}/oauth-proxy`).sort(),
    );
  });

  it('strips OAuth tokens on account create and update (D-14)', () => {
    const account = auth.options.databaseHooks?.account;
    expect(account?.create?.before).toBe(stripOAuthTokens);
    expect(account?.update?.before).toBe(stripOAuthTokens);
  });

  it('uses database rate limiting with /get-session exempt (AUTHZ-08)', () => {
    const rateLimit = auth.options.rateLimit;
    expect(rateLimit).toEqual({ storage: 'database', customRules: { '/get-session': false } });
    // No `enabled` key: keeps the production-only default.
    expect(Object.hasOwn(rateLimit ?? {}, 'enabled')).toBe(false);
  });

  it('requires email verification and revokes sessions on reset (D-12, D-25)', () => {
    const ep = auth.options.emailAndPassword;
    expect(ep?.enabled).toBe(true);
    expect(ep?.requireEmailVerification).toBe(true);
    expect(ep?.resetPasswordTokenExpiresIn).toBe(3600);
    expect(ep?.revokeSessionsOnPasswordReset).toBe(true);
    expect(typeof ep?.sendResetPassword).toBe('function');
  });

  it('configures email verification lifetimes and sends (D-11, D-13, D-14)', () => {
    const ev = auth.options.emailVerification;
    expect(ev?.expiresIn).toBe(86400);
    expect(ev?.sendOnSignUp).toBe(true);
    expect(ev?.sendOnSignIn).toBe(true);
    expect(ev?.autoSignInAfterVerification).toBe(true);
    expect(typeof ev?.sendVerificationEmail).toBe('function');
  });

  it('uses native account linking with no overrides (D-26)', () => {
    expect(auth.options.account?.accountLinking).toEqual({ enabled: true });
  });

  it('runs background tasks through next/server after() (D-22)', () => {
    const p = Promise.resolve();
    auth.options.advanced?.backgroundTasks?.handler(p);
    expect(afterSpy).toHaveBeenCalledTimes(1);
    expect(afterSpy).toHaveBeenCalledWith(p);
  });
});

describe('better-auth dist parity (D-26)', () => {
  const read = (file: string) =>
    fs.readFileSync(path.resolve(process.cwd(), 'node_modules/better-auth/dist', file), 'utf8');

  it('link-account refuses unverified local users by default', () => {
    const src = read('oauth2/link-account.mjs');
    expect(src).toContain('accountLinking?.requireLocalEmailVerified ?? true');
    expect(src).toContain('error: "account not linked"');
  });

  it('callback maps the refusal to account_not_linked', () => {
    expect(read('api/routes/callback.mjs')).toContain(
      'redirectOnError(result.error.split(" ").join("_"))',
    );
  });

  it('reset creates a credential account and revokes sessions', () => {
    const src = read('utils/password.mjs');
    expect(src).toContain(
      'revokeSessionsOnPasswordReset) await ctx.context.internalAdapter.deleteUserSessions(userId)',
    );
    expect(src).toMatch(/providerId:\s*"credential"/);
  });

  it('sign-in blocks unverified users', () => {
    expect(read('api/routes/sign-in.mjs')).toContain('requireEmailVerification && !user.emailVerified');
  });
});
