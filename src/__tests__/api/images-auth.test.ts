import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const mockGetSession = vi.fn();
const mockSend = vi.fn();

vi.mock('@/lib/auth', () => ({
  auth: { api: { getSession: (...args: unknown[]) => mockGetSession(...args) } },
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error('NEXT_REDIRECT:' + url);
  },
}));

vi.mock('@/lib/images', () => ({
  resolveImageKey: (id: string, size: string) => `derived/${id}-${size}.webp`,
  getS3Client: () => ({ send: (...args: unknown[]) => mockSend(...args) }),
}));

import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

import { GET } from '@/app/api/images/[...path]/route';

function makeRequest(photoId: string): NextRequest {
  const url = `http://localhost/api/images/${photoId}`;
  return { url, nextUrl: new URL(url) } as unknown as NextRequest;
}

function call(photoId: string) {
  return GET(makeRequest(photoId), { params: Promise.resolve({ path: [photoId] }) });
}

function makeSession(user: Record<string, unknown>) {
  return {
    user: { id: 'user-1', name: 'Test', email: 'test@test.com', role: 'member', ...user },
    session: { id: 'session-1', token: 'token', userId: 'user-1' },
  };
}

async function* body() {
  yield new Uint8Array([1, 2, 3]);
}

describe('GET /api/images/[...path] auth gate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.session.deleteMany.mockResolvedValue({ count: 1 });
    mockSend.mockResolvedValue({ Body: body(), ContentType: 'image/webp' });
  });

  it('returns 401 for an unpublished photo with no session', async () => {
    prismaMock.photo.findUnique.mockResolvedValue({ id: 'p1', published: false, originalPath: null } as never);
    mockGetSession.mockResolvedValue(null);

    const res = await call('p1');

    expect(res.status).toBe(401);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('returns 401 and revokes sessions for a banned user requesting an unpublished photo', async () => {
    prismaMock.photo.findUnique.mockResolvedValue({ id: 'p1', published: false, originalPath: null } as never);
    mockGetSession.mockResolvedValue(makeSession({ banned: true }));

    const res = await call('p1');

    expect(res.status).toBe(401);
    expect(mockSend).not.toHaveBeenCalled();
    expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
  });

  it.each([false, null, undefined])('serves an unpublished photo when banned is %s', async (banned) => {
    prismaMock.photo.findUnique.mockResolvedValue({ id: 'p1', published: false, originalPath: null } as never);
    mockGetSession.mockResolvedValue(makeSession({ banned }));

    const res = await call('p1');

    expect(res.status).toBe(200);
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(prismaMock.session.deleteMany).not.toHaveBeenCalled();
  });

  it('serves a published photo without consulting the session', async () => {
    prismaMock.photo.findUnique.mockResolvedValue({ id: 'p1', published: true, originalPath: null } as never);

    const res = await call('p1');

    expect(res.status).toBe(200);
    expect(mockGetSession).not.toHaveBeenCalled();
  });
});
