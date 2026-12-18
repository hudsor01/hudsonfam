/**
 * production-bugs.test.ts
 *
 * Tests targeting real production bug classes:
 * - FormData null coercion (the `as string` on null bug)
 * - Auth guard bypass scenarios
 * - Invite token security (expired, used, invalid)
 * - Image sniff rejects SVG, HEIC and script bytes
 * - Database schema field alignment
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ============================================================
// Mock setup (must be before imports of modules under test)
// ============================================================

const mockRevalidatePath = vi.fn();
const mockUpdateTag = vi.fn();
const mockRevalidateTag = vi.fn();
const mockRedirect = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
  updateTag: (...args: unknown[]) => mockUpdateTag(...args),
  revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
  // Cache Components directives — no-ops (require Next's cacheComponents runtime).
  cacheLife: () => {},
  cacheTag: () => {},
  unstable_cacheLife: () => {},
  unstable_cacheTag: () => {},
}));

vi.mock('next/navigation', () => ({
  redirect: (...args: unknown[]) => mockRedirect(...args),
}));

const mockRequireRole = vi.fn();
const mockGetSession = vi.fn();
const mockRequireSession = vi.fn();

vi.mock('@/lib/session', () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  getSession: (...args: unknown[]) => mockGetSession(...args),
  requireSession: (...args: unknown[]) => mockRequireSession(...args),
}));

vi.mock('next/headers', () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}));

// Mock prisma
import './mocks/prisma';
import { prismaMock } from './mocks/prisma';

// ============================================================
// Imports of modules under test
// ============================================================

import {
  updateUserRole,
  banUser,
  deletePhoto,
  createInvite,
} from '@/lib/dashboard-actions';

import { GET as validateInviteGET } from '@/app/api/invite/validate/route';
import { NextRequest } from 'next/server';
import { sniffImageType } from '@/lib/image-sniff';

// ============================================================
// Helpers
// ============================================================

const fakeOwnerSession = {
  user: { id: 'user-1', name: 'Owner', email: 'owner@test.com', role: 'owner' },
  session: { id: 'session-1', token: 'token' },
};

function makeFormData(data: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [key, value] of Object.entries(data)) {
    fd.append(key, value);
  }
  return fd;
}

function createInviteRequest(params: Record<string, string> = {}): NextRequest {
  const url = new URL('http://localhost/api/invite/validate');
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  return new NextRequest(url);
}

// ============================================================
// 1. Auth Guard Tests — catches bypassed auth
// ============================================================

describe('Auth guard enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('updateUserRole does not update when auth fails (owner-only action)', async () => {
    mockRequireRole.mockRejectedValue(new Error('Forbidden'));

    await expect(updateUserRole('user-2', 'admin')).rejects.toThrow();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it('banUser does not ban when auth fails', async () => {
    mockRequireRole.mockRejectedValue(new Error('Forbidden'));

    await expect(banUser('user-2', 'spam')).rejects.toThrow();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it('deletePhoto does not delete when auth fails', async () => {
    mockRequireRole.mockRejectedValue(new Error('Unauthorized'));

    await expect(deletePhoto('photo-1')).rejects.toThrow();
    expect(prismaMock.photo.delete).not.toHaveBeenCalled();
  });

  it('createInvite does not create when auth fails (owner-only)', async () => {
    mockRequireRole.mockRejectedValue(new Error('Forbidden'));

    const formData = makeFormData({ email: 'test@test.com', role: 'member' });
    await expect(createInvite(formData)).rejects.toThrow();
    expect(prismaMock.inviteToken.create).not.toHaveBeenCalled();
  });

  it('updateUserRole requires owner only', async () => {
    mockRequireRole.mockResolvedValue(fakeOwnerSession);
    prismaMock.user.update.mockResolvedValue({ id: 'user-2' });

    await updateUserRole('user-2', 'admin');

    expect(mockRequireRole).toHaveBeenCalledWith(['owner']);
  });
});

// ============================================================
// 3. Invite Token Security
// ============================================================

describe('Invite token security', () => {
  beforeEach(() => {
    prismaMock.inviteToken.findUnique.mockReset();
  });

  it('rejects empty string tokens', async () => {
    const response = await validateInviteGET(createInviteRequest({ token: '' }));
    const body = await response.json();

    // Empty string is falsy, should be treated as "no token"
    // The route checks `if (!token)` — empty string is falsy in JS
    expect(body.valid).toBe(false);
  });

  it('rejects SQL-injection-style tokens', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue(null);

    const response = await validateInviteGET(
      createInviteRequest({ token: "'; DROP TABLE inviteToken; --" })
    );
    const body = await response.json();

    expect(body.valid).toBe(false);
    expect(body.error).toBe('Invalid invite token');
  });

  it('rejects token that just expired (boundary test)', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue({
      id: '1',
      token: 'just-expired',
      email: 'test@test.com',
      role: 'member',
      usedAt: null,
      usedById: null,
      expiresAt: new Date(Date.now() - 1000), // expired 1 second ago
      createdBy: 'user-1',
      createdAt: new Date(),
    });

    const response = await validateInviteGET(createInviteRequest({ token: 'just-expired' }));
    const body = await response.json();

    expect(body.valid).toBe(false);
    expect(body.error).toBe('Invite expired');
  });

  it('accepts token expiring in the future (boundary test)', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue({
      id: '1',
      token: 'not-expired',
      email: 'test@test.com',
      role: 'member',
      usedAt: null,
      usedById: null,
      expiresAt: new Date(Date.now() + 60000), // expires in 1 minute
      createdBy: 'user-1',
      createdAt: new Date(),
    });

    const response = await validateInviteGET(createInviteRequest({ token: 'not-expired' }));
    const body = await response.json();

    expect(body.valid).toBe(true);
    expect(body.email).toBe('test@test.com');
    expect(body).not.toHaveProperty('role');
  });

  it('rejects already-used token even if not expired', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue({
      id: '1',
      token: 'used-but-valid',
      email: 'test@test.com',
      role: 'member',
      usedAt: new Date(Date.now() - 3600000), // used 1 hour ago
      usedById: 'user-2',
      expiresAt: new Date(Date.now() + 86400000), // still valid
      createdBy: 'user-1',
      createdAt: new Date(),
    });

    const response = await validateInviteGET(createInviteRequest({ token: 'used-but-valid' }));
    const body = await response.json();

    expect(body.valid).toBe(false);
    expect(body.error).toBe('Invite already used');
  });

  it('checks usedAt BEFORE expiry (used takes priority)', async () => {
    // Token is both used AND expired — should report "already used" first
    prismaMock.inviteToken.findUnique.mockResolvedValue({
      id: '1',
      token: 'used-and-expired',
      email: 'test@test.com',
      role: 'member',
      usedAt: new Date(Date.now() - 86400000),
      usedById: 'user-2',
      expiresAt: new Date(Date.now() - 3600000), // also expired
      createdBy: 'user-1',
      createdAt: new Date(),
    });

    const response = await validateInviteGET(createInviteRequest({ token: 'used-and-expired' }));
    const body = await response.json();

    expect(body.valid).toBe(false);
    // The route checks usedAt before expiresAt, so it should say "already used"
    expect(body.error).toBe('Invite already used');
  });

  it('does not leak invite ID or createdBy in response', async () => {
    prismaMock.inviteToken.findUnique.mockResolvedValue({
      id: 'secret-id',
      token: 'valid-token',
      email: 'test@test.com',
      role: 'member',
      usedAt: null,
      usedById: null,
      expiresAt: new Date(Date.now() + 86400000),
      createdBy: 'user-1',
      createdAt: new Date(),
    });

    const response = await validateInviteGET(createInviteRequest({ token: 'valid-token' }));
    const body = await response.json();

    expect(body.valid).toBe(true);
    // Should only return valid, email, role — NOT id, createdBy, etc.
    expect(body.id).toBeUndefined();
    expect(body.createdBy).toBeUndefined();
    expect(body.token).toBeUndefined();
  });
});

// ============================================================
// 4. Photo Upload Validation
// ============================================================

describe('Photo upload validation', () => {
  // The sniff is tested directly here; the route's use of it (bytes decide, not
  // the declared MIME type) is covered in api/photos-upload-validation.test.ts.

  it('SVG, HEIC and script bytes are not accepted by the sniff', () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    expect(sniffImageType(enc('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    expect(sniffImageType(new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]))).toBeNull();
    expect(sniffImageType(enc('<script>alert(1)</script>'))).toBeNull();
  });
});

// ============================================================
// 5. Database Schema Validation
// ============================================================

describe('Database schema field alignment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeOwnerSession);
    prismaMock.inviteToken.create.mockResolvedValue({ id: 'invite-1', token: 'abc' });
  });

  it('createInvite data includes all required InviteToken fields', async () => {
    const formData = makeFormData({
      email: 'friend@example.com',
      role: 'member',
    });

    await createInvite(formData);

    const callArgs = prismaMock.inviteToken.create.mock.calls[0][0].data;
    expect(callArgs).toHaveProperty('token');
    expect(callArgs).toHaveProperty('email');
    expect(callArgs).toHaveProperty('role');
    expect(callArgs).toHaveProperty('expiresAt');
    expect(callArgs).toHaveProperty('createdBy');

    // token should be a UUID
    expect(typeof callArgs.token).toBe('string');
    expect(callArgs.token.length).toBeGreaterThan(0);

    // expiresAt should be a Date in the future
    expect(callArgs.expiresAt).toBeInstanceOf(Date);
    expect(callArgs.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });
});
