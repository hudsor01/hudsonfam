// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';
import { server } from '../mocks/server';
import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import {
  accountOptions,
  advancedOptions,
  emailAndPasswordOptions,
  emailVerificationOptions,
} from '@/lib/auth-email';

// D-28: verification sends run through next/server after(). Like the real
// after(), the mock holds each task until the response is done; flushAfter()
// stands in for "after the response" and runs them.
const { pendingAfter } = vi.hoisted(() => ({
  pendingAfter: [] as Array<Promise<unknown> | (() => unknown)>,
}));
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (task: Promise<unknown> | (() => unknown)) => {
    pendingAfter.push(task);
  },
}));
async function flushAfter() {
  while (pendingAfter.length) {
    await Promise.all(pendingAfter.splice(0).map((t) => (typeof t === 'function' ? t() : t)));
  }
}

type Row = Record<string, unknown>;
type Db = { user: Row[]; session: Row[]; account: Row[]; verification: Row[] };
type Sent = { to: string[]; template: { id: string; variables: { action_url: string } } };

type GoogleProfile = {
  user: { id: string; email: string; name: string; emailVerified: boolean };
  data: Record<string, unknown>;
};

let googleProfile: GoogleProfile;

function profileFor(email: string): GoogleProfile {
  return {
    user: { id: 'google-sub-1', email, name: 'Kid', emailVerified: true },
    data: { sub: 'google-sub-1', email, email_verified: true, name: 'Kid' },
  };
}

function makeAuth(db: Db) {
  return betterAuth({
    baseURL: 'http://localhost:3000',
    secret: 'test-secret-test-secret-test-secret-0123456789',
    database: memoryAdapter(db),
    emailAndPassword: emailAndPasswordOptions,
    emailVerification: emailVerificationOptions,
    account: accountOptions,
    // Production background-task handler (D-22): reset sends defer through after().
    advanced: advancedOptions,
    socialProviders: {
      google: {
        clientId: 'test-client',
        clientSecret: 'test-secret',
        verifyIdToken: async () => true,
        // Test double: the provider contract is wider than the fields Better Auth reads here.
        getUserInfo: async () => googleProfile as never,
      },
    },
  });
}

async function codeOf(p: Promise<unknown>): Promise<string | undefined> {
  try {
    await p;
  } catch (err) {
    return (err as { body?: { code?: string } }).body?.code;
  }
  throw new Error('expected rejection');
}

const EMAIL = 'kid@example.com';
const PASSWORD = 'correct-horse-battery';
const signUpBody = { email: EMAIL, password: PASSWORD, name: 'Kid' };

let db: Db;
let auth: ReturnType<typeof makeAuth>;
let sent: Sent[];

function captureResend(failing = false) {
  server.use(
    http.post('https://api.resend.com/emails', async ({ request }) => {
      sent.push((await request.json()) as Sent);
      if (failing) return HttpResponse.json({ message: 'down' }, { status: 500 });
      return HttpResponse.json({ id: 'email-id' });
    }),
  );
}

const verifyToken = (s: Sent) => new URL(s.template.variables.action_url).searchParams.get('token') ?? '';
const resetToken = (s: Sent) =>
  new URL(s.template.variables.action_url).pathname.split('/reset-password/')[1] ?? '';

function seedUser(over: Row = {}) {
  const now = new Date();
  db.user.push({
    id: 'u1',
    name: 'Kid',
    email: EMAIL,
    emailVerified: false,
    image: null,
    role: 'member',
    createdAt: now,
    updatedAt: now,
    ...over,
  });
}

async function hashedPassword() {
  const ctx = await auth.$context;
  return ctx.password.hash(PASSWORD);
}

async function seedCredential(userId = 'u1') {
  const now = new Date();
  db.account.push({
    id: 'a-cred',
    accountId: userId,
    providerId: 'credential',
    userId,
    password: await hashedPassword(),
    createdAt: now,
    updatedAt: now,
  });
}

beforeEach(() => {
  db = { user: [], session: [], account: [], verification: [] };
  auth = makeAuth(db);
  sent = [];
  pendingAfter.length = 0;
  googleProfile = profileFor(EMAIL);
  vi.stubEnv('RESEND_API_KEY', 'test-key');
  vi.stubEnv('BETTER_AUTH_SECRET', 'test-secret-test-secret-test-secret-0123456789');
  prismaMock.$queryRaw.mockReset();
  prismaMock.$queryRaw.mockResolvedValue([{ count: 1 }]);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  captureResend();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('email verification (ACCT-02)', () => {
  it('sign-up creates no session and sends exactly one verify email with the /verify/complete callback', async () => {
    const res = await auth.api.signUpEmail({ body: signUpBody });
    await flushAfter();
    expect(res.token).toBeNull();
    expect(db.session).toHaveLength(0);
    expect(sent).toHaveLength(1);
    expect(sent[0].template.id).toBe('verify-email');
    expect(sent[0].to).toEqual([EMAIL]);
    expect(sent[0].template.variables.action_url).toContain('callbackURL=%2Fverify%2Fcomplete');
  });

  it('verify token lives 86400 seconds', async () => {
    await auth.api.signUpEmail({ body: signUpBody });
    await flushAfter();
    const payload = verifyToken(sent[0]).split('.')[1];
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      exp: number;
      iat: number;
    };
    expect(claims.exp - claims.iat).toBe(86400);
  });

  it('unverified sign-in: wrong password sends nothing, right password gets EMAIL_NOT_VERIFIED and one new link', async () => {
    await auth.api.signUpEmail({ body: signUpBody });
    await flushAfter();
    sent.length = 0;

    expect(
      await codeOf(auth.api.signInEmail({ body: { email: EMAIL, password: 'wrong-password-123' } })),
    ).toBe('INVALID_EMAIL_OR_PASSWORD');
    await flushAfter();
    expect(sent).toHaveLength(0);

    expect(await codeOf(auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD } }))).toBe(
      'EMAIL_NOT_VERIFIED',
    );
    await flushAfter();
    expect(sent).toHaveLength(1);
    expect(sent[0].template.id).toBe('verify-email');
  });

  it('verify link verifies, creates a session and redirects to /verify/complete', async () => {
    await auth.api.signUpEmail({ body: signUpBody });
    await flushAfter();
    const res = await auth.api.verifyEmail({
      query: { token: verifyToken(sent[0]), callbackURL: '/verify/complete' },
      asResponse: true,
    });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/verify/complete');
    expect(res.headers.get('set-cookie')).toContain('session_token');
    expect(db.user[0].emailVerified).toBe(true);
    expect(db.session).toHaveLength(1);
  });

  it('expired token redirects with TOKEN_EXPIRED', async () => {
    await auth.api.signUpEmail({ body: signUpBody });
    await flushAfter();
    const token = verifyToken(sent[0]);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 86401 * 1000);
    const res = await auth.api.verifyEmail({
      query: { token, callbackURL: '/verify/complete' },
      asResponse: true,
    });
    expect(res.headers.get('location')).toBe('/verify/complete?error=TOKEN_EXPIRED');
    expect(db.user[0].emailVerified).toBe(false);
  });

  it('tampered token redirects with INVALID_TOKEN', async () => {
    await auth.api.signUpEmail({ body: signUpBody });
    await flushAfter();
    const token = verifyToken(sent[0]);
    const tampered = token.slice(0, -2) + (token.endsWith('AA') ? 'BB' : 'AA');
    const res = await auth.api.verifyEmail({
      query: { token: tampered, callbackURL: '/verify/complete' },
      asResponse: true,
    });
    expect(res.headers.get('location')).toBe('/verify/complete?error=INVALID_TOKEN');
    expect(db.user[0].emailVerified).toBe(false);
  });
});

describe('signed-out verification resend (D-28)', () => {
  async function resendFor(email: string) {
    return auth.api.sendVerificationEmail({ body: { email, callbackURL: '/dashboard' } });
  }

  it('does not wait for the send: the email goes out only after the response', async () => {
    seedUser();
    const res = await resendFor(EMAIL);
    expect(res).toEqual({ status: true });
    expect(sent).toHaveLength(0);
    await flushAfter();
    expect(sent).toHaveLength(1);
    expect(sent[0].template.id).toBe('verify-email');
  });

  it('returns the same body for unknown and unverified addresses even when Resend fails', async () => {
    seedUser();
    captureResend(true);
    const known = await resendFor(EMAIL);
    const unknown = await resendFor('nobody@example.com');
    expect(known).toEqual(unknown);
    await flushAfter();
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.every((m) => m.to.join() === EMAIL)).toBe(true);
    expect(console.error).toHaveBeenCalledWith('[email] verification send failed in background');
  });
});

describe('password reset (ACCT-01)', () => {
  it('does not wait for the reset send: the response returns while Resend is still pending (D-22)', async () => {
    seedUser({ emailVerified: true });
    await seedCredential();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post('https://api.resend.com/emails', async ({ request }) => {
        sent.push((await request.json()) as Sent);
        await gate;
        return HttpResponse.json({ id: 'email-id' });
      }),
    );

    const res = await auth.api.requestPasswordReset({ body: { email: EMAIL } });
    expect(res).toMatchObject({ status: true });
    expect(pendingAfter.length).toBeGreaterThan(0);

    release();
    await flushAfter();
    expect(sent).toHaveLength(1);
    expect(sent[0].template.id).toBe('reset-password');
  });

  it('returns the same body for known and unknown addresses and sends only for the known one', async () => {
    seedUser({ emailVerified: true });
    await seedCredential();

    const known = await auth.api.requestPasswordReset({ body: { email: EMAIL } });
    await flushAfter();
    expect(sent).toHaveLength(1);
    expect(sent[0].template.id).toBe('reset-password');

    const unknown = await auth.api.requestPasswordReset({ body: { email: 'nobody@example.com' } });
    await flushAfter();
    expect(unknown).toEqual(known);
    expect(sent).toHaveLength(1);
  });

  it('still returns the same body when Resend fails (D-22)', async () => {
    seedUser({ emailVerified: true });
    await seedCredential();
    const ok = await auth.api.requestPasswordReset({ body: { email: EMAIL } });
    await flushAfter();

    sent.length = 0;
    captureResend(true);
    const failed = await auth.api.requestPasswordReset({ body: { email: EMAIL } });
    expect(failed).toEqual(ok);
    await flushAfter();
    expect(sent.length).toBeGreaterThan(0);
  });

  it('reset on a Google-only user adds a credential account, keeps the role and revokes sessions', async () => {
    const now = new Date();
    seedUser({ emailVerified: true, role: 'owner' });
    db.account.push({
      id: 'a-google',
      accountId: 'google-sub-1',
      providerId: 'google',
      userId: 'u1',
      createdAt: now,
      updatedAt: now,
    });
    db.session.push({
      id: 's1',
      token: 'seeded-session-token',
      userId: 'u1',
      expiresAt: new Date(Date.now() + 86_400_000),
      createdAt: now,
      updatedAt: now,
    });

    await auth.api.requestPasswordReset({ body: { email: EMAIL } });
    await flushAfter();
    expect(sent).toHaveLength(1);
    await auth.api.resetPassword({
      body: { newPassword: 'brand-new-password-1', token: resetToken(sent[0]) },
    });

    const credential = db.account.filter((a) => a.providerId === 'credential');
    expect(credential).toHaveLength(1);
    expect(credential[0].userId).toBe('u1');
    expect(db.session.find((s) => s.id === 's1')).toBeUndefined();
    expect(db.user[0].role).toBe('owner');

    const signIn = await auth.api.signInEmail({
      body: { email: EMAIL, password: 'brand-new-password-1' },
    });
    expect(signIn.user.id).toBe('u1');
  });
});

describe('account linking (ACCT-04)', () => {
  const idTokenBody = { provider: 'google' as const, idToken: { token: 'test-id-token' } };

  it('refuses to link Google into an unverified email/password user', async () => {
    seedUser({ emailVerified: false });
    await seedCredential();

    let code: string | undefined;
    let message: string | undefined;
    try {
      await auth.api.signInSocial({ body: idTokenBody });
    } catch (err) {
      const e = err as { body?: { code?: string; message?: string } };
      code = e.body?.code;
      message = e.body?.message;
    }
    expect(code).toBe('OAUTH_LINK_ERROR');
    expect(message).toContain('account not linked');
    expect(db.account.filter((a) => a.providerId === 'google')).toHaveLength(0);
    expect(db.user[0].emailVerified).toBe(false);
  });

  it('links Google into a verified user, who keeps password sign-in', async () => {
    seedUser({ emailVerified: true });
    await seedCredential();

    const res = await auth.api.signInSocial({ body: idTokenBody });
    expect((res as { user: { id: string } }).user.id).toBe('u1');
    const google = db.account.filter((a) => a.providerId === 'google');
    expect(google).toHaveLength(1);
    expect(google[0].userId).toBe('u1');
    expect(db.user).toHaveLength(1);

    const signIn = await auth.api.signInEmail({ body: { email: EMAIL, password: PASSWORD } });
    expect(signIn.user.id).toBe('u1');
  });
});
