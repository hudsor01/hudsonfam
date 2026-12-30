import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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

function call(photoId: string, size?: string) {
  const url = `http://localhost/api/images/${photoId}${size ? `?size=${size}` : ''}`;
  const req = { url, nextUrl: new URL(url) } as unknown as NextRequest;
  return GET(req, { params: Promise.resolve({ path: [photoId] }) });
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
    // clearAllMocks keeps implementations; reset so a test that forgets to set
    // a session is anonymous, never an earlier test's user.
    mockGetSession.mockReset();
    mockGetSession.mockResolvedValue(null);
    mockSend.mockReset();
    prismaMock.session.deleteMany.mockResolvedValue({ count: 1 });
    mockSend.mockResolvedValue({ Body: body(), ContentType: 'image/webp' });
  });

  it('returns 401 for an unpublished photo with no session', async () => {
    prismaMock.photo.findUnique.mockResolvedValue({ uploadedById: 'user-1', published: false, originalPath: null } as never);
    mockGetSession.mockResolvedValue(null);

    const res = await call('p1');

    expect(res.status).toBe(401);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('returns 401 and revokes sessions for a banned user requesting an unpublished photo', async () => {
    prismaMock.photo.findUnique.mockResolvedValue({ uploadedById: 'user-1', published: false, originalPath: null } as never);
    mockGetSession.mockResolvedValue(makeSession({ banned: true }));

    const res = await call('p1');

    expect(res.status).toBe(401);
    expect(mockSend).not.toHaveBeenCalled();
    expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
  });

  it.each([false, null, undefined])('serves a waiting photo to its sender when banned is %s', async (banned) => {
    prismaMock.photo.findUnique.mockResolvedValue({ uploadedById: 'user-1', published: false, originalPath: null } as never);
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

describe('cache headers (SEC-02)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.session.deleteMany.mockResolvedValue({ count: 1 });
    mockSend.mockImplementation(async () => ({ Body: body(), ContentType: 'image/webp' }));
  });

  it.each(['thumbnail', 'medium', 'original'])(
    'published photo (%s) gets the bounded public pair',
    async (size) => {
      prismaMock.photo.findUnique.mockResolvedValue({ id: 'p1', published: true, originalPath: null } as never);
      const res = await call('p1', size);
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('public, max-age=300');
      expect(res.headers.get('Vercel-CDN-Cache-Control')).toBe('public, max-age=3300');
      expect(res.headers.get('CDN-Cache-Control')).toBeNull();
      expect(res.headers.get('X-Robots-Tag')).toBeNull();
      expect(res.headers.get('Content-Type')).toBe('image/webp');
      expect(res.headers.get('Content-Length')).toBe('3');
    },
  );

  it('published photo with a session still gets the public pair', async () => {
    prismaMock.photo.findUnique.mockResolvedValue({ id: 'p1', published: true, originalPath: null } as never);
    mockGetSession.mockResolvedValue(makeSession({}));
    const res = await call('p1');
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=300');
    expect(res.headers.get('Vercel-CDN-Cache-Control')).toBe('public, max-age=3300');
  });

  it('unpublished photo with a session is private, no-store, noindex', async () => {
    prismaMock.photo.findUnique.mockResolvedValue({ uploadedById: 'user-1', published: false, originalPath: null } as never);
    mockGetSession.mockResolvedValue(makeSession({}));
    const res = await call('p1');
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(res.headers.get('CDN-Cache-Control')).toBeNull();
    expect(res.headers.get('Vercel-CDN-Cache-Control')).toBeNull();
  });

  it('401 is no-store', async () => {
    prismaMock.photo.findUnique.mockResolvedValue({ uploadedById: 'user-1', published: false, originalPath: null } as never);
    mockGetSession.mockResolvedValue(null);
    const res = await call('p1');
    expect(res.status).toBe(401);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('404 is no-store', async () => {
    prismaMock.photo.findUnique.mockResolvedValue(null);
    const res = await call('nope');
    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('400 is no-store', async () => {
    const res = await GET(makeRequest(''), { params: Promise.resolve({ path: [] }) });
    expect(res.status).toBe(400);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('NoSuchKey redirects 307 to the placeholder with no-store', async () => {
    prismaMock.photo.findUnique.mockResolvedValue({ id: 'p1', published: true, originalPath: null } as never);
    mockSend.mockRejectedValue(Object.assign(new Error('x'), { name: 'NoSuchKey' }));
    const res = await call('p1');
    expect(res.status).toBe(307);
    expect(res.headers.get('Location')).toContain('/api/images/placeholder/p1');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('empty Body redirects 307 with no-store', async () => {
    prismaMock.photo.findUnique.mockResolvedValue({ id: 'p1', published: true, originalPath: null } as never);
    mockSend.mockResolvedValue({ Body: undefined });
    const res = await call('p1');
    expect(res.status).toBe(307);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  describe('R2 error logging', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('other R2 errors are 502 no-store and log a summary, not the raw error', async () => {
      prismaMock.photo.findUnique.mockResolvedValue({ id: 'p1', published: true, originalPath: null } as never);
      // A secret on a non-message property (like SDK request metadata) must
      // never reach the log; the message itself is capped but logged by design.
      const raw = Object.assign(new Error('boom'), {
        config: { Authorization: 'secret-token-123' },
      });
      mockSend.mockRejectedValue(raw);
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const res = await call('p1');
      expect(res.status).toBe(502);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(spy).toHaveBeenCalledTimes(1);
      const args = spy.mock.calls[0];
      expect(args.some((a) => a instanceof Error)).toBe(false);
      expect(args).toEqual(['[images] R2 GetObject failed', { name: 'Error', message: 'boom' }]);
      const serialized = JSON.stringify(args);
      expect(serialized).not.toContain('secret-token-123');
      expect(serialized).not.toContain(' at ');
    });
  });
});

describe('size and object handling (QUAL-01)', () => {
  const published = { id: 'p1', published: true, originalPath: null, deletedAt: null };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockReset();
    mockGetSession.mockResolvedValue(null);
    mockSend.mockReset();
    prismaMock.photo.findUnique.mockResolvedValue(published as never);
    mockSend.mockImplementation(async () => ({ Body: body(), ContentType: 'image/webp' }));
  });

  it.each([
    [undefined, 'medium'],
    ['bogus', 'medium'],
    ['thumbnail', 'thumbnail'],
    ['medium', 'medium'],
    ['original', 'original'],
  ])('size %s resolves to the %s object key', async (size, expected) => {
    await call('p1', size);
    expect(mockSend.mock.calls[0][0].input.Key).toBe(`derived/p1-${expected}.webp`);
  });

  it('NotFound redirects 307 to the placeholder with no-store', async () => {
    mockSend.mockRejectedValue(Object.assign(new Error('x'), { name: 'NotFound' }));
    const res = await call('p1');
    expect(res.status).toBe(307);
    expect(res.headers.get('Location')).toMatch(/\/api\/images\/placeholder\/p1$/);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('httpStatusCode 404 redirects 307 to the placeholder with no-store', async () => {
    mockSend.mockRejectedValue(
      Object.assign(new Error('x'), { name: 'Unknown', $metadata: { httpStatusCode: 404 } })
    );
    const res = await call('p1');
    expect(res.status).toBe(307);
    expect(res.headers.get('Location')).toMatch(/\/api\/images\/placeholder\/p1$/);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('defaults Content-Type to image/webp and sets Content-Length', async () => {
    mockSend.mockImplementation(async () => ({ Body: body() }));
    const res = await call('p1');
    expect(res.headers.get('Content-Type')).toBe('image/webp');
    expect(res.headers.get('Content-Length')).toBe('3');
  });

  it('passes through the R2 ContentType', async () => {
    mockSend.mockImplementation(async () => ({ Body: body(), ContentType: 'image/jpeg' }));
    const res = await call('p1');
    expect(res.headers.get('Content-Type')).toBe('image/jpeg');
  });
});

describe('trashed photos (DATA-06 / D-18)', () => {
  const trashedAt = new Date('2026-12-01T00:00:00.000Z');

  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.session.deleteMany.mockResolvedValue({ count: 1 });
    mockSend.mockImplementation(async () => ({ Body: body(), ContentType: 'image/webp' }));
  });

  it('looks up deletedAt with the photo', async () => {
    prismaMock.photo.findUnique.mockResolvedValue(null);
    await call('p1');
    expect(prismaMock.photo.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ select: expect.objectContaining({ deletedAt: true }) }),
    );
  });

  // SHARE-03: a photo sent in from /share is nobody's but the owner's until it is approved.
  it.each([
    ['nobody signed in', null, 404],
    ['a member', 'member', 404],
    ['an admin', 'admin', 404],
    ['the owner', 'owner', 200],
  ])('a photo waiting for approval, asked for by %s', async (_who, role, status) => {
    prismaMock.photo.findUnique.mockResolvedValue(null);
    prismaMock.sharedPhoto.findUnique.mockResolvedValue({ originalPath: 'originals/unassigned/s1.webp' });
    mockGetSession.mockResolvedValue(role && makeSession({ role }));
    mockSend.mockClear();

    const res = await call('s1');

    expect(res.status).toBe(status);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(res.headers.get('Vercel-CDN-Cache-Control')).toBeNull();
    expect(mockSend).toHaveBeenCalledTimes(status === 200 ? 1 : 0);
  });

  it.each([true, false])('is a no-store 404 with no session (published %s), with no R2 call', async (published) => {
    prismaMock.photo.findUnique.mockResolvedValue({ id: 'p1', published, originalPath: null, deletedAt: trashedAt } as never);
    mockGetSession.mockResolvedValue(null);

    const res = await call('p1');

    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Location')).toBeNull();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it.each([
    ['member', true],
    ['member', false],
    ['admin', true],
    ['admin', false],
  ])('is a no-store 404 for a session with role %s (published %s), with no R2 call', async (role, published) => {
    prismaMock.photo.findUnique.mockResolvedValue({ id: 'p1', published, originalPath: null, deletedAt: trashedAt } as never);
    mockGetSession.mockResolvedValue(makeSession({ role }));

    const res = await call('p1');

    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('is a no-store 404 for a banned owner session (treated as no session)', async () => {
    prismaMock.photo.findUnique.mockResolvedValue({ id: 'p1', published: true, originalPath: null, deletedAt: trashedAt } as never);
    mockGetSession.mockResolvedValue(makeSession({ role: 'owner', banned: true }));

    const res = await call('p1');

    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(mockSend).not.toHaveBeenCalled();
  });

  it.each([true, false])('streams to an owner session as private, no-store, noindex (published %s)', async (published) => {
    prismaMock.photo.findUnique.mockResolvedValue({ id: 'p1', published, originalPath: null, deletedAt: trashedAt } as never);
    mockGetSession.mockResolvedValue(makeSession({ role: 'owner' }));

    const res = await call('p1', 'thumbnail');

    expect(res.status).toBe(200);
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(res.headers.get('Vercel-CDN-Cache-Control')).toBeNull();
    expect(res.headers.get('CDN-Cache-Control')).toBeNull();
  });

  it('keeps a live published photo public and session-free (deletedAt null)', async () => {
    prismaMock.photo.findUnique.mockResolvedValue({ id: 'p1', published: true, originalPath: null, deletedAt: null } as never);

    const res = await call('p1');

    expect(res.status).toBe(200);
    expect(mockGetSession).not.toHaveBeenCalled();
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=300');
  });

  // INVITE-01: a waiting photo is for the owner and the person who sent it.
  it.each([
    ['the sender', { id: 'sender' }, 200],
    ['the owner', { id: 'someone', role: 'owner' }, 200],
    ['another relative', { id: 'someone', role: 'member' }, 404],
    ['an admin who did not send it', { id: 'someone', role: 'admin' }, 404],
  ])('a waiting photo for %s', async (_who, user, status) => {
    prismaMock.photo.findUnique.mockResolvedValue({
      uploadedById: 'sender', published: false, originalPath: null, deletedAt: null,
    } as never);
    mockGetSession.mockResolvedValue(makeSession(user));

    const res = await call('p1');

    expect(res.status).toBe(status);
    expect(res.headers.get('Cache-Control')).toMatch(/no-store/);
    expect(mockSend).toHaveBeenCalledTimes(status === 200 ? 1 : 0);
  });
});
