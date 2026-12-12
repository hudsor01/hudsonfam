import { describe, it, expect, beforeEach } from 'vitest';
import '@/lib/prisma'; // ensure prisma mock is loaded
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';
import { GET } from '@/app/api/invite/validate/route';
import { NextRequest } from 'next/server';

function createRequest(searchParams: Record<string, string> = {}): NextRequest {
  const url = new URL('http://localhost/api/invite/validate');
  for (const [key, value] of Object.entries(searchParams)) {
    url.searchParams.set(key, value);
  }
  return new NextRequest(url);
}

describe('GET /api/invite/validate', () => {
  beforeEach(() => {
    prismaMock.inviteToken.findUnique.mockReset();
  });

  it('returns { valid: false } when no token provided', async () => {
    const response = await GET(createRequest());

    const body = await response.json();
    expect(body.valid).toBe(false);
    expect(body.error).toBe('No token provided');
  });

  it('answers a 129-char token like an invalid one without a DB lookup', async () => {
    const response = await GET(createRequest({ token: 'a'.repeat(129) }));

    expect(await response.json()).toEqual({ valid: false, error: 'Invalid invite token' });
    expect(prismaMock.inviteToken.findUnique).not.toHaveBeenCalled();
  });

  it('returns { valid: false } for invalid token', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(null);

    const response = await GET(createRequest({ token: 'bad-token' }));

    const body = await response.json();
    expect(body.valid).toBe(false);
    expect(body.error).toBe('Invalid invite token');
  });

  it('returns { valid: false } for already used token', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue({
      id: '1',
      token: 'used-token',
      email: 'test@example.com',
      role: 'member',
      usedAt: new Date(),
      expiresAt: new Date(Date.now() + 86400000),
      createdBy: 'user-1',
      createdAt: new Date(),
    });

    const response = await GET(createRequest({ token: 'used-token' }));

    const body = await response.json();
    expect(body.valid).toBe(false);
    expect(body.error).toBe('Invite already used');
  });

  it('returns { valid: false } for expired token', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue({
      id: '1',
      token: 'expired-token',
      email: 'test@example.com',
      role: 'member',
      usedAt: null,
      expiresAt: new Date(Date.now() - 86400000), // expired yesterday
      createdBy: 'user-1',
      createdAt: new Date(),
    });

    const response = await GET(createRequest({ token: 'expired-token' }));

    const body = await response.json();
    expect(body.valid).toBe(false);
    expect(body.error).toBe('Invite expired');
  });

  it('returns { valid: true } with email and no role for valid token', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue({
      id: '1',
      token: 'valid-token',
      email: 'test@example.com',
      role: 'member',
      usedAt: null,
      expiresAt: new Date(Date.now() + 86400000), // expires tomorrow
      createdBy: 'user-1',
      createdAt: new Date(),
    });

    const response = await GET(createRequest({ token: 'valid-token' }));

    const body = await response.json();
    expect(body.valid).toBe(true);
    expect(body.email).toBe('test@example.com');
    expect(body).not.toHaveProperty('role');
  });

  it('agrees with classifyInvite: an abandoned reservation is valid again', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue({
      id: '1',
      token: 'stale-reservation',
      email: 'Test@Example.com',
      role: 'member',
      usedAt: new Date(Date.now() - 10 * 60_000), // reserved 10 min ago, never consumed
      usedById: null,
      expiresAt: new Date(Date.now() + 86400000),
      createdBy: 'user-1',
      createdAt: new Date(),
    });

    const response = await GET(createRequest({ token: 'stale-reservation' }));

    const body = await response.json();
    expect(body).toEqual({ valid: true, email: 'test@example.com' });
  });

  it('agrees with classifyInvite: a fresh reservation is still in use', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue({
      id: '1',
      token: 'fresh-reservation',
      email: 'test@example.com',
      role: 'member',
      usedAt: new Date(Date.now() - 60_000), // reserved 1 min ago
      usedById: null,
      expiresAt: new Date(Date.now() + 86400000),
      createdBy: 'user-1',
      createdAt: new Date(),
    });

    const response = await GET(createRequest({ token: 'fresh-reservation' }));

    const body = await response.json();
    expect(body).toEqual({ valid: false, error: 'Invite already used' });
  });

  it('treats an invite without an email as invalid (classifyInvite "none")', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue({
      id: '1',
      token: 'no-email',
      email: null,
      role: 'member',
      usedAt: null,
      usedById: null,
      expiresAt: new Date(Date.now() + 86400000),
      createdBy: 'user-1',
      createdAt: new Date(),
    });

    const response = await GET(createRequest({ token: 'no-email' }));

    const body = await response.json();
    expect(body).toEqual({ valid: false, error: 'Invalid invite token' });
  });
});
