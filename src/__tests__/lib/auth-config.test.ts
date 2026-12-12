import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({ default: {} }));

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
});
