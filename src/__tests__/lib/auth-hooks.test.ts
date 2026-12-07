import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';
import { APIError } from 'better-auth/api';
import {
  inviteError,
  readInviteCookie,
  guardAuthPaths,
  inviteGateBefore,
  inviteFinalizeAfter,
  ownerPromoteOnSession,
} from '@/lib/auth-hooks';

const NOW = new Date('2026-06-01T12:00:00Z');
const DAY = 86_400_000;
const OWNER = 'Owner@Example.com';

function invite(overrides: Record<string, unknown> = {}) {
  return {
    id: 'i1',
    token: 'tok',
    email: 'Kid@Example.com ',
    role: 'member',
    usedAt: null,
    usedById: null,
    expiresAt: new Date(NOW.getTime() + 7 * DAY),
    createdBy: 'owner-1',
    createdAt: new Date(NOW.getTime() - DAY),
    ...overrides,
  };
}

const withCookie = (token = 'tok') => ({ path: '/sign-up/email', getCookie: () => token });

async function codeOf(p: Promise<unknown> | (() => unknown)): Promise<string | undefined> {
  try {
    if (typeof p === 'function') p();
    else await p;
  } catch (err) {
    return (err as { body?: { code?: string } }).body?.code;
  }
  return undefined;
}

let savedOwner: string | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  savedOwner = process.env.OWNER_EMAIL;
  process.env.OWNER_EMAIL = OWNER;
  prismaMock.inviteToken.findUnique.mockReset();
  prismaMock.inviteToken.updateMany.mockReset();
  prismaMock.user.findUnique.mockReset();
  prismaMock.user.update.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  if (savedOwner === undefined) delete process.env.OWNER_EMAIL;
  else process.env.OWNER_EMAIL = savedOwner;
});

describe('inviteError', () => {
  it('is a FORBIDDEN APIError whose code and message are the code', () => {
    const e = inviteError('INVITE_USED');
    expect(e).toBeInstanceOf(APIError);
    expect(e.status).toBe('FORBIDDEN');
    expect(e.body?.code).toBe('INVITE_USED');
    expect(e.message).toBe('INVITE_USED');
  });
});

describe('readInviteCookie', () => {
  it('reads via ctx.getCookie', () => {
    expect(readInviteCookie({ getCookie: (k) => (k === 'hf_invite' ? 'abc' : null) })).toBe('abc');
  });

  it('falls back to the request cookie header (URL-decoded)', () => {
    // happy-dom's Request drops the forbidden `cookie` header; use a structural stub.
    const request = { headers: new Headers({ cookie: 'other=1; hf_invite=a%2Bb' }) } as Request;
    expect(readInviteCookie({ request })).toBe('a+b');
  });

  it('falls back to ctx.headers cookie', () => {
    expect(readInviteCookie({ headers: new Headers({ cookie: 'hf_invite=xyz' }) })).toBe('xyz');
  });

  it('returns null for null ctx', () => {
    expect(readInviteCookie(null)).toBeNull();
  });

  it('returns null when no cookie present', () => {
    expect(readInviteCookie({ getCookie: () => null, headers: new Headers({ cookie: 'a=1' }) })).toBeNull();
  });
});

describe('guardAuthPaths', () => {
  it.each([
    '/admin/set-role',
    '/admin/impersonate-user',
    '/admin/set-user-password',
    '/admin/remove-user',
    '/admin/ban-user',
    '/admin/list-users',
    '/admin/anything',
  ])('blocks %s with ADMIN_ENDPOINTS_DISABLED', async (path) => {
    expect(await codeOf(() => guardAuthPaths({ path, getCookie: () => 'tok' }))).toBe(
      'ADMIN_ENDPOINTS_DISABLED',
    );
  });

  it.each(['/sign-in/email', '/sign-in/social', '/get-session', '/callback/google', '/sign-out'])(
    'allows %s',
    (path) => {
      expect(() => guardAuthPaths({ path, getCookie: () => null })).not.toThrow();
    },
  );

  it('rejects /sign-up/email without invite cookie', async () => {
    expect(await codeOf(() => guardAuthPaths({ path: '/sign-up/email', getCookie: () => null }))).toBe(
      'INVITE_REQUIRED',
    );
  });

  it('allows /sign-up/email with an invite cookie', () => {
    expect(() => guardAuthPaths(withCookie())).not.toThrow();
  });
});

describe('inviteGateBefore', () => {
  const user = { email: 'kid@example.com', emailVerified: false };

  it('fails closed with INVITE_REQUIRED when ctx is null', async () => {
    expect(await codeOf(inviteGateBefore(user, null))).toBe('INVITE_REQUIRED');
  });

  it('rejects with INVITE_REQUIRED when no cookie', async () => {
    expect(await codeOf(inviteGateBefore(user, { getCookie: () => null }))).toBe('INVITE_REQUIRED');
    expect(prismaMock.inviteToken.findUnique).not.toHaveBeenCalled();
  });

  it('rejects with INVITE_REQUIRED for unknown token', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(null);
    expect(await codeOf(inviteGateBefore(user, withCookie('nope')))).toBe('INVITE_REQUIRED');
  });

  it('rejects with INVITE_REQUIRED for email-less invite', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(invite({ email: null }));
    expect(await codeOf(inviteGateBefore(user, withCookie()))).toBe('INVITE_REQUIRED');
  });

  it('rejects expired invite with INVITE_EXPIRED without claiming', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(invite({ expiresAt: NOW }));
    expect(await codeOf(inviteGateBefore(user, withCookie()))).toBe('INVITE_EXPIRED');
    expect(prismaMock.inviteToken.updateMany).not.toHaveBeenCalled();
  });

  it('rejects email mismatch with INVITE_EMAIL_MISMATCH without claiming', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(invite());
    expect(
      await codeOf(inviteGateBefore({ email: 'other@example.com' }, withCookie())),
    ).toBe('INVITE_EMAIL_MISMATCH');
    expect(prismaMock.inviteToken.updateMany).not.toHaveBeenCalled();
  });

  it('claims atomically with the exact conditional updateMany', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(invite());
    prismaMock.inviteToken.updateMany.mockResolvedValue({ count: 1 });
    await inviteGateBefore({ email: ' KID@example.com' }, withCookie());
    expect(prismaMock.inviteToken.updateMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.inviteToken.updateMany).toHaveBeenCalledWith({
      where: {
        token: 'tok',
        expiresAt: { gt: NOW },
        OR: [
          { usedAt: null },
          { usedById: null, usedAt: { lt: new Date(NOW.getTime() - 5 * 60_000) } },
        ],
      },
      data: { usedAt: NOW },
    });
  });

  it('rejects with INVITE_USED when the claim affects 0 rows', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(invite());
    prismaMock.inviteToken.updateMany.mockResolvedValue({ count: 0 });
    expect(await codeOf(inviteGateBefore(user, withCookie()))).toBe('INVITE_USED');
  });

  it('forces role member even when invite.role is admin', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(invite({ role: 'admin' }));
    prismaMock.inviteToken.updateMany.mockResolvedValue({ count: 1 });
    expect(await inviteGateBefore(user, withCookie())).toEqual({ data: { role: 'member' } });
  });

  it('lets verified OWNER_EMAIL bypass the invite gate as owner', async () => {
    expect(
      await inviteGateBefore({ email: ' owner@example.COM', emailVerified: true }, null),
    ).toEqual({ data: { role: 'owner' } });
    expect(prismaMock.inviteToken.findUnique).not.toHaveBeenCalled();
  });

  it('does not let an unverified OWNER_EMAIL bypass the gate', async () => {
    expect(
      await codeOf(
        inviteGateBefore({ email: OWNER, emailVerified: false }, { getCookie: () => null }),
      ),
    ).toBe('INVITE_REQUIRED');
  });
});

describe('inviteFinalizeAfter', () => {
  it('records usedById for the cookie token and clears the cookie', async () => {
    prismaMock.inviteToken.updateMany.mockResolvedValue({ count: 1 });
    const setCookie = vi.fn();
    await inviteFinalizeAfter(
      { id: 'u1', email: 'kid@example.com', emailVerified: false, role: 'member' },
      { getCookie: () => 'tok', setCookie },
    );
    expect(prismaMock.inviteToken.updateMany).toHaveBeenCalledWith({
      where: { token: 'tok', usedById: null },
      data: { usedById: 'u1' },
    });
    expect(setCookie).toHaveBeenCalledWith('hf_invite', '', { maxAge: 0, path: '/api/auth' });
  });

  it('does not touch invites when there is no cookie', async () => {
    await inviteFinalizeAfter({ id: 'u1', email: 'kid@example.com' }, { getCookie: () => null });
    expect(prismaMock.inviteToken.updateMany).not.toHaveBeenCalled();
  });

  it('swallows and logs finalize failures', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    prismaMock.inviteToken.updateMany.mockRejectedValue(new Error('db down'));
    await expect(
      inviteFinalizeAfter({ id: 'u1', email: 'kid@example.com' }, { getCookie: () => 'tok' }),
    ).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalledWith('[auth] invite finalize failed', expect.any(Error));
    spy.mockRestore();
  });

  it('promotes verified OWNER_EMAIL (case-insensitive) to owner', async () => {
    await inviteFinalizeAfter(
      { id: 'o1', email: 'owner@EXAMPLE.com', emailVerified: true, role: 'member' },
      null,
    );
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: 'o1' },
      data: { role: 'owner' },
    });
  });

  it('does not promote unverified OWNER_EMAIL', async () => {
    await inviteFinalizeAfter(
      { id: 'o1', email: OWNER, emailVerified: false, role: 'member' },
      { getCookie: () => null },
    );
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });
});

describe('ownerPromoteOnSession', () => {
  it('promotes a verified owner whose role is not owner', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'o1',
      email: 'owner@example.com',
      emailVerified: true,
      role: 'member',
    });
    await ownerPromoteOnSession({ userId: 'o1' });
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: 'o1' },
      data: { role: 'owner' },
    });
  });

  it('never promotes an unverified owner email', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'o1',
      email: OWNER,
      emailVerified: false,
      role: 'member',
    });
    await ownerPromoteOnSession({ userId: 'o1' });
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it('does not write when already owner', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'o1',
      email: OWNER,
      emailVerified: true,
      role: 'owner',
    });
    await ownerPromoteOnSession({ userId: 'o1' });
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it('does not promote a non-owner email', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'kid@example.com',
      emailVerified: true,
      role: 'member',
    });
    await ownerPromoteOnSession({ userId: 'u1' });
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it('is a no-op when OWNER_EMAIL is unset', async () => {
    delete process.env.OWNER_EMAIL;
    await ownerPromoteOnSession({ userId: 'o1' });
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });
});
