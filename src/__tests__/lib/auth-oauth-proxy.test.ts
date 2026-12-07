// @vitest-environment node
//
// D-20: preview Google sign-in goes through production's registered callback,
// and production hands the profile back to the preview's /oauth-proxy-callback,
// where the user is actually created. These tests forge that hand-off exactly as
// the oAuthProxy plugin's production-side /callback/:id hook builds it and prove
// the Phase 41 invite gate still runs on the preview side.
import { describe, it, expect, beforeEach } from 'vitest';
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';
import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { admin, oAuthProxy } from 'better-auth/plugins';
import { createAuthMiddleware } from 'better-auth/api';
import { symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto';
import {
  guardAuthPaths,
  inviteFinalizeAfter,
  inviteGateBefore,
  ownerPromoteOnSession,
} from '@/lib/auth-hooks';
import { PRODUCTION_URL } from '@/lib/auth-origins';

type Ctx = Parameters<typeof inviteGateBefore>[1];
type Db = {
  user: Array<Record<string, unknown>>;
  session: Array<Record<string, unknown>>;
  account: Array<Record<string, unknown>>;
  verification: Array<Record<string, unknown>>;
};

const DAY = 86_400_000;
const SECRET = 'test-secret-test-secret-test-secret-0123456789';
const PREVIEW_URL = 'https://hudsonfam-git-feature-x-hudsor01.vercel.app';
const PROXY_PATH = '/api/auth/oauth-proxy-callback';
const GOOGLE_CALLBACK = `${PRODUCTION_URL}/api/auth/callback/google`;

function makeAuth(db: Db, baseURL: string) {
  return betterAuth({
    baseURL,
    trustedOrigins: ['https://thehudsonfam.com', PRODUCTION_URL, PREVIEW_URL],
    secret: SECRET,
    database: memoryAdapter(db),
    emailAndPassword: { enabled: true },
    socialProviders: {
      google: { clientId: 'test-google-client-id', clientSecret: 'test-google-client-secret' },
    },
    plugins: [admin({ defaultRole: 'member' }), oAuthProxy({ productionURL: PRODUCTION_URL })],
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
      before: createAuthMiddleware(async (ctx) => guardAuthPaths(ctx as Ctx)),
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
  return symmetricEncrypt({ key: secretConfig, data: JSON.stringify(payload) });
}

function proxyCallback(auth: Auth, profile: string, cookie?: string) {
  const url = `${PREVIEW_URL}${PROXY_PATH}?callbackURL=${encodeURIComponent('/dashboard')}&profile=${encodeURIComponent(profile)}`;
  return auth.handler(new Request(url, { headers: cookie ? { cookie } : {} }));
}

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

describe('invite gate through oAuthProxy /oauth-proxy-callback on a preview origin (D-20)', () => {
  let db: Db;
  let auth: Auth;

  beforeEach(() => {
    db = { user: [], session: [], account: [], verification: [] };
    auth = makeAuth(db, PREVIEW_URL);
    prismaMock.inviteToken.findUnique.mockReset();
    prismaMock.inviteToken.updateMany.mockReset();
    prismaMock.user.findUnique.mockReset();
    prismaMock.user.update.mockReset();
    prismaMock.user.findUnique.mockResolvedValue(null);
  });

  it('rejects a new Google user without an hf_invite cookie: INVITE_REQUIRED, no user', async () => {
    const res = await proxyCallback(auth, await encryptProfile(auth, proxyPayload()));

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/login?error=INVITE_REQUIRED');
    expect(db.user).toHaveLength(0);
    expect(db.account).toHaveLength(0);
    expect(db.session).toHaveLength(0);
    expect(hasSessionCookie(res)).toBe(false);
    expect(prismaMock.inviteToken.findUnique).not.toHaveBeenCalled();
  });

  it('falls back to onAPIError.errorURL (/login) when the payload has no errorURL', async () => {
    const res = await proxyCallback(auth, await encryptProfile(auth, proxyPayload({ errorURL: undefined })));

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/login?error=INVITE_REQUIRED');
    expect(db.user).toHaveLength(0);
  });

  it('redirects to the signup errorCallbackURL with the code appended', async () => {
    const res = await proxyCallback(
      auth,
      await encryptProfile(auth, proxyPayload({ errorURL: '/signup?token=tok' })),
    );

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/signup?token=tok&error=INVITE_REQUIRED');
    expect(db.user).toHaveLength(0);
  });

  it('creates a member through a valid hf_invite cookie, claims the invite and starts a session', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(inviteRow({ role: 'admin' }));
    prismaMock.inviteToken.updateMany.mockResolvedValue({ count: 1 });

    const res = await proxyCallback(auth, await encryptProfile(auth, proxyPayload()), 'hf_invite=tok');

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/dashboard');
    expect(hasSessionCookie(res)).toBe(true);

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
    expect(calls[1][0]).toEqual({ where: { token: 'tok', usedById: null }, data: { usedById: userId } });

    expect(setCookies(res).some((c) => /^hf_invite=;/.test(c) && /Max-Age=0/i.test(c))).toBe(true);
  });

  it('rejects a valid invite for a different email with INVITE_EMAIL_MISMATCH and does not consume it', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(inviteRow({ email: 'someone@example.com' }));

    const res = await proxyCallback(auth, await encryptProfile(auth, proxyPayload()), 'hf_invite=tok');

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/login?error=INVITE_EMAIL_MISMATCH');
    expect(db.user).toHaveLength(0);
    expect(db.session).toHaveLength(0);
    expect(hasSessionCookie(res)).toBe(false);
    expect(prismaMock.inviteToken.updateMany).not.toHaveBeenCalled();
  });

  it('signs in an existing user with a linked Google account without an invite', async () => {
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

    const res = await proxyCallback(auth, await encryptProfile(auth, proxyPayload()));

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
      await encryptProfile(auth, proxyPayload({ timestamp: Date.now() - 120_000 })),
      'hf_invite=tok',
    );

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/login?error=payload_expired');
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
      symmetricEncrypt({ key: 'another-secret-another-secret-0123456789', data: JSON.stringify(proxyPayload()) })],
    ['plain JSON that is not encrypted', async () => JSON.stringify(proxyPayload())],
  ])('rejects %s with invalid_profile and creates no user', async (_label, forge) => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(inviteRow());
    prismaMock.inviteToken.updateMany.mockResolvedValue({ count: 1 });

    const res = await proxyCallback(auth, await forge(auth), 'hf_invite=tok');

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/login?error=invalid_profile');
    expect(db.user).toHaveLength(0);
    expect(db.session).toHaveLength(0);
    expect(hasSessionCookie(res)).toBe(false);
    expect(prismaMock.inviteToken.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a missing profile with missing_profile', async () => {
    const res = await auth.handler(
      new Request(`${PREVIEW_URL}${PROXY_PATH}?callbackURL=%2Fdashboard`, { headers: { cookie: 'hf_invite=tok' } }),
    );

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/login?error=missing_profile');
    expect(db.user).toHaveLength(0);
  });
});

describe('oAuthProxy sign-in start: production skips the proxy, previews use it (D-20)', () => {
  let db: Db;

  beforeEach(() => {
    db = { user: [], session: [], account: [], verification: [] };
  });

  function signInSocial(auth: Auth, origin: string) {
    return auth.handler(
      new Request(`${origin}/api/auth/sign-in/social`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify({ provider: 'google', callbackURL: '/dashboard', errorCallbackURL: '/login' }),
      }),
    );
  }

  it('production same-origin sign-in is not proxied (checkSkipProxy: request origin == productionURL)', async () => {
    const auth = makeAuth(db, PRODUCTION_URL);
    const res = await signInSocial(auth, PRODUCTION_URL);

    expect(res.status).toBe(200);
    const { url } = (await res.json()) as { url: string };
    const google = new URL(url);
    expect(google.searchParams.get('redirect_uri')).toBe(GOOGLE_CALLBACK);

    const state = google.searchParams.get('state') ?? '';
    expect(state).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(db.verification).toHaveLength(1);
    expect(db.verification[0].identifier).toBe(state);
    const stored = JSON.parse(String(db.verification[0].value)) as { callbackURL: string; errorURL: string };
    expect(stored.callbackURL).toBe('/dashboard');
    expect(stored.errorURL).toBe('/login');
  });

  it('preview sign-in sends Google to the production callback with an encrypted proxy state package', async () => {
    const auth = makeAuth(db, PREVIEW_URL);
    const res = await signInSocial(auth, PREVIEW_URL);

    expect(res.status).toBe(200);
    const { url } = (await res.json()) as { url: string };
    const google = new URL(url);
    expect(google.searchParams.get('redirect_uri')).toBe(GOOGLE_CALLBACK);

    const { secretConfig } = await auth.$context;
    const pkg = JSON.parse(
      await symmetricDecrypt({ key: secretConfig, data: google.searchParams.get('state') ?? '' }),
    ) as { isOAuthProxy: boolean; state: string; stateCookie: string };
    expect(pkg.isOAuthProxy).toBe(true);
    expect(db.verification[0].identifier).toBe(pkg.state);

    const stateData = JSON.parse(await symmetricDecrypt({ key: secretConfig, data: pkg.stateCookie })) as {
      callbackURL: string;
      errorURL: string;
    };
    expect(stateData.callbackURL).toBe(`${PREVIEW_URL}${PROXY_PATH}?callbackURL=${encodeURIComponent('/dashboard')}`);
    expect(stateData.errorURL).toBe('/login');
  });
});
