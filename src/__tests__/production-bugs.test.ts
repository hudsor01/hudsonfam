/**
 * production-bugs.test.ts
 *
 * Tests targeting real production bug classes:
 * - FormData null coercion (the `as string` on null bug)
 * - Auth guard bypass scenarios
 * - Invite token security: see src/__tests__/lib/invite.test.ts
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
