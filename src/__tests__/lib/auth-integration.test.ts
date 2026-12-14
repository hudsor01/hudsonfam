// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { http, HttpResponse } from 'msw';
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';
import { server } from '../mocks/server';
import { emailAndPasswordOptions, emailVerificationOptions } from '@/lib/auth-email';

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
import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { admin } from 'better-auth/plugins';
import { createAuthMiddleware } from 'better-auth/api';
import {
  guardAuthPaths,
  inviteFinalizeAfter,
  inviteGateBefore,
  ownerPromoteOnSession,
} from '@/lib/auth-hooks';

type Ctx = Parameters<typeof inviteGateBefore>[1];
type Db = { user: Array<Record<string, unknown>>; session: unknown[]; account: unknown[]; verification: unknown[] };

const DAY = 86_400_000;

function makeAuth(db: Db) {
  return betterAuth({
    baseURL: 'http://localhost:3000',
    secret: 'test-secret-test-secret-test-secret-0123456789',
    database: memoryAdapter(db),
    emailAndPassword: { enabled: true },
    plugins: [admin({ defaultRole: 'member' })],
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

const body = { email: 'kid@example.com', password: 'correct-horse-battery', name: 'Kid' };
const cookieHeaders = () => new Headers({ cookie: 'hf_invite=tok' });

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

describe('Better Auth instance with invite gate (memory adapter)', () => {
  let db: Db;
  let auth: ReturnType<typeof makeAuth>;

  beforeEach(() => {
    db = { user: [], session: [], account: [], verification: [] };
    auth = makeAuth(db);
    prismaMock.inviteToken.findUnique.mockReset();
    prismaMock.inviteToken.updateMany.mockReset();
    prismaMock.user.findUnique.mockReset();
    prismaMock.user.update.mockReset();
    prismaMock.user.findUnique.mockResolvedValue(null);
  });

  it('rejects sign-up without an invite cookie and creates no user', async () => {
    expect(await codeOf(auth.api.signUpEmail({ body }))).toBe('INVITE_REQUIRED');
    expect(db.user).toHaveLength(0);
  });

  it('creates a member through a valid invite and claims then finalizes it', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(inviteRow({ role: 'admin' }));
    prismaMock.inviteToken.updateMany.mockResolvedValue({ count: 1 });

    const res = await auth.api.signUpEmail({ body, headers: cookieHeaders() });

    expect(db.user).toHaveLength(1);
    expect(db.user[0].role).toBe('member');
    const userId = db.user[0].id;
    expect(res.user.id).toBe(userId);

    const calls = prismaMock.inviteToken.updateMany.mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0][0].data).toHaveProperty('usedAt');
    expect(calls[0][0].where.token).toBe('tok');
    expect(calls[1][0]).toEqual({ where: { token: 'tok', consumedAt: null }, data: { usedById: userId, consumedAt: expect.any(Date) } });
  });

  it('rejects an invite for a different email with INVITE_EMAIL_MISMATCH', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(inviteRow({ email: 'someone@example.com' }));
    expect(await codeOf(auth.api.signUpEmail({ body, headers: cookieHeaders() }))).toBe(
      'INVITE_EMAIL_MISMATCH',
    );
    expect(db.user).toHaveLength(0);
    expect(prismaMock.inviteToken.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a lost claim race with INVITE_USED', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(inviteRow());
    prismaMock.inviteToken.updateMany.mockResolvedValue({ count: 0 });
    expect(await codeOf(auth.api.signUpEmail({ body, headers: cookieHeaders() }))).toBe('INVITE_USED');
    expect(db.user).toHaveLength(0);
  });

  describe('enumeration guard (T-41-05, D-13)', () => {
    const existing = 'family@example.com';
    const fresh = 'stranger@example.com';
    const signUp = (email: string, cookie: string) =>
      auth.api.signUpEmail({
        body: { ...body, email },
        headers: new Headers({ cookie: `hf_invite=${cookie}` }),
      });

    beforeEach(() => {
      const now = new Date();
      db.user.push({
        id: 'existing-1',
        email: existing,
        name: 'Family',
        emailVerified: true,
        role: 'member',
        createdAt: now,
        updatedAt: now,
      });
    });

    it('returns INVITE_REQUIRED for a bogus cookie whether or not the email has an account', async () => {
      prismaMock.inviteToken.findUnique.mockResolvedValue(null);
      const forExisting = await codeOf(signUp(existing, 'bogus'));
      const forFresh = await codeOf(signUp(fresh, 'bogus'));
      expect(forExisting).toBe('INVITE_REQUIRED');
      expect(forFresh).toBe(forExisting);
      expect(db.user).toHaveLength(1);
      expect(prismaMock.inviteToken.updateMany).not.toHaveBeenCalled();
    });

    it('returns INVITE_EMAIL_MISMATCH when a valid invite is used to probe another email', async () => {
      prismaMock.inviteToken.findUnique.mockResolvedValue(inviteRow());
      const forExisting = await codeOf(signUp(existing, 'tok'));
      const forFresh = await codeOf(signUp(fresh, 'tok'));
      expect(forExisting).toBe('INVITE_EMAIL_MISMATCH');
      expect(forFresh).toBe(forExisting);
      expect(prismaMock.inviteToken.updateMany).not.toHaveBeenCalled();
    });

    it.each([
      ['used', { usedAt: new Date(), usedById: 'u9' }, 'INVITE_USED'],
      ['expired', { expiresAt: new Date(Date.now() - DAY) }, 'INVITE_EXPIRED'],
    ])('returns the %s code before the user-exists check', async (_label, overrides, code) => {
      prismaMock.inviteToken.findUnique.mockResolvedValue(inviteRow({ email: existing, ...overrides }));
      expect(await codeOf(signUp(existing, 'tok'))).toBe(code);
    });
  });

  it('blocks admin listUsers with ADMIN_ENDPOINTS_DISABLED', async () => {
    expect(await codeOf(auth.api.listUsers({ query: {}, headers: new Headers() }))).toBe(
      'ADMIN_ENDPOINTS_DISABLED',
    );
  });

  it('blocks admin setRole with ADMIN_ENDPOINTS_DISABLED', async () => {
    expect(
      await codeOf(
        auth.api.setRole({ body: { userId: 'x', role: 'owner' as 'admin' }, headers: new Headers() }),
      ),
    ).toBe('ADMIN_ENDPOINTS_DISABLED');
  });
});

describe('ACCT-03: OWNER_EMAIL promotion for email/password accounts (D-16)', () => {
  type Sent = { to: string[]; template: { id: string; variables: { action_url: string } } };
  const OWNER = 'owner@example.com';
  const PASSWORD = 'correct-horse-battery';
  const ownerBody = { email: OWNER, password: PASSWORD, name: 'Owner' };

  let db: Db;
  let auth: ReturnType<typeof makeOwnerAuth>;
  let sent: Sent[];
  let savedOwnerEmail: string | undefined;

  function makeOwnerAuth(d: Db) {
    return betterAuth({
      baseURL: 'http://localhost:3000',
      secret: 'test-secret-test-secret-test-secret-0123456789',
      database: memoryAdapter(d),
      emailAndPassword: emailAndPasswordOptions,
      emailVerification: emailVerificationOptions,
      plugins: [admin({ defaultRole: 'member' })],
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
    });
  }

  const verifyToken = (s: Sent) =>
    new URL(s.template.variables.action_url).searchParams.get('token') ?? '';

  beforeEach(() => {
    savedOwnerEmail = process.env.OWNER_EMAIL;
    process.env.OWNER_EMAIL = OWNER;
    vi.stubEnv('RESEND_API_KEY', 'test-key');
    db = { user: [], session: [], account: [], verification: [] };
    auth = makeOwnerAuth(db);
    sent = [];
    pendingAfter.length = 0;

    prismaMock.$queryRaw.mockReset();
    prismaMock.$queryRaw.mockResolvedValue([{ count: 1 }]);
    prismaMock.inviteToken.findUnique.mockReset();
    prismaMock.inviteToken.updateMany.mockReset();
    prismaMock.user.findUnique.mockReset();
    prismaMock.user.update.mockReset();
    prismaMock.user.findUnique.mockImplementation((async (args: { where: { id: string } }) =>
      db.user.find((u) => u.id === args.where.id) ?? null) as never);
    prismaMock.user.update.mockImplementation((async (args: {
      where: { id: string };
      data: Record<string, unknown>;
    }) => {
      const row = db.user.find((u) => u.id === args.where.id);
      if (!row) return null;
      Object.assign(row, args.data);
      return row;
    }) as never);
    prismaMock.inviteToken.findUnique.mockResolvedValue(inviteRow({ email: OWNER }));
    prismaMock.inviteToken.updateMany.mockResolvedValue({ count: 1 });

    server.use(
      http.post('https://api.resend.com/emails', async ({ request }) => {
        sent.push((await request.json()) as Sent);
        return HttpResponse.json({ id: 'email-id' });
      }),
    );
  });

  afterEach(() => {
    if (savedOwnerEmail === undefined) delete process.env.OWNER_EMAIL;
    else process.env.OWNER_EMAIL = savedOwnerEmail;
    vi.unstubAllEnvs();
  });

  const promotedToOwner = () =>
    prismaMock.user.update.mock.calls.some(
      (c) => (c[0] as { data?: { role?: string } }).data?.role === 'owner',
    );

  it('refuses OWNER_EMAIL sign-up without an invite and creates no user', async () => {
    expect(await codeOf(auth.api.signUpEmail({ body: ownerBody }))).toBe('INVITE_REQUIRED');
    expect(db.user).toHaveLength(0);
  });

  it('creates an invited OWNER_EMAIL sign-up as an unverified member, never promoted', async () => {
    await auth.api.signUpEmail({ body: ownerBody, headers: cookieHeaders() });
    await flushAfter();
    expect(db.user).toHaveLength(1);
    expect(db.user[0].role).toBe('member');
    expect(db.user[0].emailVerified).toBe(false);
    expect(promotedToOwner()).toBe(false);
  });

  it('refuses sign-in while unverified and does not promote or create a session', async () => {
    await auth.api.signUpEmail({ body: ownerBody, headers: cookieHeaders() });
    await flushAfter();
    expect(
      await codeOf(auth.api.signInEmail({ body: { email: OWNER, password: PASSWORD } })),
    ).toBe('EMAIL_NOT_VERIFIED');
    expect(db.user[0].role).toBe('member');
    expect(db.session).toHaveLength(0);
    expect(promotedToOwner()).toBe(false);
  });

  it('promotes to owner after the emailed link verifies and signs in', async () => {
    await auth.api.signUpEmail({ body: ownerBody, headers: cookieHeaders() });
    await flushAfter();
    expect(sent.length).toBeGreaterThan(0);
    const res = await auth.api.verifyEmail({
      query: { token: verifyToken(sent[0]), callbackURL: '/verify/complete' },
      asResponse: true,
    });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/verify/complete');
    expect(db.session).toHaveLength(1);
    expect(db.user[0].emailVerified).toBe(true);
    expect(db.user[0].role).toBe('owner');
  });

  it('control: an invited non-owner address verifies and stays member', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(inviteRow());
    await auth.api.signUpEmail({ body, headers: cookieHeaders() });
    await flushAfter();
    const res = await auth.api.verifyEmail({
      query: { token: verifyToken(sent[0]), callbackURL: '/verify/complete' },
      asResponse: true,
    });
    expect(res.status).toBe(302);
    expect(db.user[0].emailVerified).toBe(true);
    expect(db.user[0].role).toBe('member');
    expect(promotedToOwner()).toBe(false);
  });
});

describe('src/lib/auth.ts wiring (source assertions)', () => {
  const src = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/auth.ts'), 'utf8');

  it('does not configure session.cookieCache', () => {
    expect(src).not.toMatch(/cookieCache\s*:/);
  });

  it.each(['inviteGateBefore', 'inviteFinalizeAfter', 'guardAuthPaths', 'guardOAuthProxyCallback', 'ownerPromoteOnSession', 'createAuthMiddleware'])(
    'references %s',
    (id) => {
      expect(src).toContain(id);
    },
  );

  it('takes baseURL, trustedOrigins and disabledPaths from resolveAuthOrigins (D-20)', () => {
    expect(src).toMatch(/baseURL:\s*authOrigins\.baseURL/);
    expect(src).toMatch(/trustedOrigins:\s*authOrigins\.trustedOrigins/);
    expect(src).toMatch(/disabledPaths:\s*authOrigins\.disabledPaths/);
    expect(src).not.toMatch(/process\.env\.BETTER_AUTH_URL/);
  });

  it('routes API errors to /login', () => {
    expect(src).toMatch(/errorURL:\s*"\/login"/);
  });
});
