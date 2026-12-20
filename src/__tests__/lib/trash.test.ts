// DATA-06 / D-09, D-10: the permanent purge shared by the daily cron and the
// owner's Trash actions. The DB row goes first, guarded on deletedAt so a
// concurrent restore wins; R2 cleanup runs only after a guarded delete of
// exactly one row, and its failures are counted and logged, never thrown.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockDeleteImageFiles = vi.fn();

vi.mock('@/lib/images', () => ({
  deleteImageFiles: (...args: unknown[]) => mockDeleteImageFiles(...args),
}));

import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

import { PURGE_BATCH, purgePhotos, purgeExpiredTrash } from '@/lib/trash';
import { trashCutoff } from '@/lib/soft-delete';

const rows = [
  { id: 'x', originalPath: 'originals/a/x.webp' },
  { id: 'y', originalPath: 'originals/a/y.webp' },
];

describe('purgePhotos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.photo.findMany.mockResolvedValue(rows);
    prismaMock.photo.deleteMany.mockResolvedValue({ count: 1 });
    prismaMock.photo.count.mockResolvedValue(0);
    mockDeleteImageFiles.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('selects every trashed photo, oldest deletion first, in a batch of PURGE_BATCH', async () => {
    await purgePhotos({});
    expect(PURGE_BATCH).toBe(100);
    expect(prismaMock.photo.findMany).toHaveBeenCalledWith({
      where: { deletedAt: { not: null } },
      select: { id: true, originalPath: true },
      orderBy: [{ deletedAt: 'asc' }, { id: 'asc' }],
      take: 100,
    });
  });

  it('limits candidates to the given ids, still trashed only', async () => {
    await purgePhotos({ ids: ['x'] });
    expect(prismaMock.photo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deletedAt: { not: null }, id: { in: ['x'] } } }),
    );
  });

  it('deletes the DB row (guarded on deletedAt) before its R2 objects, row by row', async () => {
    const res = await purgePhotos({});

    expect(prismaMock.photo.deleteMany).toHaveBeenNthCalledWith(1, {
      where: { id: 'x', deletedAt: { not: null } },
    });
    expect(prismaMock.photo.deleteMany).toHaveBeenNthCalledWith(2, {
      where: { id: 'y', deletedAt: { not: null } },
    });
    expect(mockDeleteImageFiles).toHaveBeenNthCalledWith(1, 'x', 'originals/a/x.webp');
    expect(mockDeleteImageFiles).toHaveBeenNthCalledWith(2, 'y', 'originals/a/y.webp');

    const dbOrder = prismaMock.photo.deleteMany.mock.invocationCallOrder;
    const r2Order = mockDeleteImageFiles.mock.invocationCallOrder;
    expect(dbOrder[0]).toBeLessThan(r2Order[0]);
    expect(r2Order[0]).toBeLessThan(dbOrder[1]);
    expect(dbOrder[1]).toBeLessThan(r2Order[1]);

    expect(res).toEqual({ purged: 2, failed: 0, remaining: 0 });
  });

  it('leaves R2 alone when the guarded delete matched nothing (restored meanwhile)', async () => {
    prismaMock.photo.deleteMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });

    const res = await purgePhotos({});

    expect(mockDeleteImageFiles).toHaveBeenCalledTimes(1);
    expect(mockDeleteImageFiles).toHaveBeenCalledWith('y', 'originals/a/y.webp');
    expect(res).toEqual({ purged: 1, failed: 0, remaining: 0 });
  });

  it('retries a failed R2 cleanup once in the same run and counts it as purged, not failed', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockDeleteImageFiles.mockRejectedValueOnce(Object.assign(new Error('boom'), { name: 'S3ServiceException' }));

    const res = await purgePhotos({});

    expect(res).toEqual({ purged: 2, failed: 0, remaining: 0 });
    expect(mockDeleteImageFiles).toHaveBeenCalledTimes(3);
    expect(mockDeleteImageFiles).toHaveBeenNthCalledWith(1, 'x', 'originals/a/x.webp');
    expect(mockDeleteImageFiles).toHaveBeenNthCalledWith(2, 'x', 'originals/a/x.webp');
    expect(spy).not.toHaveBeenCalled();
  });

  it('counts an R2 failure after the retry, logs the id without keys, and keeps going', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const boom = Object.assign(new Error('boom'), { name: 'S3ServiceException' });
    mockDeleteImageFiles.mockRejectedValueOnce(boom).mockRejectedValueOnce(boom);

    const res = await purgePhotos({});

    expect(res).toEqual({ purged: 2, failed: 1, remaining: 0 });
    expect(mockDeleteImageFiles).toHaveBeenCalledTimes(3);
    expect(mockDeleteImageFiles.mock.calls.filter(([id]) => id === 'x')).toHaveLength(2);
    expect(mockDeleteImageFiles).toHaveBeenLastCalledWith('y', 'originals/a/y.webp');
    expect(spy).toHaveBeenCalledTimes(1);
    const [label, ctx] = spy.mock.calls[0];
    expect(label).toBe('purge: R2 cleanup failed');
    expect(ctx).toEqual({ id: 'x' });
    expect(JSON.stringify(spy.mock.calls[0])).not.toContain('originals/a/x.webp');
  });

  it('never retries (or calls R2) when the guarded delete matched nothing', async () => {
    prismaMock.photo.deleteMany.mockResolvedValue({ count: 0 });
    mockDeleteImageFiles.mockRejectedValue(new Error('boom'));
    const res = await purgePhotos({});
    expect(mockDeleteImageFiles).not.toHaveBeenCalled();
    expect(res).toEqual({ purged: 0, failed: 0, remaining: 0 });
  });

  it('deletes the row before the first cleanup attempt, also when retrying', async () => {
    prismaMock.photo.findMany.mockResolvedValue([rows[0]]);
    mockDeleteImageFiles.mockRejectedValueOnce(new Error('boom'));
    await purgePhotos({});
    const db = prismaMock.photo.deleteMany.mock.invocationCallOrder[0];
    const r2 = mockDeleteImageFiles.mock.invocationCallOrder;
    expect(r2).toHaveLength(2);
    expect(db).toBeLessThan(r2[0]);
  });

  it('reports what still matches the same candidate filter as remaining', async () => {
    prismaMock.photo.count.mockResolvedValue(7);
    const res = await purgePhotos({ ids: ['x', 'y'] });
    expect(prismaMock.photo.count).toHaveBeenCalledWith({
      where: { deletedAt: { not: null }, id: { in: ['x', 'y'] } },
    });
    expect(res.remaining).toBe(7);
  });

  it('returns zeros when nothing is trashed', async () => {
    prismaMock.photo.findMany.mockResolvedValue([]);
    const res = await purgePhotos({});
    expect(prismaMock.photo.deleteMany).not.toHaveBeenCalled();
    expect(mockDeleteImageFiles).not.toHaveBeenCalled();
    expect(res).toEqual({ purged: 0, failed: 0, remaining: 0 });
  });
});

describe('purgeExpiredTrash', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.photo.findMany.mockResolvedValue([]);
    prismaMock.photo.count.mockResolvedValue(0);
  });

  it('purges only photos trashed more than 30 days before now, 100 at a time', async () => {
    const now = new Date('2026-12-14T06:17:00.000Z');
    const cutoff = trashCutoff(now);
    expect(cutoff.toISOString()).toBe('2026-11-14T06:17:00.000Z');

    await purgeExpiredTrash(now);

    expect(prismaMock.photo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { deletedAt: { not: null, lt: cutoff } },
        take: 100,
      }),
    );
    expect(prismaMock.photo.count).toHaveBeenCalledWith({
      where: { deletedAt: { not: null, lt: cutoff } },
    });
  });
});
