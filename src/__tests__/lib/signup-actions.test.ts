import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

const mockSet = vi.fn();
vi.mock('next/headers', () => ({
  cookies: async () => ({ set: mockSet }),
}));

import { startInviteSignup } from '@/app/(auth)/signup/actions';

const NOW = new Date('2026-12-07T12:00:00Z');

function invite(overrides: Record<string, unknown> = {}) {
  return {
    id: 'inv-1',
    token: 'tok',
    email: 'Family@Example.com',
    role: 'member',
    usedAt: null,
    usedById: null,
    expiresAt: new Date(NOW.getTime() + 7 * 86_400_000),
    createdBy: 'owner-1',
    createdAt: new Date(NOW.getTime() - 86_400_000),
    ...overrides,
  };
}

describe('startInviteSignup', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    mockSet.mockReset();
    prismaMock.inviteToken.findUnique.mockReset();
    prismaMock.inviteToken.updateMany.mockReset();
    prismaMock.inviteToken.create.mockReset();
    prismaMock.inviteToken.delete.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sets the scoped httpOnly invite cookie for a valid invite', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(invite());

    const result = await startInviteSignup('tok');

    expect(result).toEqual({ ok: true });
    expect(prismaMock.inviteToken.findUnique).toHaveBeenCalledWith({ where: { token: 'tok' } });
    expect(mockSet).toHaveBeenCalledTimes(1);
    expect(mockSet).toHaveBeenCalledWith('hf_invite', 'tok', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/api/auth',
      maxAge: 3600,
    });
  });

  it('sets secure in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    try {
      prismaMock.inviteToken.findUnique.mockResolvedValue(invite());
      await startInviteSignup('tok');
      expect(mockSet.mock.calls[0][2].secure).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('caps maxAge at the invite expiry when it is under an hour away', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(
      invite({ expiresAt: new Date(NOW.getTime() + 600_000) }),
    );

    const result = await startInviteSignup('tok');

    expect(result).toEqual({ ok: true });
    expect(mockSet.mock.calls[0][2].maxAge).toBe(600);
  });

  it('returns INVITE_USED and sets no cookie for a used invite', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(
      invite({ usedAt: new Date(NOW.getTime() - 60_000), usedById: 'user-2' }),
    );

    expect(await startInviteSignup('tok')).toEqual({ ok: false, code: 'INVITE_USED' });
    expect(mockSet).not.toHaveBeenCalled();
  });

  it('returns INVITE_EXPIRED and sets no cookie for an expired invite', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(
      invite({ expiresAt: new Date(NOW.getTime() - 1000) }),
    );

    expect(await startInviteSignup('tok')).toEqual({ ok: false, code: 'INVITE_EXPIRED' });
    expect(mockSet).not.toHaveBeenCalled();
  });

  it('returns INVITE_REQUIRED and sets no cookie for an unknown token', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(null);

    expect(await startInviteSignup('nope')).toEqual({ ok: false, code: 'INVITE_REQUIRED' });
    expect(mockSet).not.toHaveBeenCalled();
  });

  it('returns INVITE_REQUIRED without a DB lookup for an empty token', async () => {
    expect(await startInviteSignup('')).toEqual({ ok: false, code: 'INVITE_REQUIRED' });
    expect(prismaMock.inviteToken.findUnique).not.toHaveBeenCalled();
    expect(mockSet).not.toHaveBeenCalled();
  });

  it.each([
    ['129-char string', 'a'.repeat(129)],
    ['non-string', 42 as never],
  ])('returns INVITE_REQUIRED without DB or cookie for a %s', async (_n, token) => {
    expect(await startInviteSignup(token)).toEqual({ ok: false, code: 'INVITE_REQUIRED' });
    expect(prismaMock.inviteToken.findUnique).not.toHaveBeenCalled();
    expect(mockSet).not.toHaveBeenCalled();
  });

  it('never writes to InviteToken', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(invite());

    await startInviteSignup('tok');

    expect(prismaMock.inviteToken.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.inviteToken.create).not.toHaveBeenCalled();
    expect(prismaMock.inviteToken.delete).not.toHaveBeenCalled();
  });
});
