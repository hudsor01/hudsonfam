import { describe, it, expect, beforeEach } from 'vitest';
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';
import {
  INVITE_COOKIE,
  INVITE_COOKIE_PATH,
  INVITE_RESERVATION_MS,
  classifyInvite,
  inviteCookieMaxAge,
  normalizeEmail,
} from '@/lib/invite';

const NOW = new Date('2026-06-01T12:00:00Z');
const DAY = 86_400_000;

function row(overrides: Record<string, unknown> = {}) {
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

describe('invite constants', () => {
  it('uses the hf_invite cookie scoped to /api/auth', () => {
    expect(INVITE_COOKIE).toBe('hf_invite');
    expect(INVITE_COOKIE_PATH).toBe('/api/auth');
    expect(INVITE_RESERVATION_MS).toBe(5 * 60_000);
  });

  it('normalizeEmail trims and lower-cases', () => {
    expect(normalizeEmail('  Kid@Example.COM ')).toBe('kid@example.com');
  });
});

describe('inviteCookieMaxAge', () => {
  it('caps at 3600 seconds for an invite 7 days out', () => {
    expect(inviteCookieMaxAge(new Date(NOW.getTime() + 7 * DAY), NOW)).toBe(3600);
  });

  it('returns remaining seconds for an invite 10 minutes out', () => {
    expect(inviteCookieMaxAge(new Date(NOW.getTime() + 10 * 60_000), NOW)).toBe(600);
  });

  it('never returns a negative value', () => {
    expect(inviteCookieMaxAge(new Date(NOW.getTime() - 60_000), NOW)).toBe(0);
  });
});

describe('classifyInvite', () => {
  beforeEach(() => {
    prismaMock.inviteToken.findUnique.mockReset();
    prismaMock.inviteToken.updateMany?.mockReset?.();
  });

  it('returns none for null token without querying', async () => {
    expect(await classifyInvite(null, NOW)).toEqual({ kind: 'none' });
    expect(prismaMock.inviteToken.findUnique).not.toHaveBeenCalled();
  });

  it('returns none for empty token', async () => {
    expect(await classifyInvite('', NOW)).toEqual({ kind: 'none' });
  });

  it('returns none for unknown token', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(null);
    expect(await classifyInvite('nope', NOW)).toEqual({ kind: 'none' });
    expect(prismaMock.inviteToken.findUnique).toHaveBeenCalledWith({ where: { token: 'nope' } });
  });

  it('returns none for an email-less invite (D-03)', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(row({ email: null }));
    expect(await classifyInvite('tok', NOW)).toEqual({ kind: 'none' });
  });

  it('returns none for a blank-email invite', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(row({ email: '   ' }));
    expect(await classifyInvite('tok', NOW)).toEqual({ kind: 'none' });
  });

  it('returns used when usedAt and usedById are set', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(
      row({ usedAt: new Date(NOW.getTime() - DAY), usedById: 'u1' }),
    );
    expect(await classifyInvite('tok', NOW)).toEqual({ kind: 'used' });
  });

  it('returns used for a fresh reservation (usedAt < 5 min ago, usedById null)', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(
      row({ usedAt: new Date(NOW.getTime() - 60_000), usedById: null }),
    );
    expect(await classifyInvite('tok', NOW)).toEqual({ kind: 'used' });
  });

  it('returns valid for a stale reservation (usedAt > 5 min ago, usedById null)', async () => {
    const expiresAt = new Date(NOW.getTime() + DAY);
    prismaMock.inviteToken.findUnique.mockResolvedValue(
      row({ usedAt: new Date(NOW.getTime() - 10 * 60_000), usedById: null, expiresAt }),
    );
    expect(await classifyInvite('tok', NOW)).toEqual({
      kind: 'valid',
      email: 'kid@example.com',
      expiresAt,
    });
  });

  it('returns expired when expiresAt <= now', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(row({ expiresAt: NOW }));
    expect(await classifyInvite('tok', NOW)).toEqual({ kind: 'expired' });
  });

  it('returns valid with normalized email for a fresh unused invite', async () => {
    const r = row();
    prismaMock.inviteToken.findUnique.mockResolvedValue(r);
    expect(await classifyInvite('tok', NOW)).toEqual({
      kind: 'valid',
      email: 'kid@example.com',
      expiresAt: r.expiresAt,
    });
  });
});
