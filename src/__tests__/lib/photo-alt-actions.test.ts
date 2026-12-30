import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRevalidatePath = vi.fn();
const mockUpdateTag = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
  updateTag: (...args: unknown[]) => mockUpdateTag(...args),
  revalidateTag: vi.fn(),
  cacheLife: () => {},
  cacheTag: () => {},
  unstable_cacheLife: () => {},
  unstable_cacheTag: () => {},
}));

const mockRequireRole = vi.fn();

vi.mock('@/lib/session', () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  getSession: vi.fn(),
  requireSession: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({ auth: { api: { getSession: vi.fn() } } }));

import '../mocks/prisma';
import { PUBLIC_PHOTOS_TAG } from '@/lib/cache-tags';
import { prismaMock } from '../mocks/prisma';
import { reviewAltText, retryAltText, queueMissingAltText } from '@/lib/photo-alt-actions';

const session = (id: string, role: string) => ({
  user: { id, name: role, email: `${role}@test.com`, role },
  session: { id: 's', token: 't' },
});
const owner = session('owner-1', 'owner');
const admin = session('admin-1', 'admin');

const input = { photoId: 'p1', altText: '  a dog on a porch ' };

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireRole.mockResolvedValue(owner);
  prismaMock.photo.updateMany.mockResolvedValue({ count: 1 });
});

// The text is public at once, so what a member sends waits instead (INVITE-01).
it.each([
  ['reviewAltText', () => reviewAltText(input)],
  ['retryAltText', () => retryAltText('p1')],
  ['queueMissingAltText', () => queueMissingAltText()],
])('%s is for the owner and admins', async (_n, act) => {
  mockRequireRole.mockRejectedValue(new Error('NEXT_REDIRECT'));
  await expect(act()).rejects.toThrow('NEXT_REDIRECT');
  expect(mockRequireRole).toHaveBeenCalledWith(['owner', 'admin']);
  expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
});

describe('reviewAltText', () => {
  it('rejects invalid input before any database call', async () => {
    expect(await reviewAltText({ ...input, altText: '   ' })).toEqual({ ok: false, error: 'INVALID_INPUT' });
    expect(await reviewAltText({ ...input, photoId: '' })).toEqual({ ok: false, error: 'INVALID_INPUT' });
    expect(await reviewAltText('nope' as never)).toEqual({ ok: false, error: 'INVALID_INPUT' });
    expect(prismaMock.photo.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
  });

  it('returns NOT_FOUND when no row matched the guarded write', async () => {
    prismaMock.photo.updateMany.mockResolvedValue({ count: 0 });
    expect(await reviewAltText(input)).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(mockUpdateTag).not.toHaveBeenCalled();
  });

  it.each([['owner', owner], ['admin', admin]])('%s reviews: writes the public fields and expires the public cache', async (_n, s) => {
    mockRequireRole.mockResolvedValue(s);
    expect(await reviewAltText(input)).toEqual({ ok: true });

    expect(prismaMock.photo.updateMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.photo.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', published: true, deletedAt: null },
      data: {
        altText: 'a dog on a porch',
        altReviewedAt: expect.any(Date),
        altRequestedAt: null,
      },
    });
    expect(mockUpdateTag).toHaveBeenCalledWith(PUBLIC_PHOTOS_TAG);
    for (const path of ['/photos', '/richard-hudson-sr', '/', '/dashboard/photos']) {
      expect(mockRevalidatePath).toHaveBeenCalledWith(path);
    }
  });

  it('leaves both captions alone', async () => {
    await reviewAltText(input);
    expect(Object.keys(prismaMock.photo.updateMany.mock.calls[0][0].data).join()).not.toMatch(/caption/i);
  });

});

describe('retryAltText', () => {
  it('rejects an invalid id', async () => {
    expect(await retryAltText('')).toEqual({ ok: false, error: 'INVALID_INPUT' });
    expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
  });

  it('queues without touching altText or caption, and is idempotent', async () => {
    expect(await retryAltText('p1')).toEqual({ ok: true });
    expect(await retryAltText('p1')).toEqual({ ok: true });
    for (const [arg] of prismaMock.photo.updateMany.mock.calls) {
      expect(arg).toEqual({
        where: { id: 'p1', published: true, deletedAt: null, altReviewedAt: null },
        data: { altRequestedAt: expect.any(Date) },
      });
      expect(Object.keys(arg.data)).not.toContain('altReviewedAt');
      expect(Object.keys(arg.data)).not.toContain('altText');
      expect(Object.keys(arg.data)).not.toContain('caption');
    }
  });

  it('refuses to re-queue a reviewed photo, so reviewed alt text stays (IN-B02)', async () => {
    prismaMock.photo.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.photo.findUnique.mockResolvedValue({
      deletedAt: null,
      altReviewedAt: new Date('2026-12-01T00:00:00Z'),
    } as never);
    expect(await retryAltText('p1')).toEqual({ ok: false, error: 'INVALID_INPUT' });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
    expect(mockUpdateTag).not.toHaveBeenCalled();
  });

  it('returns NOT_FOUND when the guarded write matched nothing and the photo is gone', async () => {
    prismaMock.photo.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.photo.findUnique.mockResolvedValue(null);
    expect(await retryAltText('p1')).toEqual({ ok: false, error: 'NOT_FOUND' });
    prismaMock.photo.findUnique.mockResolvedValue({
      deletedAt: new Date('2026-12-01T00:00:00Z'),
      altReviewedAt: new Date('2026-12-01T00:00:00Z'),
    } as never);
    expect(await retryAltText('p1')).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('revalidates only the dashboard, never the public tag', async () => {
    await retryAltText('p1');
    expect(mockUpdateTag).not.toHaveBeenCalled();
    expect(mockRevalidatePath.mock.calls).toEqual([['/dashboard/photos']]);
  });
});

describe('queueMissingAltText', () => {
  it.each([['owner', owner], ['admin', admin]])('%s queues every live unreviewed photo with no suggestion', async (_n, s) => {
    mockRequireRole.mockResolvedValue(s);
    prismaMock.photo.updateMany.mockResolvedValue({ count: 7 });
    expect(await queueMissingAltText()).toEqual({ ok: true, queued: 7 });
    expect(prismaMock.photo.updateMany).toHaveBeenCalledWith({
      where: { published: true, deletedAt: null, altReviewedAt: null, altRequestedAt: null, altText: null },
      data: { altRequestedAt: expect.any(Date) },
    });
    expect(mockRevalidatePath.mock.calls).toEqual([['/dashboard/photos']]);
    expect(mockUpdateTag).not.toHaveBeenCalled();
  });

  it('count 0 is still ok', async () => {
    prismaMock.photo.updateMany.mockResolvedValue({ count: 0 });
    expect(await queueMissingAltText()).toEqual({ ok: true, queued: 0 });
  });
});
