// DATA-06 / D-08, D-09: owner-only Trash actions. requireRole(["owner"]) runs
// first (admins and members are redirected away), then zod parses the id.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRevalidatePath = vi.fn();
const mockUpdateTag = vi.fn();
const mockRevalidateTag = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
  updateTag: (...args: unknown[]) => mockUpdateTag(...args),
  revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
}));

const mockRequireRole = vi.fn();

vi.mock('@/lib/session', () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
}));

const mockPurgePhotos = vi.fn();

vi.mock('@/lib/trash', () => ({
  purgePhotos: (...args: unknown[]) => mockPurgePhotos(...args),
}));

import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

import { restorePhoto, purgePhoto, emptyTrash } from '@/lib/trash-actions';

const ownerSession = {
  user: { id: 'owner-1', name: 'Owner', email: 'owner@example.invalid', role: 'owner' },
  session: { id: 'session-1', token: 'token' },
};

const INVALID_INPUT = { ok: false, error: 'INVALID_INPUT' };
const NOT_FOUND = { ok: false, error: 'NOT_FOUND' };

function expectTrashRevalidated() {
  expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/photos');
  expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/photos/trash');
  // DATA-08: the cached public photo readers are expired with read-your-own-writes.
  expect(mockUpdateTag).toHaveBeenCalledTimes(1);
  expect(mockUpdateTag).toHaveBeenCalledWith('public-photos');
  expect(mockRevalidateTag).not.toHaveBeenCalled();
}

describe('trash-actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(ownerSession);
    prismaMock.photo.updateMany.mockResolvedValue({ count: 1 });
    mockPurgePhotos.mockResolvedValue({ purged: 1, failed: 0, remaining: 0 });
  });

  describe('owner gate (D-08)', () => {
    const calls: Array<[string, () => Promise<unknown>]> = [
      ['restorePhoto', () => restorePhoto('p1')],
      ['purgePhoto', () => purgePhoto('p1')],
      ['emptyTrash', () => emptyTrash()],
    ];

    it.each(calls)('%s requires the owner role, before anything else', async (_name, run) => {
      await run();
      expect(mockRequireRole).toHaveBeenCalledTimes(1);
      expect(mockRequireRole).toHaveBeenCalledWith(['owner']);
      const gate = mockRequireRole.mock.invocationCallOrder[0];
      for (const fn of [prismaMock.photo.updateMany, mockPurgePhotos]) {
        for (const order of fn.mock.invocationCallOrder) expect(gate).toBeLessThan(order);
      }
    });

    it.each(calls)('%s does nothing when requireRole rejects a non-owner', async (_name, run) => {
      mockRequireRole.mockRejectedValue(new Error('NEXT_REDIRECT:/'));
      await expect(run()).rejects.toThrow('NEXT_REDIRECT');
      expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
      expect(mockPurgePhotos).not.toHaveBeenCalled();
      expect(mockRevalidatePath).not.toHaveBeenCalled();
      expect(mockUpdateTag).not.toHaveBeenCalled();
    });
  });

  describe('restorePhoto', () => {
    it('clears deletedAt and deletedById on a trashed photo only', async () => {
      const res = await restorePhoto('p1');
      expect(res).toEqual({ ok: true });
      expect(prismaMock.photo.updateMany).toHaveBeenCalledWith({
        where: { id: 'p1', deletedAt: { not: null } },
        data: { deletedAt: null, deletedById: null },
      });
      expectTrashRevalidated();
    });

    it('never touches album memberships (they were kept through the soft delete)', async () => {
      await restorePhoto('p1');
      for (const fn of Object.values(prismaMock.collectionPhoto)) {
        expect(fn).not.toHaveBeenCalled();
      }
    });

    it('returns NOT_FOUND when the photo is missing or not in the Trash', async () => {
      prismaMock.photo.updateMany.mockResolvedValue({ count: 0 });
      expect(await restorePhoto('p1')).toEqual(NOT_FOUND);
      expect(mockRevalidatePath).not.toHaveBeenCalled();
      expect(mockUpdateTag).not.toHaveBeenCalled();
    });

    it.each(['', 'x'.repeat(65), 42, null])('rejects an invalid id (%s) with no Prisma call', async (id) => {
      expect(await restorePhoto(id as string)).toEqual(INVALID_INPUT);
      expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
      expect(mockUpdateTag).not.toHaveBeenCalled();
    });
  });

  describe('purgePhoto', () => {
    it('purges the one trashed photo through the shared helper', async () => {
      const res = await purgePhoto('p1');
      expect(res).toEqual({ ok: true });
      expect(mockPurgePhotos).toHaveBeenCalledWith({ ids: ['p1'] });
      expectTrashRevalidated();
    });

    it('is still ok when the row is gone but R2 cleanup failed (logged by the helper)', async () => {
      mockPurgePhotos.mockResolvedValue({ purged: 1, failed: 1, remaining: 0 });
      expect(await purgePhoto('p1')).toEqual({ ok: true });
      expect(mockUpdateTag).toHaveBeenCalledWith('public-photos');
    });

    it('returns NOT_FOUND for a missing or non-trashed photo', async () => {
      mockPurgePhotos.mockResolvedValue({ purged: 0, failed: 0, remaining: 0 });
      expect(await purgePhoto('p1')).toEqual(NOT_FOUND);
      expect(mockRevalidatePath).not.toHaveBeenCalled();
      expect(mockUpdateTag).not.toHaveBeenCalled();
    });

    it.each(['', 'x'.repeat(65), undefined])('rejects an invalid id (%s) without purging', async (id) => {
      expect(await purgePhoto(id as string)).toEqual(INVALID_INPUT);
      expect(mockPurgePhotos).not.toHaveBeenCalled();
      expect(prismaMock.photo.deleteMany).not.toHaveBeenCalled();
      expect(mockUpdateTag).not.toHaveBeenCalled();
    });
  });

  describe('emptyTrash', () => {
    it('purges a batch of everything trashed and reports purged and remaining', async () => {
      mockPurgePhotos.mockResolvedValue({ purged: 100, failed: 2, remaining: 1 });
      const res = await emptyTrash();
      expect(mockPurgePhotos).toHaveBeenCalledWith({});
      expect(res).toEqual({ ok: true, purged: 100, remaining: 1 });
      expectTrashRevalidated();
    });

    it('is ok with zero purged when the Trash is already empty', async () => {
      mockPurgePhotos.mockResolvedValue({ purged: 0, failed: 0, remaining: 0 });
      expect(await emptyTrash()).toEqual({ ok: true, purged: 0, remaining: 0 });
      expectTrashRevalidated();
    });
  });
});
