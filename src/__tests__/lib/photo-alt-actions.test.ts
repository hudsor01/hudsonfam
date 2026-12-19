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
const member = session('member-1', 'member');

const live = (uploadedById: string) => ({ uploadedById, deletedAt: null });
const trashed = (uploadedById: string) => ({ uploadedById, deletedAt: new Date('2026-12-01T00:00:00Z') });

const input = { photoId: 'p1', altText: '  a dog on a porch ', caption: ' Rex ' };

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireRole.mockResolvedValue(owner);
  prismaMock.photo.updateMany.mockResolvedValue({ count: 1 });
});

describe('reviewAltText', () => {
  it('rejects invalid input before any database call', async () => {
    expect(await reviewAltText({ ...input, altText: '   ' })).toEqual({ ok: false, error: 'INVALID_INPUT' });
    expect(await reviewAltText({ ...input, photoId: '' })).toEqual({ ok: false, error: 'INVALID_INPUT' });
    expect(await reviewAltText('nope' as never)).toEqual({ ok: false, error: 'INVALID_INPUT' });
    expect(prismaMock.photo.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
  });

  it('denies a member who did not upload the photo', async () => {
    mockRequireRole.mockResolvedValue(member);
    prismaMock.photo.findUnique.mockResolvedValue(live('someone-else'));
    expect(await reviewAltText(input)).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
  });

  it('returns NOT_FOUND for a trashed or missing photo', async () => {
    mockRequireRole.mockResolvedValue(member);
    prismaMock.photo.findUnique.mockResolvedValue(trashed('member-1'));
    expect(await reviewAltText(input)).toEqual({ ok: false, error: 'NOT_FOUND' });
    prismaMock.photo.findUnique.mockResolvedValue(null);
    expect(await reviewAltText(input)).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
  });

  it('returns NOT_FOUND when no row matched the guarded write', async () => {
    prismaMock.photo.updateMany.mockResolvedValue({ count: 0 });
    expect(await reviewAltText(input)).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(mockUpdateTag).not.toHaveBeenCalled();
  });

  it('lets the uploader review, writes the public fields and expires the public cache', async () => {
    mockRequireRole.mockResolvedValue(member);
    prismaMock.photo.findUnique.mockResolvedValue(live('member-1'));
    expect(await reviewAltText(input)).toEqual({ ok: true });

    expect(prismaMock.photo.updateMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.photo.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', deletedAt: null },
      data: {
        altText: 'a dog on a porch',
        caption: 'Rex',
        captionSuggestion: null,
        altReviewedAt: expect.any(Date),
        altRequestedAt: null,
      },
    });
    expect(mockUpdateTag).toHaveBeenCalledWith(PUBLIC_PHOTOS_TAG);
    for (const path of ['/photos', '/richard-hudson-sr', '/', '/dashboard/photos']) {
      expect(mockRevalidatePath).toHaveBeenCalledWith(path);
    }
  });

  it('stores an empty caption as null', async () => {
    await reviewAltText({ ...input, caption: '' });
    expect(prismaMock.photo.updateMany.mock.calls[0][0].data.caption).toBeNull();
  });

  it.each([['owner', owner], ['admin', admin]])('%s skips the ownership lookup', async (_n, s) => {
    mockRequireRole.mockResolvedValue(s);
    expect(await reviewAltText(input)).toEqual({ ok: true });
    expect(prismaMock.photo.findUnique).not.toHaveBeenCalled();
  });
});

describe('retryAltText', () => {
  it('rejects an invalid id', async () => {
    expect(await retryAltText('')).toEqual({ ok: false, error: 'INVALID_INPUT' });
    expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
  });

  it('denies a member who did not upload the photo', async () => {
    mockRequireRole.mockResolvedValue(member);
    prismaMock.photo.findUnique.mockResolvedValue(live('someone-else'));
    expect(await retryAltText('p1')).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
  });

  it('returns NOT_FOUND for a trashed photo', async () => {
    mockRequireRole.mockResolvedValue(member);
    prismaMock.photo.findUnique.mockResolvedValue(trashed('member-1'));
    expect(await retryAltText('p1')).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('queues without touching altText or caption, and is idempotent', async () => {
    expect(await retryAltText('p1')).toEqual({ ok: true });
    expect(await retryAltText('p1')).toEqual({ ok: true });
    for (const [arg] of prismaMock.photo.updateMany.mock.calls) {
      expect(arg).toEqual({
        where: { id: 'p1', deletedAt: null, altReviewedAt: null },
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
  it('denies a member', async () => {
    mockRequireRole.mockResolvedValue(member);
    expect(await queueMissingAltText()).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
  });

  it.each([['owner', owner], ['admin', admin]])('%s queues every live unreviewed photo with no suggestion', async (_n, s) => {
    mockRequireRole.mockResolvedValue(s);
    prismaMock.photo.updateMany.mockResolvedValue({ count: 7 });
    expect(await queueMissingAltText()).toEqual({ ok: true, queued: 7 });
    expect(prismaMock.photo.updateMany).toHaveBeenCalledWith({
      where: { deletedAt: null, altReviewedAt: null, altRequestedAt: null, altText: null },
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
