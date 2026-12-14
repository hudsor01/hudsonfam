// @vitest-environment node
//
// D-20: preview Google sign-in goes through production's registered callback,
// and production hands the profile back to the preview's Better Auth 1.7
// completion route /callback/:id/oauth-proxy, where the user is actually
// created. These tests forge that hand-off exactly as the oAuthProxy plugin's
// production-side /callback/:id hook builds it and prove the Phase 41 invite
// gate still runs on the preview side, that the hand-off is bound to the
// browser that started the sign-in and single use, and that production never
// completes a hand-off: the canonical paths 404 (D-13: the legacy
// /oauth-proxy-callback is disabled everywhere) and variant spellings that
// miss the exact disabledPaths match are rejected by the guard and the
// plugin's provider check.
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';
import { betterAuth, getAuthStateVerificationIdentifier } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { admin, oAuthProxy } from 'better-auth/plugins';
import { createAuthMiddleware } from 'better-auth/api';
import { symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto';
import {
  deriveProxyKey,
  guardAuthPaths,
  guardOAuthProxyCallback,
  inviteFinalizeAfter,
  inviteGateBefore,
  ownerPromoteOnSession,
} from '@/lib/auth-hooks';
import { PRODUCTION_URL, resolveAuthOrigins } from '@/lib/auth-origins';

type Ctx = Parameters<typeof inviteGateBefore>[1];
type Db = {
  user: Array<Record<string, unknown>>;
  session: Array<Record<string, unknown>>;
  account: Array<Record<string, unknown>>;
  verification: Array<Record<string, unknown>>;
};

const DAY = 86_400_000;
const SECRET = 'test-secret-test-secret-test-secret-0123456789';
const PREVIEW_HOST = 'hudsonfam-git-feature-x-hudsor01.vercel.app';
const PREVIEW_URL = `https://${PREVIEW_HOST}`;
// The 1.7 completion route /callback/:id/oauth-proxy for Google, and the
// deprecated 1.6 hand-off route (disabled in every environment, D-13).
const PROXY_PATH = '/api/auth/callback/google/oauth-proxy';
const LEGACY_PROXY_PATH = '/api/auth/oauth-proxy-callback';
const GOOGLE_CALLBACK = `${PRODUCTION_URL}/api/auth/callback/google`;

type Deployment = 'preview' | 'production';

// Same resolver as src/lib/auth.ts, fed the Vercel system env of each deployment.
function originsFor(deployment: Deployment) {
  return resolveAuthOrigins(
    deployment === 'preview'
      ? { NODE_ENV: 'production', VERCEL_ENV: 'preview', VERCEL_BRANCH_URL: PREVIEW_HOST }
      : { NODE_ENV: 'production', VERCEL_ENV: 'production', BETTER_AUTH_URL: 'https://thehudsonfam.com' },
  );
}

function makeAuth(db: Db, deployment: Deployment) {
  const origins = originsFor(deployment);
  return betterAuth({
    baseURL: origins.baseURL,
    trustedOrigins: origins.trustedOrigins,
    disabledPaths: origins.disabledPaths,
    secret: SECRET,
    database: memoryAdapter(db),
    emailAndPassword: { enabled: true },
    socialProviders: {
      google: { clientId: 'test-google-client-id', clientSecret: 'test-google-client-secret' },
    },
    plugins: [admin({ defaultRole: 'member' }), oAuthProxy(origins.oAuthProxyOptions)],
    databaseHooks: {
      user: {
        create: {
          before: (user, ctx) => inviteGateBefore(user, ctx as Ctx),
          after: (user, ctx) => inviteFinalizeAfter(user, ctx as Ctx),
        },
      },
      session: {
        create: {
          after: (session) => ownerPromoteOnSession(session),
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        await guardOAuthProxyCallback(ctx);
        await guardAuthPaths(ctx as Ctx);
      }),
    },
    onAPIError: { errorURL: '/login' },
  });
}

type Auth = ReturnType<typeof makeAuth>;

const GOOGLE_ID = 'google-sub-123';

/** Mirrors the payload the plugin's production-side /callback/:id hook encrypts. */
function proxyPayload(overrides: Record<string, unknown> = {}) {
  return {
    userInfo: {
      id: GOOGLE_ID,
      email: 'kid@example.com',
      name: 'Kid',
      image: undefined,
      emailVerified: true,
    },
    account: {
      providerId: 'google',
      accountId: GOOGLE_ID,
      accessToken: 'google-access-token',
      refreshToken: undefined,
      idToken: 'google-id-token',
      accessTokenExpiresAt: new Date(Date.now() + 3_600_000),
      refreshTokenExpiresAt: undefined,
      scope: 'openid,email,profile',
    },
    state: 'oauth-state-abc',
    callbackURL: '/dashboard',
    newUserURL: undefined,
    errorURL: '/login',
    disableSignUp: undefined,
    timestamp: Date.now(),
    ...overrides,
  };
}

async function encryptProfile(auth: Auth, payload: unknown): Promise<string> {
  const { secretConfig } = await auth.$context;
  return symmetricEncrypt({
    key: deriveProxyKey(secretConfig, 'oauth-proxy-profile'),
    data: JSON.stringify(payload),
  });
}

function proxyCallback(
  auth: Auth,
  profile: string,
  cookie?: string,
  origin = PREVIEW_URL,
  proxyPath = PROXY_PATH,
) {
  const url = `${origin}${proxyPath}?callbackURL=${encodeURIComponent('/dashboard')}&profile=${encodeURIComponent(profile)}`;
  return auth.handler(new Request(url, { headers: cookie ? { cookie } : {} }));
}

/**
 * Asserts an error redirect by parsed URL: 1.7 appends error_description after
 * the error code, so exact Location strings are not stable. A relative
 * Location resolves against `origin`, so an absolute redirect to any other
 * host fails the origin check.
 */
function expectErrorRedirect(res: Response, pathname: string, error: string, origin = PREVIEW_URL) {
  expect(res.status).toBe(302);
  const location = new URL(res.headers.get('location') ?? '', origin);
  expect(location.origin).toBe(origin);
  expect(location.pathname).toBe(pathname);
  expect(location.searchParams.get('error')).toBe(error);
  return location;
}

function signInSocial(auth: Auth, origin: string, errorCallbackURL = '/login') {
  return auth.handler(
    new Request(`${origin}/api/auth/sign-in/social`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ provider: 'google', callbackURL: '/dashboard', errorCallbackURL }),
    }),
  );
}

type StartedSignIn = {
  /** `name=value` of the signed state cookie the browser now holds. */
  stateCookie: string;
  /** Raw OAuth state (stored under getAuthStateVerificationIdentifier(state)). */
  state: string;
  /** The encrypted package Google carries to production's callback. */
  statePackage: string;
};

/** Runs the real preview sign-in start, as the browser would. */
async function startPreviewSignIn(auth: Auth, errorCallbackURL = '/login'): Promise<StartedSignIn> {
  const res = await signInSocial(auth, PREVIEW_URL, errorCallbackURL);
  expect(res.status).toBe(200);
  const { url } = (await res.json()) as { url: string };
  const statePackage = new URL(url).searchParams.get('state') ?? '';
  const { secretConfig } = await auth.$context;
  const pkg = JSON.parse(
    await symmetricDecrypt({ key: deriveProxyKey(secretConfig, 'oauth-proxy-package'), data: statePackage }),
  ) as {
    state: string;
  };
  const stateCookie = setCookies(res)
    .map((c) => c.split(';')[0])
    .find((c) => /^(__Secure-)?better-auth\.state=/.test(c));
  expect(stateCookie).toBeDefined();
  return { stateCookie: stateCookie as string, state: pkg.state, statePackage };
}

const cookies = (...parts: Array<string | undefined>) => parts.filter(Boolean).join('; ');

function inviteRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'i1',
    token: 'tok',
    email: 'kid@example.com',
    role: 'member',
    usedAt: null,
    usedById: null,
    expiresAt: new Date(Date.now() + 7 * DAY),
    createdBy: 'owner-1',
    createdAt: new Date(),
    ...overrides,
  };
}

function setCookies(res: Response): string[] {
  return res.headers.getSetCookie();
}

const hasSessionCookie = (res: Response) =>
  setCookies(res).some((c) => /^(__Secure-)?better-auth\.session_token=[^;]+/.test(c));

describe('invite gate through oAuthProxy /callback/:id/oauth-proxy on a preview origin (D-20)', () => {
  let db: Db;
  let auth: Auth;

  let signIn: StartedSignIn;
  // A profile for the sign-in this browser started, as production would build it.
  const boundProfile = (overrides: Record<string, unknown> = {}) =>
    encryptProfile(auth, proxyPayload({ state: signIn.state, ...overrides }));

  beforeEach(async () => {
    db = { user: [], session: [], account: [], verification: [] };
    auth = makeAuth(db, 'preview');
    signIn = await startPreviewSignIn(auth);
    prismaMock.inviteToken.findUnique.mockReset();
    prismaMock.inviteToken.updateMany.mockReset();
    prismaMock.user.findUnique.mockReset();
    prismaMock.user.update.mockReset();
    prismaMock.user.findUnique.mockResolvedValue(null);
  });

  it('rejects a new Google user without an hf_invite cookie: INVITE_REQUIRED, no user', async () => {
    const res = await proxyCallback(auth, await boundProfile(), signIn.stateCookie);

    expectErrorRedirect(res, '/login', 'INVITE_REQUIRED');
    expect(db.user).toHaveLength(0);
    expect(db.account).toHaveLength(0);
    expect(db.session).toHaveLength(0);
    expect(hasSessionCookie(res)).toBe(false);
    expect(prismaMock.inviteToken.findUnique).not.toHaveBeenCalled();
  });

  it('falls back to onAPIError.errorURL (/login) when the payload has no errorURL', async () => {
    const res = await proxyCallback(auth, await boundProfile({ errorURL: undefined }), signIn.stateCookie);

    expectErrorRedirect(res, '/login', 'INVITE_REQUIRED');
    expect(db.user).toHaveLength(0);
  });

  it('redirects to the signup errorCallbackURL with the code appended', async () => {
    const res = await proxyCallback(
      auth,
      await boundProfile({ errorURL: '/signup?token=tok' }),
      signIn.stateCookie,
    );

    const location = expectErrorRedirect(res, '/signup', 'INVITE_REQUIRED');
    expect(location.searchParams.get('token')).toBe('tok');
    expect(db.user).toHaveLength(0);
  });

  it('creates a member through a valid hf_invite cookie, claims the invite and starts a session', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(inviteRow({ role: 'admin' }));
    prismaMock.inviteToken.updateMany.mockResolvedValue({ count: 1 });

    const res = await proxyCallback(auth, await boundProfile(), cookies(signIn.stateCookie, 'hf_invite=tok'));

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/dashboard');
    expect(hasSessionCookie(res)).toBe(true);
    // The OAuth state is consumed: the pending row is gone.
    expect(db.verification).toHaveLength(0);

    expect(db.user).toHaveLength(1);
    expect(db.user[0].email).toBe('kid@example.com');
    expect(db.user[0].role).toBe('member');
    const userId = db.user[0].id;
    expect(db.account).toHaveLength(1);
    expect(db.account[0]).toMatchObject({ providerId: 'google', accountId: GOOGLE_ID, userId });
    expect(db.session).toHaveLength(1);
    expect(db.session[0].userId).toBe(userId);

    expect(prismaMock.inviteToken.findUnique).toHaveBeenCalledWith({ where: { token: 'tok' } });
    const calls = prismaMock.inviteToken.updateMany.mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0][0].where.token).toBe('tok');
    expect(calls[0][0].data.usedAt).toBeInstanceOf(Date);
    expect(calls[1][0]).toEqual({ where: { token: 'tok', consumedAt: null }, data: { usedById: userId, consumedAt: expect.any(Date) } });

    expect(setCookies(res).some((c) => /^hf_invite=;/.test(c) && /Max-Age=0/i.test(c))).toBe(true);
  });

  it('rejects a valid invite for a different email with INVITE_EMAIL_MISMATCH and does not consume it', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(inviteRow({ email: 'someone@example.com' }));

    const res = await proxyCallback(auth, await boundProfile(), cookies(signIn.stateCookie, 'hf_invite=tok'));

    expectErrorRedirect(res, '/login', 'INVITE_EMAIL_MISMATCH');
    expect(db.user).toHaveLength(0);
    expect(db.session).toHaveLength(0);
    expect(hasSessionCookie(res)).toBe(false);
    expect(prismaMock.inviteToken.updateMany).not.toHaveBeenCalled();
  });

  function seedLinkedUser() {
    const now = new Date();
    db.user.push({
      id: 'existing-1',
      email: 'kid@example.com',
      name: 'Kid',
      emailVerified: true,
      role: 'member',
      createdAt: now,
      updatedAt: now,
    });
    db.account.push({
      id: 'acc-1',
      userId: 'existing-1',
      providerId: 'google',
      accountId: GOOGLE_ID,
      createdAt: now,
      updatedAt: now,
    });
  }

  it('signs in an existing user with a linked Google account without an invite', async () => {
    seedLinkedUser();

    const res = await proxyCallback(auth, await boundProfile(), signIn.stateCookie);

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/dashboard');
    expect(hasSessionCookie(res)).toBe(true);
    expect(db.user).toHaveLength(1);
    expect(db.session).toHaveLength(1);
    expect(db.session[0].userId).toBe('existing-1');
    expect(prismaMock.inviteToken.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.inviteToken.updateMany).not.toHaveBeenCalled();
  });

  it('rejects an expired payload (older than the 60s maxAge) before touching the user table', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(inviteRow());
    prismaMock.inviteToken.updateMany.mockResolvedValue({ count: 1 });

    const res = await proxyCallback(
      auth,
      await boundProfile({ timestamp: Date.now() - 120_000 }),
      cookies(signIn.stateCookie, 'hf_invite=tok'),
    );

    expectErrorRedirect(res, '/login', 'payload_expired');
    expect(db.user).toHaveLength(0);
    expect(db.session).toHaveLength(0);
    expect(hasSessionCookie(res)).toBe(false);
    expect(prismaMock.inviteToken.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    ['a tampered ciphertext', async (a: Auth) => {
      const good = await encryptProfile(a, proxyPayload());
      const last = good.at(-1) === '0' ? '1' : '0';
      return good.slice(0, -1) + last;
    }],
    ['a payload encrypted with a different secret', async () =>
      symmetricEncrypt({
        key: deriveProxyKey('another-secret-another-secret-0123456789', 'oauth-proxy-profile'),
        data: JSON.stringify(proxyPayload()),
      })],
    ['plain JSON that is not encrypted', async () => JSON.stringify(proxyPayload())],
  ])('rejects %s with invalid_profile and creates no user', async (_label, forge) => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(inviteRow());
    prismaMock.inviteToken.updateMany.mockResolvedValue({ count: 1 });

    const res = await proxyCallback(auth, await forge(auth), cookies(signIn.stateCookie, 'hf_invite=tok'));

    expectErrorRedirect(res, '/login', 'invalid_profile');
    expect(db.user).toHaveLength(0);
    expect(db.session).toHaveLength(0);
    expect(hasSessionCookie(res)).toBe(false);
    expect(prismaMock.inviteToken.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a missing profile with missing_profile', async () => {
    const res = await auth.handler(
      new Request(`${PREVIEW_URL}${PROXY_PATH}?callbackURL=%2Fdashboard`, { headers: { cookie: 'hf_invite=tok' } }),
    );

    expectErrorRedirect(res, '/login', 'missing_profile');
    expect(db.user).toHaveLength(0);
  });

  it('rejects a valid Google payload on another provider\'s completion route with provider_mismatch', async () => {
    seedLinkedUser();

    const res = await proxyCallback(
      auth,
      await boundProfile(),
      signIn.stateCookie,
      PREVIEW_URL,
      '/api/auth/callback/github/oauth-proxy',
    );

    expectErrorRedirect(res, '/login', 'provider_mismatch');
    expect(hasSessionCookie(res)).toBe(false);
    expect(db.session).toHaveLength(0);
    // The pending state is not consumed by the rejected hand-off.
    expect(db.verification).toHaveLength(1);
  });

  it('404s the legacy /oauth-proxy-callback on a preview, even for a bound profile (D-13)', async () => {
    seedLinkedUser();

    const res = await proxyCallback(
      auth,
      await boundProfile(),
      signIn.stateCookie,
      PREVIEW_URL,
      LEGACY_PROXY_PATH,
    );

    expect(res.status).toBe(404);
    expect(hasSessionCookie(res)).toBe(false);
    expect(db.session).toHaveLength(0);
    expect(db.verification).toHaveLength(1);
  });

  describe('hand-off is bound to the starting browser and single use', () => {
    const noSession = (res: Response) => {
      expect(res.status).toBe(302);
      expect(hasSessionCookie(res)).toBe(false);
      expect(db.session).toHaveLength(0);
    };

    it('rejects a leaked hand-off URL opened in another browser (no state cookie)', async () => {
      seedLinkedUser();

      const res = await proxyCallback(auth, await boundProfile());

      noSession(res);
      expectErrorRedirect(res, '/login', 'state_mismatch');
      // The legitimate browser can still finish its own sign-in.
      expect(db.verification).toHaveLength(1);
    });

    it('rejects a replay of a consumed hand-off even with the original cookie', async () => {
      seedLinkedUser();
      const profile = await boundProfile();

      const first = await proxyCallback(auth, profile, signIn.stateCookie);
      expect(first.headers.get('location')).toBe('/dashboard');
      expect(db.session).toHaveLength(1);
      db.session.length = 0;

      const replay = await proxyCallback(auth, profile, signIn.stateCookie);

      noSession(replay);
      expectErrorRedirect(replay, '/login', 'state_mismatch');
    });

    // The state cookie is genuine and matches the profile, but the auth-state row
    // is gone (purged or consumed before the hand-off). The plugin's own state
    // parse also fails without the row, so only the stale payload discriminates:
    // the guard's pending check rejects before the plugin's payload_expired
    // branch is reached.
    it.each([
      ['a fresh payload', {}],
      ['a payload past maxAge', { timestamp: Date.now() - 120_000 }],
    ])('rejects a bound hand-off whose OAuth state is no longer pending (%s)', async (_label, overrides) => {
      seedLinkedUser();
      const profile = await boundProfile(overrides);
      expect(db.verification).toHaveLength(1);
      db.verification.length = 0;

      const res = await proxyCallback(auth, profile, signIn.stateCookie);

      noSession(res);
      expectErrorRedirect(res, '/login', 'state_mismatch');
    });

    it("rejects login CSRF: another user's fresh profile in a browser with its own pending sign-in", async () => {
      seedLinkedUser();
      // Attacker starts and completes their own Google leg; victim has a different pending state.
      const attacker = await startPreviewSignIn(auth);
      const attackerProfile = await encryptProfile(auth, proxyPayload({ state: attacker.state }));

      const res = await proxyCallback(auth, attackerProfile, signIn.stateCookie);

      noSession(res);
      expectErrorRedirect(res, '/login', 'state_mismatch');
    });

    it('rejects a profile without a state', async () => {
      seedLinkedUser();

      const res = await proxyCallback(auth, await boundProfile({ state: undefined }), signIn.stateCookie);

      noSession(res);
      expectErrorRedirect(res, '/login', 'state_mismatch');
    });

    it('rejects a forged state cookie (unsigned value)', async () => {
      seedLinkedUser();
      const name = signIn.stateCookie.split('=')[0];

      const res = await proxyCallback(auth, await boundProfile(), `${name}=${signIn.state}`);

      noSession(res);
      expectErrorRedirect(res, '/login', 'state_mismatch');
    });

    it('sends a state_mismatch to the absolute preview errorURL with the code appended', async () => {
      const res = await proxyCallback(
        auth,
        await boundProfile({ errorURL: `${PREVIEW_URL}/signup?token=tok` }),
      );

      noSession(res);
      expect(res.headers.get('location')?.startsWith(`${PREVIEW_URL}/signup?`)).toBe(true);
      const location = expectErrorRedirect(res, '/signup', 'state_mismatch');
      expect(location.searchParams.get('token')).toBe('tok');
    });

    it('appends the error before a #fragment in the errorURL', async () => {
      const res = await proxyCallback(auth, await boundProfile({ errorURL: '/signup?token=tok#form' }));

      noSession(res);
      expect(res.headers.get('location')).toBe('/signup?token=tok&error=state_mismatch#form');
    });

    it.each([
      'https://evil.example/phish',
      '//evil.example/phish',
      'https://hudsonfam-x.vercel.app.evil.example/login',
    ])('never redirects a state_mismatch to an untrusted errorURL (%s): falls back to /login', async (errorURL) => {
      const res = await proxyCallback(auth, await boundProfile({ errorURL }));

      noSession(res);
      expect(res.headers.get('location')).not.toContain('evil.example');
      expectErrorRedirect(res, '/login', 'state_mismatch');
    });
  });
});

describe('production never completes a hand-off (D-20, D-13)', () => {
  let db: Db;
  let production: Auth;

  beforeEach(() => {
    db = { user: [], session: [], account: [], verification: [] };
    production = makeAuth(db, 'production');
    prismaMock.user.findUnique.mockReset();
    prismaMock.user.findUnique.mockResolvedValue(null);
  });

  function seedLinkedUser() {
    const now = new Date();
    db.user.push({ id: 'existing-1', email: 'kid@example.com', name: 'Kid', emailVerified: true, role: 'member', createdAt: now, updatedAt: now });
    db.account.push({ id: 'acc-1', userId: 'existing-1', providerId: 'google', accountId: GOOGLE_ID, createdAt: now, updatedAt: now });
  }

  /**
   * The strongest hand-off production could be sent: an existing user, a fresh
   * profile for a still-pending state (production shares the DB and secret with
   * previews) and the matching signed state cookie. Only the route stops it.
   */
  async function boundHandOff() {
    seedLinkedUser();
    const signIn = await startPreviewSignIn(makeAuth(db, 'preview'));
    const profile = await encryptProfile(production, proxyPayload({ state: signIn.state }));
    expect(db.verification).toHaveLength(1);
    return { signIn, profile };
  }

  // disabledPaths is an exact match on the base-path- and trailing-slash-stripped
  // pathname; the legacy route is static, so its variants have no route at all.
  it.each([
    ['the 1.7 completion route /callback/google/oauth-proxy', PROXY_PATH],
    ['/callback/google/oauth-proxy with a trailing slash', `${PROXY_PATH}/`],
    ['the legacy /oauth-proxy-callback', LEGACY_PROXY_PATH],
    ['the legacy /oauth-proxy-callback with a trailing slash', `${LEGACY_PROXY_PATH}/`],
    ['a case variant of the legacy route', '/api/auth/OAuth-Proxy-Callback'],
    ['a percent-encoded variant of the legacy route', '/api/auth/oauth%2Dproxy-callback'],
  ])('404s %s even for a bound, pending hand-off of an existing user', async (_label, proxyPath) => {
    const { signIn, profile } = await boundHandOff();

    const res = await proxyCallback(production, profile, signIn.stateCookie, PRODUCTION_URL, proxyPath);

    expect(res.status).toBe(404);
    expect(hasSessionCookie(res)).toBe(false);
    expect(db.session).toHaveLength(0);
    expect(db.verification).toHaveLength(1);
  });

  // Case and percent-encoded provider segments miss the literal disabledPaths
  // entry and reach /callback/:id/oauth-proxy, where the guard and the plugin's
  // provider check (params are not decoded) each reject.
  const VARIANT_PATHS = [
    '/api/auth/callback/Google/oauth-proxy',
    '/api/auth/callback/GOOGLE/oauth-proxy',
    '/api/auth/callback/%67oogle/oauth-proxy',
  ];

  it.each(VARIANT_PATHS)('%s is not disabled but the guard rejects a hand-off not bound to this browser', async (proxyPath) => {
    seedLinkedUser();
    const signIn = await startPreviewSignIn(makeAuth(db, 'preview'));
    const profile = await encryptProfile(production, proxyPayload({ state: signIn.state }));

    const res = await proxyCallback(production, profile, undefined, PRODUCTION_URL, proxyPath);

    // state_mismatch, not the plugin's earlier provider_mismatch: the guard ran.
    expectErrorRedirect(res, '/login', 'state_mismatch', PRODUCTION_URL);
    expect(hasSessionCookie(res)).toBe(false);
    expect(db.session).toHaveLength(0);
    expect(db.verification).toHaveLength(1);
  });

  it.each(VARIANT_PATHS)('%s passes the guard for a bound hand-off but the plugin rejects provider_mismatch', async (proxyPath) => {
    const { signIn, profile } = await boundHandOff();

    const res = await proxyCallback(production, profile, signIn.stateCookie, PRODUCTION_URL, proxyPath);

    expectErrorRedirect(res, '/login', 'provider_mismatch', PRODUCTION_URL);
    expect(hasSessionCookie(res)).toBe(false);
    expect(db.session).toHaveLength(0);
    expect(db.verification).toHaveLength(1);
  });

  it("still runs the /callback/google forwarding hook: Google errors return to the preview's absolute errorURL", async () => {
    // Preview and production share the database (and BETTER_AUTH_SECRET).
    const preview = makeAuth(db, 'preview');
    const { statePackage } = await startPreviewSignIn(preview, `${PREVIEW_URL}/signup?token=tok`);

    const res = await production.handler(
      new Request(
        `${PRODUCTION_URL}/api/auth/callback/google?state=${encodeURIComponent(statePackage)}&error=access_denied`,
      ),
    );

    expect(res.headers.get('location')?.startsWith(`${PREVIEW_URL}/signup?`)).toBe(true);
    const location = expectErrorRedirect(res, '/signup', 'access_denied');
    expect(location.searchParams.get('token')).toBe('tok');
    expect(hasSessionCookie(res)).toBe(false);
  });

  it('a relative errorCallbackURL would land preview users on production (why clients send absolute URLs)', async () => {
    const preview = makeAuth(db, 'preview');
    const { statePackage } = await startPreviewSignIn(preview, '/login');

    const res = await production.handler(
      new Request(
        `${PRODUCTION_URL}/api/auth/callback/google?state=${encodeURIComponent(statePackage)}&error=access_denied`,
      ),
    );

    // Relative Location resolves against production's host, not the preview.
    expect(res.headers.get('location')?.startsWith('/login?')).toBe(true);
    expectErrorRedirect(res, '/login', 'access_denied', PRODUCTION_URL);
  });
});

describe('Better Auth version tripwire (D-03, D-20)', () => {
  // The 1.7 guard depends on the completion route path (/callback/:id/oauth-proxy),
  // the purpose-key parameters (HKDF salt/info/length) and the `auth-state:`
  // verification identifiers. Re-verify guardOAuthProxyCallback on any Better
  // Auth minor bump; production and previews must run the same version.
  it('is on better-auth 1.7.x', () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'node_modules/better-auth/package.json'), 'utf8'),
    ) as { version: string };
    expect(pkg.version).toMatch(/^1\.7\./);
  });
});

describe('deriveProxyKey parity with better-auth derivePurposeKey (T-42-30)', () => {
  const PURPOSES = ['oauth-proxy-profile', 'oauth-proxy-package', 'oauth-proxy-state'] as const;
  type Secret = Parameters<typeof deriveProxyKey>[0];

  async function upstream(): Promise<(secret: Secret, purpose: string) => Secret> {
    const mod = (await import(
      pathToFileURL(path.resolve(process.cwd(), 'node_modules/better-auth/dist/crypto/purpose.mjs')).href
    )) as { derivePurposeKey: (secret: Secret, purpose: string) => Secret };
    return mod.derivePurposeKey;
  }

  it.each(PURPOSES)('matches for a string secret (%s)', async (purpose) => {
    const derivePurposeKey = await upstream();
    const ours = deriveProxyKey(SECRET, purpose);
    expect(ours).toEqual(derivePurposeKey(SECRET, purpose));
    expect(ours).toMatch(/^[0-9a-f]{64}$/);
  });

  it.each(PURPOSES)('matches for a versioned secret config (%s)', async (purpose) => {
    const derivePurposeKey = await upstream();
    const withLegacy: Secret = {
      keys: new Map([
        [2, 'rotated-secret-rotated-secret-0123456789'],
        [1, SECRET],
      ]),
      currentVersion: 2,
      legacySecret: 'legacy-secret-legacy-secret-0123456789',
    };
    const withoutLegacy: Secret = { keys: new Map([[1, SECRET]]), currentVersion: 1 };
    expect(deriveProxyKey(withLegacy, purpose)).toEqual(derivePurposeKey(withLegacy, purpose));
    expect(deriveProxyKey(withoutLegacy, purpose)).toEqual(derivePurposeKey(withoutLegacy, purpose));
  });
});

describe('oAuthProxy sign-in start: production skips the proxy, previews use it (D-20)', () => {
  let db: Db;

  beforeEach(() => {
    db = { user: [], session: [], account: [], verification: [] };
  });

  it('production sign-in from www (apex 308s to www) is not proxied: currentURL is pinned to productionURL', async () => {
    const auth = makeAuth(db, 'production');
    const res = await signInSocial(auth, 'https://www.thehudsonfam.com');

    expect(res.status).toBe(200);
    const { url } = (await res.json()) as { url: string };
    const google = new URL(url);
    expect(google.searchParams.get('redirect_uri')).toBe(GOOGLE_CALLBACK);

    const state = google.searchParams.get('state') ?? '';
    expect(state).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(db.verification).toHaveLength(1);
    expect(db.verification[0].identifier).toBe(getAuthStateVerificationIdentifier(state));
    const stored = JSON.parse(String(db.verification[0].value)) as { callbackURL: string; errorURL: string };
    expect(stored.callbackURL).toBe('/dashboard');
    expect(stored.errorURL).toBe('/login');
  });

  it('preview sign-in sends Google to the production callback with an encrypted proxy state package', async () => {
    const auth = makeAuth(db, 'preview');
    const res = await signInSocial(auth, PREVIEW_URL);

    expect(res.status).toBe(200);
    const { url } = (await res.json()) as { url: string };
    const google = new URL(url);
    expect(google.searchParams.get('redirect_uri')).toBe(GOOGLE_CALLBACK);

    const { secretConfig } = await auth.$context;
    const pkg = JSON.parse(
      await symmetricDecrypt({
        key: deriveProxyKey(secretConfig, 'oauth-proxy-package'),
        data: google.searchParams.get('state') ?? '',
      }),
    ) as { isOAuthProxy: boolean; state: string; stateCookie: string };
    expect(pkg.isOAuthProxy).toBe(true);
    expect(db.verification[0].identifier).toBe(getAuthStateVerificationIdentifier(pkg.state));

    const stateData = JSON.parse(
      await symmetricDecrypt({ key: deriveProxyKey(secretConfig, 'oauth-proxy-state'), data: pkg.stateCookie }),
    ) as {
      callbackURL: string;
      errorURL: string;
    };
    expect(stateData.callbackURL).toBe(`${PREVIEW_URL}${PROXY_PATH}?callbackURL=${encodeURIComponent('/dashboard')}`);
    expect(stateData.errorURL).toBe('/login');
  });
});
