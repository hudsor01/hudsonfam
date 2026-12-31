import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const { getSessionMock, processImageMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  processImageMock: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  auth: { api: { getSession: getSessionMock } },
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('@/lib/images', () => ({
  processImage: processImageMock,
  deleteImageFiles: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/owner-notice', () => ({ tellOwner: vi.fn() }));

import '../mocks/prisma';
import { prismaMock, passthroughTransaction } from '../mocks/prisma';
import { POST } from '@/app/api/photos/route';
import { UPLOAD_COPY } from '@/lib/upload-constants';
import { chicagoDayStart, nextChicagoDayStart } from '@/lib/upload-limits';
import { PERMISSION_DENIED_MESSAGE } from '@/lib/action-result';
import { FEATURED_FULL_MESSAGE, FEATURED_MAX } from '@/lib/featured';

type Role = 'owner' | 'admin' | 'member';

function session(role: Role, banned: boolean | null = false) {
  return { user: { id: `${role}-1`, role, banned }, session: { id: 'sess-1' } };
}

const JPEG = [0xff, 0xd8, 0xff, 0xe0];

function request(collectionId?: string, bytes = JPEG): NextRequest {
  const fd = new FormData();
  fd.set('file', new File([new Uint8Array(bytes)], 'a.jpg', { type: 'image/jpeg' }));
  if (collectionId) fd.set('collectionId', collectionId);
  return { headers: new Headers(), formData: async () => fd } as unknown as NextRequest;
}

/** The counter keys written, in order. */
const counted = () => prismaMock.$queryRaw.mock.calls.map((c) => c[2]);
const MINUTE = 'upload|member-1|minute';
const DAY = 'upload|member-1|day';
const decodeError = (reason: 'decode' | 'pixel_limit') =>
  Object.assign(new Error('x'), { name: 'ImageDecodeError', reason });

const NOW = new Date('2026-12-11T05:59:00Z');

describe('POST /api/photos upload limits (UPL-03)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    getSessionMock.mockReset();
    processImageMock.mockReset();
    processImageMock.mockResolvedValue({
      originalPath: 'originals/unassigned/p.webp',
      thumbnailPath: 'derived/p-thumbnail.webp',
      width: 10,
      height: 10,
      takenAt: null,
    });
    // The photo create runs inside an interactive $transaction (DATA-01).
    prismaMock.$transaction.mockReset();
    passthroughTransaction();
    prismaMock.collection.findUnique.mockReset();
    prismaMock.collectionPhoto.count.mockReset();
    prismaMock.collectionPhoto.create.mockReset();
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.count.mockReset();
    prismaMock.photo.count.mockResolvedValue(0);
    prismaMock.rateLimit.findUnique.mockReset();
    prismaMock.rateLimit.findUnique.mockResolvedValue(null);
    prismaMock.$queryRaw.mockReset();
    prismaMock.$queryRaw.mockResolvedValue([{ count: 1 }]);
    prismaMock.photo.create.mockReset();
    prismaMock.photo.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      ...data,
      createdAt: new Date('2026-12-07T00:00:00Z'),
    }));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('429 burst_limit with Retry-After 60 when 30 uploads in the last minute', async () => {
    getSessionMock.mockResolvedValue(session('member'));
    prismaMock.photo.count.mockResolvedValueOnce(30);
    const res = await POST(request());
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.burstLimit, code: 'burst_limit' });
    expect(res.headers.get('Retry-After')).toBe('60');
    expect(processImageMock).not.toHaveBeenCalled();
  });

  it('429 daily_limit for a member at 300 today', async () => {
    getSessionMock.mockResolvedValue(session('member'));
    prismaMock.photo.count.mockResolvedValueOnce(29).mockResolvedValueOnce(300);
    const res = await POST(request());
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.dailyLimit, code: 'daily_limit' });
    // Seconds until the next Chicago midnight (NOW is 60 s before it).
    const untilMidnight = (nextChicagoDayStart(NOW).getTime() - NOW.getTime()) / 1000;
    expect(res.headers.get('Retry-After')).toBe(String(untilMidnight));
    expect(processImageMock).not.toHaveBeenCalled();
  });

  it('allows a member at 299 today', async () => {
    getSessionMock.mockResolvedValue(session('member'));
    prismaMock.photo.count.mockResolvedValueOnce(29).mockResolvedValueOnce(299);
    const res = await POST(request());
    expect(res.status).toBe(201);
  });

  it('applies the daily cap to admin', async () => {
    getSessionMock.mockResolvedValue(session('admin'));
    prismaMock.photo.count.mockResolvedValueOnce(0).mockResolvedValueOnce(300);
    const res = await POST(request());
    expect(res.status).toBe(429);
    expect((await res.json()).code).toBe('daily_limit');
  });

  it('owner is exempt from the daily cap (one count call)', async () => {
    getSessionMock.mockResolvedValue(session('owner'));
    const res = await POST(request());
    expect(res.status).toBe(201);
    expect(prismaMock.photo.count).toHaveBeenCalledTimes(1);
  });

  it('owner still hits the burst limit', async () => {
    getSessionMock.mockResolvedValue(session('owner'));
    prismaMock.photo.count.mockResolvedValueOnce(30);
    const res = await POST(request());
    expect(res.status).toBe(429);
    expect((await res.json()).code).toBe('burst_limit');
  });

  it('counts by uploader with a 60 s burst window and the Chicago day start', async () => {
    getSessionMock.mockResolvedValue(session('member'));
    await POST(request());
    expect(prismaMock.photo.count).toHaveBeenCalledTimes(2);
    expect(prismaMock.photo.count.mock.calls[0][0]).toEqual({
      where: {
        uploadedById: 'member-1',
        createdAt: { gte: new Date(NOW.getTime() - 60_000) },
      },
    });
    expect(prismaMock.photo.count.mock.calls[1][0]).toEqual({
      where: { uploadedById: 'member-1', createdAt: { gte: chicagoDayStart(NOW) } },
    });
  });

  it('stops the 31st attempt in a minute before any decode, even with no stored photos', async () => {
    getSessionMock.mockResolvedValue(session('owner'));
    prismaMock.$queryRaw.mockResolvedValue([{ count: 31 }]);
    const res = await POST(request());
    expect(res.status).toBe(429);
    expect((await res.json()).code).toBe('burst_limit');
    expect(res.headers.get('Retry-After')).toBe('60');
    expect(processImageMock).not.toHaveBeenCalled();
  });

  it('counts the attempt before the decode, and a good upload only once', async () => {
    getSessionMock.mockResolvedValue(session('member'));
    const res = await POST(request());
    expect(res.status).toBe(201);
    expect(counted()).toEqual([MINUTE]);
    expect(prismaMock.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      processImageMock.mock.invocationCallOrder[0],
    );
  });

  it('counts a file that is not a photo toward the day', async () => {
    getSessionMock.mockResolvedValue(session('member'));
    const res = await POST(request(undefined, [1, 2, 3, 4]));
    expect(res.status).toBe(400);
    expect(counted()).toEqual([MINUTE, DAY]);
  });

  it.each([
    ['decode', 400, UPLOAD_COPY.unreadable],
    ['pixel_limit', 413, UPLOAD_COPY.tooLarge],
  ] as const)('counts a %s failure toward the day', async (reason, status, error) => {
    getSessionMock.mockResolvedValue(session('member'));
    processImageMock.mockRejectedValue(decodeError(reason));
    const res = await POST(request());
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error });
    expect(counted()).toEqual([MINUTE, DAY]);
  });

  it('does not charge the day for a server error', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    getSessionMock.mockResolvedValue(session('member'));
    processImageMock.mockRejectedValue(new Error('storage down'));
    const res = await POST(request());
    expect(res.status).toBe(500);
    expect(counted()).toEqual([MINUTE]);
    errorSpy.mockRestore();
  });

  it('still explains the file problem when the count cannot be saved', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    getSessionMock.mockResolvedValue(session('member'));
    prismaMock.$queryRaw
      .mockResolvedValueOnce([{ count: 1 }])
      .mockRejectedValueOnce(new Error('db'));
    const res = await POST(request(undefined, [1, 2, 3, 4]));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.unreadable });
    errorSpy.mockRestore();
  });

  it('404 for a missing collection without counting', async () => {
    getSessionMock.mockResolvedValue(session('owner'));
    prismaMock.collection.findUnique.mockResolvedValue(null);
    const res = await POST(request('nope'));
    expect(res.status).toBe(404);
    expect(prismaMock.photo.count).not.toHaveBeenCalled();
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  });

  it('403 for a member on Featured without counting', async () => {
    getSessionMock.mockResolvedValue(session('member'));
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'featured-1', kind: 'surface', slug: 'featured', createdById: null,
    });
    const res = await POST(request('featured-1'));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: PERMISSION_DENIED_MESSAGE });
    expect(prismaMock.photo.count).not.toHaveBeenCalled();
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  });

  it('409 for an owner on a full Featured without counting', async () => {
    getSessionMock.mockResolvedValue(session('owner'));
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'featured-1', kind: 'surface', slug: 'featured', createdById: null,
    });
    prismaMock.collectionPhoto.count.mockResolvedValue(FEATURED_MAX);
    const res = await POST(request('featured-1'));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: FEATURED_FULL_MESSAGE });
    expect(prismaMock.photo.count).not.toHaveBeenCalled();
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  });

  it('403 for a banned user without counting', async () => {
    getSessionMock.mockResolvedValue(session('owner', true));
    prismaMock.session.deleteMany.mockResolvedValue({ count: 1 });
    const res = await POST(request());
    expect(res.status).toBe(403);
    expect(prismaMock.photo.count).not.toHaveBeenCalled();
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  });
});
