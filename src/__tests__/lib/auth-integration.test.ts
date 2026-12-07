// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';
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
    expect(calls[1][0]).toEqual({ where: { token: 'tok', usedById: null }, data: { usedById: userId } });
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

describe('src/lib/auth.ts wiring (source assertions)', () => {
  const src = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/auth.ts'), 'utf8');

  it('does not configure session.cookieCache', () => {
    expect(src).not.toMatch(/cookieCache\s*:/);
  });

  it.each(['inviteGateBefore', 'inviteFinalizeAfter', 'guardAuthPaths', 'ownerPromoteOnSession', 'createAuthMiddleware'])(
    'references %s',
    (id) => {
      expect(src).toContain(id);
    },
  );

  it('routes API errors to /login', () => {
    expect(src).toMatch(/errorURL:\s*"\/login"/);
  });
});
