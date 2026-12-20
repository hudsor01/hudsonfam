import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';
import {
  INVITE_COOKIE,
  INVITE_COOKIE_PATH,
  INVITE_RESERVATION_MS,
  classifyInvite,
  inviteCookieMaxAge,
  normalizeEmail,
  pendingInviteWhere,
} from '@/lib/invite';
import { inviteTokenSchema } from '@/lib/schemas';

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
    consumedAt: null,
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

  it('returns used when consumedAt is set but usedById was cleared (user deleted, SET NULL FK)', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(
      row({ usedAt: new Date(NOW.getTime() - DAY), usedById: null, consumedAt: new Date(NOW.getTime() - DAY) }),
    );
    expect(await classifyInvite('tok', NOW)).toEqual({ kind: 'used' });
  });

  it('returns used when usedById is set even without consumedAt (finalized before consumedAt existed)', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(row({ usedAt: null, usedById: 'u1' }));
    expect(await classifyInvite('tok', NOW)).toEqual({ kind: 'used' });
  });

  it('returns used, not expired, for an orphan-fixed invite (consumed, usedById null, expired)', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(
      row({ usedAt: new Date(NOW.getTime() - DAY), consumedAt: new Date(NOW.getTime() - DAY), expiresAt: NOW }),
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

describe('classifyInvite edge states', () => {
  beforeEach(() => {
    prismaMock.inviteToken.findUnique.mockReset();
  });

  it('is valid one millisecond before expiry', async () => {
    const expiresAt = new Date(NOW.getTime() + 1);
    prismaMock.inviteToken.findUnique.mockResolvedValue(row({ expiresAt }));
    expect(await classifyInvite('tok', NOW)).toEqual({
      kind: 'valid',
      email: 'kid@example.com',
      expiresAt,
    });
  });

  it('is expired one millisecond after expiry', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(row({ expiresAt: new Date(NOW.getTime() - 1) }));
    expect(await classifyInvite('tok', NOW)).toEqual({ kind: 'expired' });
  });

  it('returns used, not expired, when usedById is set and expiresAt is in the past', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(
      row({ usedById: 'u1', expiresAt: new Date(NOW.getTime() - DAY) }),
    );
    expect(await classifyInvite('tok', NOW)).toEqual({ kind: 'used' });
  });

  it('returns used, not expired, for a fresh reservation on an expired invite', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(
      row({ usedAt: new Date(NOW.getTime() - 60_000), expiresAt: new Date(NOW.getTime() - DAY) }),
    );
    expect(await classifyInvite('tok', NOW)).toEqual({ kind: 'used' });
  });

  it('passes an injection-style token to the lookup verbatim and returns none', async () => {
    const token = "'; DROP TABLE inviteToken; --";
    prismaMock.inviteToken.findUnique.mockResolvedValue(null);
    expect(await classifyInvite(token, NOW)).toEqual({ kind: 'none' });
    expect(prismaMock.inviteToken.findUnique).toHaveBeenCalledWith({ where: { token } });
  });

  it('exposes only kind, email and expiresAt for a valid invite', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(row());
    const state = await classifyInvite('tok', NOW);
    expect(Object.keys(state).sort()).toEqual(['email', 'expiresAt', 'kind']);
  });
});

describe('inviteTokenSchema bounds (signup guard)', () => {
  it('accepts 128 characters and rejects 129', () => {
    expect(inviteTokenSchema.safeParse('a'.repeat(128)).success).toBe(true);
    expect(inviteTokenSchema.safeParse('a'.repeat(129)).success).toBe(false);
  });
});

describe('pendingInviteWhere', () => {
  it('lists every unexpired, unconsumed invite, including abandoned claims', () => {
    expect(pendingInviteWhere(NOW)).toEqual({ consumedAt: null, usedById: null, expiresAt: { gt: NOW } });
  });

  it('excludes a consumed invite whose user was deleted (consumedAt set, usedById null)', () => {
    const consumed = row({ usedAt: new Date(NOW.getTime() - DAY), consumedAt: new Date(NOW.getTime() - DAY) });
    expect(consumed.usedById).toBe(pendingInviteWhere(NOW).usedById);
    expect(consumed.consumedAt).not.toBe(pendingInviteWhere(NOW).consumedAt);
  });

  it('covers every invite classifyInvite can return as valid (stale reservation stays visible)', async () => {
    const stale = row({ usedAt: new Date(NOW.getTime() - INVITE_RESERVATION_MS - 1) });
    prismaMock.inviteToken.findUnique.mockResolvedValue(stale);
    expect((await classifyInvite('tok', NOW)).kind).toBe('valid');
    const where = pendingInviteWhere(NOW);
    expect(stale.usedById).toBe(where.usedById);
    expect(stale.consumedAt).toBe(where.consumedAt);
    expect(stale.expiresAt.getTime()).toBeGreaterThan(where.expiresAt.gt.getTime());
  });

  it('is the filter the members page uses for Pending Invites', () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/(dashboard)/dashboard/members/page.tsx'),
      'utf8',
    );
    expect(src).toMatch(/where:\s*pendingInviteWhere\(/);
    expect(src).not.toMatch(/usedAt:\s*null/);
  });
});
