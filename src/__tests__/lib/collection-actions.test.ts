import { describe, it, expect, vi, beforeEach } from 'vitest';

// ============================================================
// Mock setup (must be before imports of modules under test)
// ============================================================

const mockRevalidatePath = vi.fn();
const mockUpdateTag = vi.fn();
const mockRevalidateTag = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
  updateTag: (...args: unknown[]) => mockUpdateTag(...args),
  revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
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

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}));

// Mock prisma
import '../mocks/prisma';
import { PUBLIC_PHOTOS_TAG } from '@/lib/cache-tags';
import { prismaMock, passthroughTransaction } from '../mocks/prisma';

// ============================================================
// Imports of modules under test
// ============================================================

import {
  addPhotoToCollection,
  removePhotoFromCollection,
  reorderCollectionPhoto,
  setPhotoLayout,
  createCollection,
  updateCollection,
  deleteCollection,
} from '@/lib/collection-actions';
import { PHOTO_ID_LIST_MAX } from '@/lib/schemas';

// ============================================================
// Helpers
// ============================================================

const fakeSession = {
  user: { id: 'user-1', name: 'Owner', email: 'owner@test.com', role: 'owner' },
  session: { id: 'session-1', token: 'token' },
};

const adminSession = {
  user: { id: 'admin-1', name: 'Admin', email: 'admin@test.com', role: 'admin' },
  session: { id: 'session-2', token: 'token' },
};

const memberSession = {
  user: { id: 'member-1', name: 'Member', email: 'member@test.com', role: 'member' },
  session: { id: 'session-3', token: 'token' },
};

const ownerAlbum = { kind: 'album', slug: 'a', createdById: 'user-1' };
const memberAlbum = { kind: 'album', slug: 'mine', createdById: 'member-1' };
const otherAlbum = { kind: 'album', slug: 'theirs', createdById: 'someone-else' };
const legacyAlbum = { kind: 'album', slug: 'legacy', createdById: null };
const memorialSurface = { kind: 'surface', slug: 'memorial', createdById: null };
const featuredSurface = { kind: 'surface', slug: 'featured', createdById: null };

const NOT_FOUND = { ok: false, error: 'NOT_FOUND' };
const INVALID_INPUT = { ok: false, error: 'INVALID_INPUT' };

// D-06/D-01: the publish and the cover clearing run inside the transaction, so
// every test gets a passthrough transaction and a live photo by default.
beforeEach(() => {
  passthroughTransaction();
  prismaMock.photo.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.collection.updateMany.mockResolvedValue({ count: 0 });
});

function useTransactionPassthrough() {
  passthroughTransaction();
}

const livePhoto = (uploadedById: string) => ({ uploadedById, deletedAt: null });
const trashedPhoto = (uploadedById: string) => ({
  uploadedById,
  deletedAt: new Date('2026-12-01T00:00:00Z'),
});
const maxSortOrder = (sortOrder: number | null) => ({ _max: { sortOrder } });

/** The SQL text of the n-th `$queryRaw` tagged-template call. */
function rawSql(call = 0): string {
  const [strings] = prismaMock.$queryRaw.mock.calls[call] as [TemplateStringsArray, ...unknown[]];
  return strings.join('?');
}

// DATA-01: the Collection row lock is the first statement of the transaction,
// bound as a parameter, and runs before the sortOrder read or member re-read.
function expectCollectionLockBefore(
  read: { mock: { invocationCallOrder: number[] } },
  id: string,
  params: unknown[] = [id],
) {
  expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
  expect(rawSql()).toContain('FOR UPDATE');
  expect(rawSql()).toContain('"Collection"');
  expect(prismaMock.$queryRaw.mock.calls[0].slice(1)).toEqual(params);
  expect(prismaMock.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
    read.mock.invocationCallOrder[0]
  );
}

// Authorization is only as good as the row it checks: pin the lookup to the
// target collection id so a wrong-id lookup cannot pass against a fixture.
function expectCollectionLookup(id: string) {
  expect(prismaMock.collection.findUnique).toHaveBeenCalledTimes(1);
  expect(prismaMock.collection.findUnique).toHaveBeenCalledWith({
    where: { id },
    select: { kind: true, slug: true, createdById: true },
  });
}

function expectNoCollectionWrites() {
  expect(prismaMock.collectionPhoto.create).not.toHaveBeenCalled();
  expect(prismaMock.collectionPhoto.delete).not.toHaveBeenCalled();
  expect(prismaMock.collectionPhoto.deleteMany).not.toHaveBeenCalled();
  expect(prismaMock.collectionPhoto.update).not.toHaveBeenCalled();
  expect(prismaMock.$transaction).not.toHaveBeenCalled();
  expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  expect(prismaMock.photo.update).not.toHaveBeenCalled();
  expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
  expect(prismaMock.collection.update).not.toHaveBeenCalled();
  expect(prismaMock.collection.delete).not.toHaveBeenCalled();
}

// ============================================================
// Tests
// ============================================================

describe('addPhotoToCollection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
    // $transaction runs its callback against the same prismaMock so that
    // assertions on prismaMock.collectionPhoto.* inside the transaction stay valid.
    passthroughTransaction();
    prismaMock.$queryRaw.mockResolvedValue([]);
    prismaMock.photo.findUnique.mockResolvedValue(livePhoto('user-1'));
    prismaMock.collectionPhoto.aggregate.mockResolvedValue(maxSortOrder(null));
    // Default target collection is an album (exclusivity path).
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'col1',
      kind: 'album',
      slug: 'lake-trip',
      createdById: 'user-1',
    });
  });

  it('takes max(sortOrder)+1, not the member count, after a removal (members 0, 1, 3 -> 4)', async () => {
    prismaMock.collectionPhoto.aggregate.mockResolvedValue(maxSortOrder(3));
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    expect(await addPhotoToCollection('col1', 'p1')).toEqual({ ok: true });

    expect(prismaMock.collectionPhoto.aggregate).toHaveBeenCalledWith({
      where: { collectionId: 'col1' },
      _max: { sortOrder: true },
    });
    expect(prismaMock.collectionPhoto.count).not.toHaveBeenCalled();
    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledWith({
      data: { collectionId: 'col1', photoId: 'p1', sortOrder: 4 },
    });
  });

  it('starts an empty collection at sortOrder 0', async () => {
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    expect(await addPhotoToCollection('col1', 'p1')).toEqual({ ok: true });

    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledWith({
      data: { collectionId: 'col1', photoId: 'p1', sortOrder: 0 },
    });
  });

  it('locks the Collection row (FOR UPDATE, bound id) before reading max(sortOrder)', async () => {
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    await addPhotoToCollection('col1', 'p1');

    // Album target: the target plus every album holding p1 as cover or member.
    expectCollectionLockBefore(prismaMock.collectionPhoto.aggregate, 'col1', ['col1', 'p1', 'p1']);
    // The read and the write happen inside the same transaction.
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.$transaction.mock.calls[0][0]).toBeTypeOf('function');
  });

  it('sets photo published: true', async () => {
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    await addPhotoToCollection('col1', 'p1');

    expect(prismaMock.photo.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', deletedAt: null },
      data: { published: true },
    });
    expect(prismaMock.photo.update).not.toHaveBeenCalled();
  });

  it('revalidates surfaces', async () => {
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    await addPhotoToCollection('col1', 'p1');

    expect(mockRevalidatePath).toHaveBeenCalledWith('/photos');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/photos');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/richard-hudson-sr');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/');
  });

  it('requires role', async () => {
    mockRequireRole.mockRejectedValue(new Error('Forbidden'));

    await expect(addPhotoToCollection('col1', 'p1')).rejects.toThrow('Forbidden');
    expect(prismaMock.collectionPhoto.create).not.toHaveBeenCalled();
  });

  // ── COLL-01: album exclusivity ──────────────────────────────────────────

  it('removes the photo from other album collections in a single $transaction (album target)', async () => {
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 1 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    await addPhotoToCollection('col1', 'p1');

    // Exclusivity removal + create run inside exactly one transaction.
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.collectionPhoto.deleteMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledTimes(1);
  });

  it('restricts the exclusivity deleteMany to OTHER album-kind collections only', async () => {
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 1 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    await addPhotoToCollection('col1', 'p1');

    expect(prismaMock.collectionPhoto.deleteMany).toHaveBeenCalledWith({
      where: {
        photoId: 'p1',
        collectionId: { not: 'col1' },
        collection: { is: { kind: 'album' } },
      },
    });
  });

  it('does NOT remove anything when the target is a surface collection, but still locks and uses max+1', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'mem1',
      kind: 'surface',
      slug: 'memorial',
      createdById: null,
    });
    prismaMock.collectionPhoto.aggregate.mockResolvedValue(maxSortOrder(2));
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    expect(await addPhotoToCollection('mem1', 'p1')).toEqual({ ok: true });

    // Surface add: no exclusivity removal, but the same locked transaction.
    expect(prismaMock.collectionPhoto.deleteMany).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expectCollectionLockBefore(prismaMock.collectionPhoto.aggregate, 'mem1');
    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledWith({
      data: { collectionId: 'mem1', photoId: 'p1', sortOrder: 3 },
    });
    // Surface add still publishes + revalidates.
    expect(prismaMock.photo.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', deletedAt: null },
      data: { published: true },
    });
    expect(prismaMock.photo.update).not.toHaveBeenCalled();
    expect(mockRevalidatePath).toHaveBeenCalledWith('/photos');
  });

  // 50 WR-01: every Collection row the add writes (other albums' covers) or
  // whose memberships it deletes (exclusivity) is locked in ONE statement,
  // sorted by id, before the Photo row, so add, remove and reorder never wait
  // on each other in opposite orders.
  it('locks the target and every album holding the photo as cover or member, sorted by id, before the Photo row', async () => {
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 1 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});

    await addPhotoToCollection('col1', 'p1');

    const sql = rawSql().replace(/\s+/g, ' ');
    expect(sql).toContain('FROM "Collection" WHERE "id" = ?');
    expect(sql).toContain(`"kind" = 'album'`);
    expect(sql).toContain('"coverPhotoId" = ?');
    expect(sql).toContain('"id" IN (SELECT "collectionId" FROM "CollectionPhoto" WHERE "photoId" = ?)');
    expect(sql).toMatch(/ORDER BY "id" FOR UPDATE\s*$/);
    expect(prismaMock.$queryRaw.mock.calls[0].slice(1)).toEqual(['col1', 'p1', 'p1']);
    const lock = prismaMock.$queryRaw.mock.invocationCallOrder[0];
    // One lock statement only: no Collection row is locked later in the transaction.
    expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
    expect(lock).toBeLessThan(prismaMock.photo.updateMany.mock.invocationCallOrder[0]);
    expect(lock).toBeLessThan(prismaMock.collection.updateMany.mock.invocationCallOrder[0]);
    expect(lock).toBeLessThan(prismaMock.collectionPhoto.deleteMany.mock.invocationCallOrder[0]);
  });

  it('a surface target locks only its own Collection row', async () => {
    prismaMock.collection.findUnique.mockResolvedValue(memorialSurface);
    prismaMock.collectionPhoto.create.mockResolvedValue({});

    expect(await addPhotoToCollection('mem1', 'p1')).toEqual({ ok: true });

    expect(rawSql()).not.toContain('coverPhotoId');
    expect(prismaMock.$queryRaw.mock.calls[0].slice(1)).toEqual(['mem1']);
  });

  it('publishes inside the transaction after the lock and before the membership is created', async () => {
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});

    await addPhotoToCollection('col1', 'p1');

    const publish = prismaMock.photo.updateMany.mock.invocationCallOrder[0];
    expect(prismaMock.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(publish);
    expect(publish).toBeLessThan(prismaMock.collectionPhoto.create.mock.invocationCallOrder[0]);
  });

  it('rolls back with NOT_FOUND when the guarded publish matches no live photo (count 0)', async () => {
    prismaMock.photo.updateMany.mockResolvedValue({ count: 0 });

    expect(await addPhotoToCollection('col1', 'p1')).toEqual(NOT_FOUND);

    expect(prismaMock.collectionPhoto.create).not.toHaveBeenCalled();
    expect(prismaMock.collectionPhoto.deleteMany).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('clears the cover of every OTHER album that uses the photo, before the exclusivity deleteMany', async () => {
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 1 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});

    await addPhotoToCollection('col1', 'p1');

    expect(prismaMock.collection.updateMany).toHaveBeenCalledWith({
      where: { kind: 'album', id: { not: 'col1' }, coverPhotoId: 'p1' },
      data: { coverPhotoId: null },
    });
    expect(prismaMock.collection.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      prismaMock.collectionPhoto.deleteMany.mock.invocationCallOrder[0]
    );
  });

  it('does not clear any cover when the target is a surface', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'mem1',
      kind: 'surface',
      slug: 'memorial',
      createdById: null,
    });
    prismaMock.collectionPhoto.create.mockResolvedValue({});

    expect(await addPhotoToCollection('mem1', 'p1')).toEqual({ ok: true });

    expect(prismaMock.photo.updateMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.collection.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.collectionPhoto.deleteMany).not.toHaveBeenCalled();
  });

  it('maps a failed lock or sortOrder read like any other transaction error', async () => {
    prismaMock.$queryRaw.mockRejectedValue(prismaErr('P1001'));

    await expect(addPhotoToCollection('col1', 'p1')).rejects.toThrow('P1001');
    expect(prismaMock.collectionPhoto.aggregate).not.toHaveBeenCalled();
    expect(prismaMock.collectionPhoto.create).not.toHaveBeenCalled();
    expect(prismaMock.photo.update).not.toHaveBeenCalled();
  });
});

describe('addPhotoToCollection — featured max-9 guard (FEAT-04, D-21)', () => {
  const featured = { id: 'feat1', kind: 'surface', slug: 'featured', createdById: null };

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
    passthroughTransaction();
    prismaMock.$queryRaw.mockResolvedValue([]);
    prismaMock.photo.findUnique.mockResolvedValue(livePhoto('user-1'));
    prismaMock.collectionPhoto.aggregate.mockResolvedValue(maxSortOrder(null));
  });

  it('returns FEATURED_FULL for a 10th featured add and creates no row', async () => {
    prismaMock.collection.findUnique.mockResolvedValue(featured);
    prismaMock.collectionPhoto.count.mockResolvedValue(9);

    expect(await addPhotoToCollection('feat1', 'p10')).toEqual({
      ok: false,
      error: 'FEATURED_FULL',
    });

    expect(prismaMock.collectionPhoto.count).toHaveBeenCalledWith({
      where: { collectionId: 'feat1', photo: { deletedAt: null } },
    });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(prismaMock.collectionPhoto.create).not.toHaveBeenCalled();
    expect(prismaMock.photo.update).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('allows the add when featured holds 8 photos', async () => {
    prismaMock.collection.findUnique.mockResolvedValue(featured);
    prismaMock.collectionPhoto.count.mockResolvedValue(8);
    prismaMock.collectionPhoto.aggregate.mockResolvedValue(maxSortOrder(7));
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    expect(await addPhotoToCollection('feat1', 'p9')).toEqual({ ok: true });

    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledWith({
      data: { collectionId: 'feat1', photoId: 'p9', sortOrder: 8 },
    });
  });

  it('D-21: 9 rows of which 1 is trashed leave room for one more, placed after the trashed slot', async () => {
    prismaMock.collection.findUnique.mockResolvedValue(featured);
    // 9 membership rows; only the non-trashed filter sees 8.
    prismaMock.collectionPhoto.count.mockImplementation(
      async (args: { where: { photo?: { deletedAt: null } } }) =>
        args.where.photo?.deletedAt === null ? 8 : 9
    );
    prismaMock.collectionPhoto.aggregate.mockResolvedValue(maxSortOrder(8));
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    expect(await addPhotoToCollection('feat1', 'p10')).toEqual({ ok: true });

    // max+1 runs over every member, trashed included, so a restore cannot collide.
    expect(prismaMock.collectionPhoto.aggregate).toHaveBeenCalledWith({
      where: { collectionId: 'feat1' },
      _max: { sortOrder: true },
    });
    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledWith({
      data: { collectionId: 'feat1', photoId: 'p10', sortOrder: 9 },
    });
  });

  it('does NOT fire the guard (or count) for album collections at >= 9 photos', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'album1',
      kind: 'album',
      slug: 'big-album',
      createdById: 'user-1',
    });
    prismaMock.collectionPhoto.count.mockResolvedValue(20);
    prismaMock.collectionPhoto.aggregate.mockResolvedValue(maxSortOrder(19));
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    await expect(addPhotoToCollection('album1', 'p21')).resolves.toEqual({ ok: true });

    expect(prismaMock.collectionPhoto.count).not.toHaveBeenCalled();
    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledWith({
      data: { collectionId: 'album1', photoId: 'p21', sortOrder: 20 },
    });
  });

  it('does NOT fire the guard for a non-featured surface collection at >= 9 photos', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'mem1',
      kind: 'surface',
      slug: 'memorial',
      createdById: null,
    });
    prismaMock.collectionPhoto.count.mockResolvedValue(15);
    prismaMock.collectionPhoto.aggregate.mockResolvedValue(maxSortOrder(14));
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    await expect(addPhotoToCollection('mem1', 'p16')).resolves.toEqual({ ok: true });

    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledWith({
      data: { collectionId: 'mem1', photoId: 'p16', sortOrder: 15 },
    });
  });
});

describe('removePhotoFromCollection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
  });

  it('deletes using composite key', async () => {
    prismaMock.collectionPhoto.delete.mockResolvedValue({});

    expect(await removePhotoFromCollection('col1', 'p1')).toEqual({ ok: true });

    expect(prismaMock.collectionPhoto.delete).toHaveBeenCalledWith({
      where: { collectionId_photoId: { collectionId: 'col1', photoId: 'p1' } },
    });
  });

  // 50 WR-01: the same lock protocol as add and reorder.
  it('locks the Collection row (FOR UPDATE, bound id) before deleting the membership', async () => {
    prismaMock.collectionPhoto.delete.mockResolvedValue({});

    expect(await removePhotoFromCollection('col1', 'p1')).toEqual({ ok: true });

    expectCollectionLockBefore(prismaMock.collectionPhoto.delete, 'col1');
    expect(prismaMock.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      prismaMock.collection.updateMany.mock.invocationCallOrder[0]
    );
  });

  it('deletes the membership and clears that album cover in one transaction', async () => {
    prismaMock.collectionPhoto.delete.mockResolvedValue({});

    expect(await removePhotoFromCollection('col1', 'p1')).toEqual({ ok: true });

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.collection.updateMany).toHaveBeenCalledWith({
      where: { id: 'col1', coverPhotoId: 'p1' },
      data: { coverPhotoId: null },
    });
    expect(prismaMock.collectionPhoto.delete.mock.invocationCallOrder[0]).toBeLessThan(
      prismaMock.collection.updateMany.mock.invocationCallOrder[0]
    );
  });

  it('returns NOT_FOUND and leaves the cover alone when the membership is gone (P2025)', async () => {
    prismaMock.collectionPhoto.delete.mockRejectedValue(prismaErr('P2025'));

    expect(await removePhotoFromCollection('col1', 'p1')).toEqual(NOT_FOUND);
    expect(prismaMock.collection.updateMany).not.toHaveBeenCalled();
  });

  it('does NOT call photo.update', async () => {
    prismaMock.collectionPhoto.delete.mockResolvedValue({});

    await removePhotoFromCollection('col1', 'p1');

    expect(prismaMock.photo.update).not.toHaveBeenCalled();
  });

  it('revalidates surfaces', async () => {
    prismaMock.collectionPhoto.delete.mockResolvedValue({});

    await removePhotoFromCollection('col1', 'p1');

    expect(mockRevalidatePath).toHaveBeenCalledWith('/photos');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/photos');
  });

  it('requires role', async () => {
    mockRequireRole.mockRejectedValue(new Error('Forbidden'));

    await expect(removePhotoFromCollection('col1', 'p1')).rejects.toThrow('Forbidden');
    expect(prismaMock.collectionPhoto.delete).not.toHaveBeenCalled();
  });
});

describe('reorderCollectionPhoto', () => {
  // Members in present order (sortOrder asc, id asc): t is trashed and ties b at 1.
  const members = [
    { photoId: 'a', sortOrder: 0 },
    { photoId: 't', sortOrder: 1 },
    { photoId: 'b', sortOrder: 1 },
    { photoId: 'c', sortOrder: 2 },
  ];
  const MEMBER_QUERY = {
    where: { collectionId: 'col1' },
    select: { photoId: true, sortOrder: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
    passthroughTransaction();
    prismaMock.$queryRaw.mockResolvedValue([]);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
    // Only non-trashed members count; t is trashed.
    prismaMock.collectionPhoto.count.mockImplementation(
      async (args: { where: { photoId: { in: string[] }; photo?: { deletedAt: null } } }) =>
        args.where.photoId.in.filter((id) => id !== 't' || args.where.photo === undefined).length
    );
    prismaMock.collectionPhoto.findMany.mockResolvedValue(members);
    prismaMock.collectionPhoto.update.mockResolvedValue({});
  });

  it('keeps the trashed member in its slot and rewrites positions to 0..n-1, writing only changed rows', async () => {
    expect(await reorderCollectionPhoto('col1', ['c', 'b', 'a'])).toEqual({ ok: true });

    // Membership check: supplied ids, this collection, not trashed.
    expect(prismaMock.collectionPhoto.count).toHaveBeenCalledWith({
      where: { collectionId: 'col1', photoId: { in: ['c', 'b', 'a'] }, photo: { deletedAt: null } },
    });
    // Every member (trashed included) in deterministic order, before and under the lock.
    expect(prismaMock.collectionPhoto.findMany).toHaveBeenCalledTimes(2);
    expect(prismaMock.collectionPhoto.findMany).toHaveBeenNthCalledWith(1, MEMBER_QUERY);
    expect(prismaMock.collectionPhoto.findMany).toHaveBeenNthCalledWith(2, MEMBER_QUERY);

    // mergeOrder(['a','t','b','c'], ['c','b','a']) = ['c','t','b','a']:
    // c 2 -> 0, t stays 1 (not written), b 1 -> 2, a 0 -> 3.
    expect(prismaMock.collectionPhoto.update).toHaveBeenCalledTimes(3);
    expect(prismaMock.collectionPhoto.update).toHaveBeenNthCalledWith(1, {
      where: { collectionId_photoId: { collectionId: 'col1', photoId: 'c' } },
      data: { sortOrder: 0 },
    });
    expect(prismaMock.collectionPhoto.update).toHaveBeenNthCalledWith(2, {
      where: { collectionId_photoId: { collectionId: 'col1', photoId: 'b' } },
      data: { sortOrder: 2 },
    });
    expect(prismaMock.collectionPhoto.update).toHaveBeenNthCalledWith(3, {
      where: { collectionId_photoId: { collectionId: 'col1', photoId: 'a' } },
      data: { sortOrder: 3 },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith('/photos');
  });

  it('runs the writes in one interactive transaction that locks the Collection row first', async () => {
    await reorderCollectionPhoto('col1', ['c', 'b', 'a']);

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.$transaction.mock.calls[0][0]).toBeTypeOf('function');
    // The lock precedes the re-read of the members (the 2nd findMany).
    expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
    expect(rawSql()).toContain('FOR UPDATE');
    expect(rawSql()).toContain('"Collection"');
    expect(prismaMock.$queryRaw.mock.calls[0].slice(1)).toEqual(['col1']);
    const [, reRead] = prismaMock.collectionPhoto.findMany.mock.invocationCallOrder;
    expect(prismaMock.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(reRead);
    expect(reRead).toBeLessThan(prismaMock.collectionPhoto.update.mock.invocationCallOrder[0]);
  });

  it('recomputes from the members read under the lock', async () => {
    // A concurrent add landed d at 3 between the pre-check and the lock.
    prismaMock.collectionPhoto.findMany
      .mockResolvedValueOnce(members)
      .mockResolvedValueOnce([...members, { photoId: 'd', sortOrder: 3 }]);

    expect(await reorderCollectionPhoto('col1', ['b', 'a'])).toEqual({ ok: true });

    // ['a','t','b','c','d'] + ['b','a'] -> ['b','t','a','c','d']: b 0, a 2, c 3, d 4.
    type UpdateArgs = { where: { collectionId_photoId: { photoId: string } }; data: { sortOrder: number } };
    const writes = prismaMock.collectionPhoto.update.mock.calls.map((call) => {
      const arg = call[0] as UpdateArgs;
      return [arg.where.collectionId_photoId.photoId, arg.data.sortOrder];
    });
    expect(writes).toEqual([
      ['b', 0],
      ['a', 2],
      ['c', 3],
      ['d', 4],
    ]);
  });

  it('removes legacy ties even when the visible order is unchanged', async () => {
    expect(await reorderCollectionPhoto('col1', ['a', 'b', 'c'])).toEqual({ ok: true });

    // ['a','t','b','c'] stays; b 1 -> 2 and c 2 -> 3 clear the tie with t.
    expect(prismaMock.collectionPhoto.update).toHaveBeenCalledTimes(2);
    expect(prismaMock.collectionPhoto.update).toHaveBeenNthCalledWith(1, {
      where: { collectionId_photoId: { collectionId: 'col1', photoId: 'b' } },
      data: { sortOrder: 2 },
    });
    expect(prismaMock.collectionPhoto.update).toHaveBeenNthCalledWith(2, {
      where: { collectionId_photoId: { collectionId: 'col1', photoId: 'c' } },
      data: { sortOrder: 3 },
    });
  });

  it('rejects a trashed member id with INVALID_INPUT and no writes', async () => {
    expect(await reorderCollectionPhoto('col1', ['c', 't'])).toEqual(INVALID_INPUT);
    expectNoCollectionWrites();
  });

  it('rejects duplicate ids with INVALID_INPUT before any membership query', async () => {
    expect(await reorderCollectionPhoto('col1', ['a', 'a'])).toEqual(INVALID_INPUT);
    expect(prismaMock.collectionPhoto.count).not.toHaveBeenCalled();
    expectNoCollectionWrites();
  });

  it('returns NOT_FOUND when a supplied member disappears before the lock', async () => {
    prismaMock.collectionPhoto.findMany
      .mockResolvedValueOnce(members)
      .mockResolvedValueOnce(members.filter((m) => m.photoId !== 'b'));

    expect(await reorderCollectionPhoto('col1', ['c', 'b'])).toEqual(NOT_FOUND);
    expect(prismaMock.collectionPhoto.update).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('requires role', async () => {
    mockRequireRole.mockRejectedValue(new Error('Forbidden'));

    await expect(reorderCollectionPhoto('col1', ['a'])).rejects.toThrow('Forbidden');
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});

describe('setPhotoLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
  });

  it('updates layout for valid value', async () => {
    prismaMock.collectionPhoto.update.mockResolvedValue({});

    expect(await setPhotoLayout('col1', 'p1', 'feature')).toEqual({ ok: true });

    expect(prismaMock.collectionPhoto.update).toHaveBeenCalledWith({
      where: { collectionId_photoId: { collectionId: 'col1', photoId: 'p1' } },
      data: { layout: 'feature' },
    });
  });

  it('returns INVALID_INPUT for an invalid layout before loading the collection', async () => {
    expect(await setPhotoLayout('col1', 'p1', 'bogus')).toEqual(INVALID_INPUT);
    expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.collectionPhoto.update).not.toHaveBeenCalled();
  });

  it('accepts all valid layout values', async () => {
    prismaMock.collectionPhoto.update.mockResolvedValue({});

    for (const layout of ['auto', 'wide', 'tall', 'feature']) {
      vi.clearAllMocks();
      mockRequireRole.mockResolvedValue(fakeSession);
      prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
      prismaMock.collectionPhoto.update.mockResolvedValue({});
      await expect(setPhotoLayout('col1', 'p1', layout)).resolves.toEqual({ ok: true });
    }
  });

  it('requires role', async () => {
    mockRequireRole.mockRejectedValue(new Error('Forbidden'));

    await expect(setPhotoLayout('col1', 'p1', 'auto')).rejects.toThrow('Forbidden');
  });
});

describe('createCollection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findMany.mockResolvedValue([]);
  });

  it('creates with slugified title and kind album', async () => {
    prismaMock.collection.create.mockResolvedValue({});

    expect(await createCollection({ title: 'Lake Trip 2024' })).toEqual({ ok: true });

    expect(prismaMock.collection.create).toHaveBeenCalledWith({
      data: {
        title: 'Lake Trip 2024',
        slug: 'lake-trip-2024',
        description: null,
        kind: 'album',
        createdById: 'user-1',
      },
    });
  });

  it('always creates album-kind collections (surfaces are backfill-only)', async () => {
    prismaMock.collection.create.mockResolvedValue({});

    await createCollection({ title: 'My Collection' });

    expect(prismaMock.collection.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ kind: 'album' }),
    });
  });

  it('returns TITLE_REQUIRED for a blank title', async () => {
    expect(await createCollection({ title: '  ' })).toEqual({
      ok: false,
      error: 'TITLE_REQUIRED',
    });
    expect(prismaMock.collection.create).not.toHaveBeenCalled();
  });

  it('stores description when provided', async () => {
    prismaMock.collection.create.mockResolvedValue({});

    await createCollection({ title: 'Summer', description: 'Family fun' });

    expect(prismaMock.collection.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ description: 'Family fun' }),
    });
  });

  it('revalidates /photos and /dashboard/photos', async () => {
    prismaMock.collection.create.mockResolvedValue({});

    await createCollection({ title: 'Test' });

    expect(mockRevalidatePath).toHaveBeenCalledWith('/photos');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/photos');
  });

  it('requires role', async () => {
    mockRequireRole.mockRejectedValue(new Error('Forbidden'));

    await expect(createCollection({ title: 'Test' })).rejects.toThrow('Forbidden');
    expect(prismaMock.collection.create).not.toHaveBeenCalled();
  });
});

describe('updateCollection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
    prismaMock.collectionPhoto.findUnique.mockResolvedValue({
      collectionId: 'col1',
      photoId: 'photo-99',
    });
  });

  it('updates title when provided', async () => {
    prismaMock.collection.update.mockResolvedValue({});

    expect(await updateCollection('col1', { title: 'New Title' })).toEqual({ ok: true });

    expect(prismaMock.collection.update).toHaveBeenCalledWith({
      where: { id: 'col1' },
      data: { title: 'New Title' },
    });
  });

  it('updates coverPhotoId when provided', async () => {
    prismaMock.collection.update.mockResolvedValue({});

    expect(await updateCollection('col1', { coverPhotoId: 'photo-99' })).toEqual({ ok: true });

    expect(prismaMock.collectionPhoto.findUnique).toHaveBeenCalledWith({
      where: {
        collectionId_photoId: { collectionId: 'col1', photoId: 'photo-99' },
        photo: { deletedAt: null },
      },
    });

    expect(prismaMock.collection.update).toHaveBeenCalledWith({
      where: { id: 'col1' },
      data: { coverPhotoId: 'photo-99' },
    });
  });

  it('clears coverPhotoId when null passed', async () => {
    prismaMock.collection.update.mockResolvedValue({});

    expect(await updateCollection('col1', { coverPhotoId: null })).toEqual({ ok: true });
    expect(prismaMock.collectionPhoto.findUnique).not.toHaveBeenCalled();

    expect(prismaMock.collection.update).toHaveBeenCalledWith({
      where: { id: 'col1' },
      data: { coverPhotoId: null },
    });
  });

  it('requires role', async () => {
    mockRequireRole.mockRejectedValue(new Error('Forbidden'));

    await expect(updateCollection('col1', { title: 'X' })).rejects.toThrow('Forbidden');
    expect(prismaMock.collection.update).not.toHaveBeenCalled();
  });
});

describe('deleteCollection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
  });

  it('returns INVALID_INPUT for a reserved surface collection', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({ id: 'col1', kind: 'surface' });

    expect(await deleteCollection('col1')).toEqual(INVALID_INPUT);
    expect(prismaMock.collection.delete).not.toHaveBeenCalled();
  });

  it('returns NOT_FOUND when collection not found', async () => {
    prismaMock.collection.findUnique.mockResolvedValue(null);

    expect(await deleteCollection('missing')).toEqual(NOT_FOUND);
    expect(prismaMock.collection.delete).not.toHaveBeenCalled();
  });

  it('deletes album collection', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({ id: 'col1', kind: 'album' });
    prismaMock.collection.delete.mockResolvedValue({});

    expect(await deleteCollection('col1')).toEqual({ ok: true });

    expect(prismaMock.collection.delete).toHaveBeenCalledWith({ where: { id: 'col1' } });
  });

  it('requires owner role', async () => {
    mockRequireRole.mockRejectedValue(new Error('Forbidden'));

    await expect(deleteCollection('col1')).rejects.toThrow('Forbidden');
    expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
  });

  it('calls requireRole with ["owner"]', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({ id: 'col1', kind: 'album' });
    prismaMock.collection.delete.mockResolvedValue({});

    await deleteCollection('col1');

    expect(mockRequireRole).toHaveBeenCalledWith(['owner']);
  });

  it('revalidates /photos and /dashboard/photos', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({ id: 'col1', kind: 'album' });
    prismaMock.collection.delete.mockResolvedValue({});

    await deleteCollection('col1');

    expect(mockRevalidatePath).toHaveBeenCalledWith('/photos');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/photos');
  });
});

// ============================================================
// Phase 41 (D-06..D-09, D-19): role / ownership enforcement
// ============================================================

describe('addPhotoToCollection — surface and ownership rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useTransactionPassthrough();
    prismaMock.$queryRaw.mockResolvedValue([]);
    prismaMock.photo.findUnique.mockResolvedValue(livePhoto('member-1'));
    prismaMock.collectionPhoto.count.mockResolvedValue(0);
    prismaMock.collectionPhoto.aggregate.mockResolvedValue(maxSortOrder(null));
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});
  });

  it.each([
    ['member', memberSession],
    ['admin', adminSession],
  ])('%s on the memorial surface gets PERMISSION_DENIED', async (_label, session) => {
    mockRequireRole.mockResolvedValue(session);
    prismaMock.collection.findUnique.mockResolvedValue(memorialSurface);

    expect(await addPhotoToCollection('mem1', 'p1')).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectNoCollectionWrites();
  });

  it.each([
    ['member', memberSession],
    ['admin', adminSession],
  ])('%s on the featured surface gets PERMISSION_DENIED', async (_label, session) => {
    mockRequireRole.mockResolvedValue(session);
    prismaMock.collection.findUnique.mockResolvedValue(featuredSurface);

    expect(await addPhotoToCollection('feat1', 'p1')).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectNoCollectionWrites();
  });

  it('owner on a surface succeeds', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(memorialSurface);

    expect(await addPhotoToCollection('mem1', 'p1')).toEqual({ ok: true });
    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledTimes(1);
  });

  it('member + own album + own photo succeeds', async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(memberAlbum);
    prismaMock.photo.findUnique.mockResolvedValue(livePhoto('member-1'));

    expect(await addPhotoToCollection('mine', 'p1')).toEqual({ ok: true });
    expectCollectionLookup('mine');
    expect(prismaMock.photo.findUnique).toHaveBeenCalledWith({
      where: { id: 'p1' },
      select: { uploadedById: true, deletedAt: true },
    });
    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledTimes(1);
  });

  it("member + other's album gets PERMISSION_DENIED", async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(otherAlbum);
    prismaMock.photo.findUnique.mockResolvedValue(livePhoto('member-1'));

    expect(await addPhotoToCollection('theirs', 'p1')).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectCollectionLookup('theirs');
    expectNoCollectionWrites();
  });

  it("member + own album + other's photo gets PERMISSION_DENIED", async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(memberAlbum);
    prismaMock.photo.findUnique.mockResolvedValue(livePhoto('someone-else'));

    expect(await addPhotoToCollection('mine', 'p1')).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectNoCollectionWrites();
  });

  it('member + album with null createdById gets PERMISSION_DENIED', async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(legacyAlbum);
    prismaMock.photo.findUnique.mockResolvedValue(livePhoto('member-1'));

    expect(await addPhotoToCollection('legacy', 'p1')).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectNoCollectionWrites();
  });

  it("admin on any album files another user's photo (existence check only, no ownership rule)", async () => {
    mockRequireRole.mockResolvedValue(adminSession);
    prismaMock.collection.findUnique.mockResolvedValue(otherAlbum);
    prismaMock.photo.findUnique.mockResolvedValue(livePhoto('someone-else'));

    expect(await addPhotoToCollection('theirs', 'p1')).toEqual({ ok: true });
    expect(prismaMock.photo.findUnique).toHaveBeenCalledTimes(1);
    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledTimes(1);
  });

  it('missing collection returns NOT_FOUND', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(null);

    expect(await addPhotoToCollection('missing', 'p1')).toEqual(NOT_FOUND);
    expectNoCollectionWrites();
  });

  it('missing photo for a member returns NOT_FOUND', async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(memberAlbum);
    prismaMock.photo.findUnique.mockResolvedValue(null);

    expect(await addPhotoToCollection('mine', 'missing')).toEqual(NOT_FOUND);
    expectNoCollectionWrites();
  });

  it.each([
    ['owner', fakeSession, featuredSurface, 'feat1'],
    ['owner', fakeSession, ownerAlbum, 'col1'],
    ['admin', adminSession, otherAlbum, 'theirs'],
  ])('missing photo for %s returns NOT_FOUND before any write', async (_label, session, target, id) => {
    mockRequireRole.mockResolvedValue(session);
    prismaMock.collection.findUnique.mockResolvedValue(target);
    prismaMock.photo.findUnique.mockResolvedValue(null);

    expect(await addPhotoToCollection(id, 'missing')).toEqual(NOT_FOUND);
    expect(prismaMock.collectionPhoto.count).not.toHaveBeenCalled();
    expectNoCollectionWrites();
  });

  it.each([
    ['owner', fakeSession, featuredSurface, 'feat1', 'user-1'],
    ['owner', fakeSession, ownerAlbum, 'col1', 'user-1'],
    ['admin', adminSession, otherAlbum, 'theirs', 'someone-else'],
    ['member', memberSession, memberAlbum, 'mine', 'member-1'],
  ])('D-06: a trashed photo for %s returns NOT_FOUND before any write', async (_label, session, target, id, uploader) => {
    mockRequireRole.mockResolvedValue(session);
    prismaMock.collection.findUnique.mockResolvedValue(target);
    prismaMock.photo.findUnique.mockResolvedValue(trashedPhoto(uploader));

    expect(await addPhotoToCollection(id, 'p1')).toEqual(NOT_FOUND);
    expect(prismaMock.collectionPhoto.count).not.toHaveBeenCalled();
    expectNoCollectionWrites();
  });
});

describe('removePhotoFromCollection — surface and ownership rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.collectionPhoto.delete.mockResolvedValue({});
  });

  it.each([
    ['member', memberSession],
    ['admin', adminSession],
  ])('%s on a surface gets PERMISSION_DENIED', async (_label, session) => {
    mockRequireRole.mockResolvedValue(session);
    prismaMock.collection.findUnique.mockResolvedValue(memorialSurface);

    expect(await removePhotoFromCollection('mem1', 'p1')).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectNoCollectionWrites();
  });

  it("member on other's album gets PERMISSION_DENIED", async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(otherAlbum);

    expect(await removePhotoFromCollection('theirs', 'p1')).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectCollectionLookup('theirs');
    expectNoCollectionWrites();
  });

  it('member on own album succeeds', async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(memberAlbum);

    expect(await removePhotoFromCollection('mine', 'p1')).toEqual({ ok: true });
    expectCollectionLookup('mine');
    expect(prismaMock.collectionPhoto.delete).toHaveBeenCalledTimes(1);
  });

  it('owner on a surface succeeds', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(memorialSurface);

    expect(await removePhotoFromCollection('mem1', 'p1')).toEqual({ ok: true });
  });

  it('missing collection returns NOT_FOUND', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(null);

    expect(await removePhotoFromCollection('missing', 'p1')).toEqual(NOT_FOUND);
    expectNoCollectionWrites();
  });
});

describe('setPhotoLayout — surface and ownership rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.collectionPhoto.update.mockResolvedValue({});
  });

  it.each([
    ['member', memberSession],
    ['admin', adminSession],
  ])('%s on a surface gets PERMISSION_DENIED', async (_label, session) => {
    mockRequireRole.mockResolvedValue(session);
    prismaMock.collection.findUnique.mockResolvedValue(featuredSurface);

    expect(await setPhotoLayout('feat1', 'p1', 'wide')).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectNoCollectionWrites();
  });

  it("member on other's album gets PERMISSION_DENIED", async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(otherAlbum);

    expect(await setPhotoLayout('theirs', 'p1', 'wide')).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectCollectionLookup('theirs');
    expectNoCollectionWrites();
  });

  it('member on own album succeeds', async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(memberAlbum);

    expect(await setPhotoLayout('mine', 'p1', 'wide')).toEqual({ ok: true });
    expectCollectionLookup('mine');
  });

  it('missing collection returns NOT_FOUND', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(null);

    expect(await setPhotoLayout('missing', 'p1', 'wide')).toEqual(NOT_FOUND);
    expectNoCollectionWrites();
  });
});

describe('reorderCollectionPhoto — surface, ownership, and membership rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useTransactionPassthrough();
    prismaMock.$queryRaw.mockResolvedValue([]);
    prismaMock.collectionPhoto.findMany.mockResolvedValue([
      { photoId: 'pA', sortOrder: 0 },
      { photoId: 'pB', sortOrder: 1 },
    ]);
    prismaMock.collectionPhoto.update.mockResolvedValue({});
    prismaMock.collectionPhoto.count.mockImplementation(
      async (args: { where: { photoId: { in: string[] } } }) =>
        new Set(args.where.photoId.in).size
    );
  });

  it.each([
    ['member', memberSession],
    ['admin', adminSession],
  ])('%s on a surface gets PERMISSION_DENIED', async (_label, session) => {
    mockRequireRole.mockResolvedValue(session);
    prismaMock.collection.findUnique.mockResolvedValue(memorialSurface);

    expect(await reorderCollectionPhoto('mem1', ['pA', 'pB'])).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectNoCollectionWrites();
  });

  it("member on other's album gets PERMISSION_DENIED", async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(otherAlbum);

    expect(await reorderCollectionPhoto('theirs', ['pA'])).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectCollectionLookup('theirs');
    expectNoCollectionWrites();
  });

  it('member on own album succeeds', async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(memberAlbum);

    expect(await reorderCollectionPhoto('mine', ['pA', 'pB'])).toEqual({ ok: true });
    expectCollectionLookup('mine');
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
  });

  it('owner on a surface succeeds', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(memorialSurface);

    expect(await reorderCollectionPhoto('mem1', ['pA', 'pB'])).toEqual({ ok: true });
  });

  it('photo ids outside the collection return INVALID_INPUT with no $transaction', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
    prismaMock.collectionPhoto.count.mockResolvedValue(1);

    expect(await reorderCollectionPhoto('col1', ['pA', 'foreign'])).toEqual(INVALID_INPUT);
    expectNoCollectionWrites();
  });

  it('missing collection returns NOT_FOUND', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(null);

    expect(await reorderCollectionPhoto('missing', ['pA'])).toEqual(NOT_FOUND);
    expectNoCollectionWrites();
  });
});

describe('createCollection — records the creator (D-08)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.collection.findMany.mockResolvedValue([]);
    prismaMock.collection.create.mockResolvedValue({});
  });

  it.each([
    ['member', memberSession, 'member-1'],
    ['admin', adminSession, 'admin-1'],
    ['owner', fakeSession, 'user-1'],
  ])('%s-created album records createdById and kind album', async (_label, session, id) => {
    mockRequireRole.mockResolvedValue(session);

    expect(await createCollection({ title: 'Trip' })).toEqual({ ok: true });
    expect(prismaMock.collection.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ createdById: id, kind: 'album' }),
    });
  });
});

describe('updateCollection — surface, ownership, and cover rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.collection.update.mockResolvedValue({});
  });

  it("member on other's album gets PERMISSION_DENIED", async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(otherAlbum);

    expect(await updateCollection('theirs', { title: 'Mine now' })).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectCollectionLookup('theirs');
    expectNoCollectionWrites();
  });

  it('member on legacy (null createdById) album gets PERMISSION_DENIED', async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(legacyAlbum);

    expect(await updateCollection('legacy', { title: 'X' })).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectNoCollectionWrites();
  });

  it('member on own album succeeds', async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(memberAlbum);

    expect(await updateCollection('mine', { title: 'Renamed' })).toEqual({ ok: true });
    expectCollectionLookup('mine');
    expect(prismaMock.collection.update).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['member', memberSession],
    ['admin', adminSession],
  ])('%s on a surface gets PERMISSION_DENIED', async (_label, session) => {
    mockRequireRole.mockResolvedValue(session);
    prismaMock.collection.findUnique.mockResolvedValue(memorialSurface);

    expect(await updateCollection('mem1', { title: 'X' })).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectNoCollectionWrites();
  });

  it('owner on a surface succeeds', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(memorialSurface);

    expect(await updateCollection('mem1', { description: 'In loving memory' })).toEqual({
      ok: true,
    });
  });

  it('admin on any album succeeds', async () => {
    mockRequireRole.mockResolvedValue(adminSession);
    prismaMock.collection.findUnique.mockResolvedValue(otherAlbum);

    expect(await updateCollection('theirs', { title: 'Fixed typo' })).toEqual({ ok: true });
  });

  it('maps a P2003 foreign key error on the cover write to COVER_NOT_IN_COLLECTION', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
    prismaMock.collectionPhoto.findUnique.mockResolvedValue({ collectionId: 'col1', photoId: 'p1' });
    prismaMock.collection.update.mockRejectedValue(Object.assign(new Error('fk'), { code: 'P2003' }));

    expect(await updateCollection('col1', { coverPhotoId: 'p1' })).toEqual({
      ok: false,
      error: 'COVER_NOT_IN_COLLECTION',
    });
  });

  it('rethrows non-FK errors from the collection update', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
    prismaMock.collectionPhoto.findUnique.mockResolvedValue({ collectionId: 'col1', photoId: 'p1' });
    prismaMock.collection.update.mockRejectedValue(Object.assign(new Error('other'), { code: 'P1001' }));

    await expect(updateCollection('col1', { coverPhotoId: 'p1' })).rejects.toThrow('other');
  });

  it('D-06: a trashed member is rejected as a cover with COVER_NOT_IN_COLLECTION and no update', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
    // The membership exists but its photo is trashed, so the filtered lookup finds nothing.
    prismaMock.collectionPhoto.findUnique.mockImplementation(
      async (args: { where: { photo?: { deletedAt: null } } }) =>
        args.where.photo?.deletedAt === null ? null : { collectionId: 'col1', photoId: 'trashed' }
    );

    expect(await updateCollection('col1', { coverPhotoId: 'trashed' })).toEqual({
      ok: false,
      error: 'COVER_NOT_IN_COLLECTION',
    });
    expect(prismaMock.collectionPhoto.findUnique).toHaveBeenCalledWith({
      where: {
        collectionId_photoId: { collectionId: 'col1', photoId: 'trashed' },
        photo: { deletedAt: null },
      },
    });
    expect(prismaMock.collection.update).not.toHaveBeenCalled();
  });

  it('coverPhotoId not in the collection returns COVER_NOT_IN_COLLECTION with no update', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
    prismaMock.collectionPhoto.findUnique.mockResolvedValue(null);

    expect(await updateCollection('col1', { coverPhotoId: 'foreign' })).toEqual({
      ok: false,
      error: 'COVER_NOT_IN_COLLECTION',
    });
    expect(prismaMock.collection.update).not.toHaveBeenCalled();
  });

  it('missing collection returns NOT_FOUND', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(null);

    expect(await updateCollection('missing', { title: 'X' })).toEqual(NOT_FOUND);
    expectNoCollectionWrites();
  });

  it.each([['  '], ['']])(
    'blank title %j returns TITLE_REQUIRED with no update',
    async (title) => {
      mockRequireRole.mockResolvedValue(fakeSession);
      prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);

      expect(await updateCollection('col1', { title })).toEqual({
        ok: false,
        error: 'TITLE_REQUIRED',
      });
      expectNoCollectionWrites();
    }
  );

  it('trims a padded title before saving', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);

    expect(await updateCollection('col1', { title: '  Lake Trip  ' })).toEqual({ ok: true });
    expect(prismaMock.collection.update).toHaveBeenCalledWith({
      where: { id: 'col1' },
      data: { title: 'Lake Trip' },
    });
  });

  it('leaves the title untouched when omitted', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);

    expect(await updateCollection('col1', { description: 'New' })).toEqual({ ok: true });
    expect(prismaMock.collection.update).toHaveBeenCalledWith({
      where: { id: 'col1' },
      data: { description: 'New' },
    });
  });

  it('an empty description clears it (stored as null)', async () => {
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);

    expect(await updateCollection('col1', { description: '' })).toEqual({ ok: true });
    expect(prismaMock.collection.update).toHaveBeenCalledWith({
      where: { id: 'col1' },
      data: { description: null },
    });
  });
});

// ============================================================
// Phase 44 (AUTHZ-07): zod validation and typed Prisma errors
// ============================================================

const prismaErr = (code: string) => Object.assign(new Error(code), { code });
const FIELD_TOO_LONG = { ok: false, error: 'FIELD_TOO_LONG' };
const DESCRIPTION_TOO_LONG = { ok: false, error: 'DESCRIPTION_TOO_LONG' };

describe('AUTHZ-07 input validation (requireRole first, no prisma on bad shape)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
  });

  const badIds: unknown[] = [123, '', 'x'.repeat(65), {}, null, undefined];

  it.each(badIds)('addPhotoToCollection rejects id %j', async (bad) => {
    expect(await addPhotoToCollection(bad as string, 'p1')).toEqual(INVALID_INPUT);
    expect(await addPhotoToCollection('c1', bad as string)).toEqual(INVALID_INPUT);
    expect(mockRequireRole).toHaveBeenCalled();
    expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
  });

  it.each(badIds)('removePhotoFromCollection rejects id %j', async (bad) => {
    expect(await removePhotoFromCollection(bad as string, 'p1')).toEqual(INVALID_INPUT);
    expect(await removePhotoFromCollection('c1', bad as string)).toEqual(INVALID_INPUT);
    expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
  });

  it('reorderCollectionPhoto rejects bad ids, non-arrays, empty and oversized lists', async () => {
    expect(await reorderCollectionPhoto(1 as unknown as string, ['a'])).toEqual(INVALID_INPUT);
    expect(await reorderCollectionPhoto('c1', 'a' as unknown as string[])).toEqual(INVALID_INPUT);
    expect(await reorderCollectionPhoto('c1', [])).toEqual(INVALID_INPUT);
    expect(await reorderCollectionPhoto('c1', [1 as unknown as string])).toEqual(INVALID_INPUT);
    expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
  });

  it('reorderCollectionPhoto returns TOO_MANY_TO_REORDER past the bound, after requireRole, before any read', async () => {
    const ids = Array.from({ length: PHOTO_ID_LIST_MAX + 1 }, (_, i) => `p${i}`);
    expect(await reorderCollectionPhoto('c1', ids)).toEqual({ ok: false, error: 'TOO_MANY_TO_REORDER' });
    expect(mockRequireRole).toHaveBeenCalled();
    expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
  });

  it('reorderCollectionPhoto checks requireRole before the too-many check', async () => {
    mockRequireRole.mockRejectedValue(new Error('Forbidden'));
    const ids = Array.from({ length: PHOTO_ID_LIST_MAX + 1 }, (_, i) => `p${i}`);
    await expect(reorderCollectionPhoto('c1', ids)).rejects.toThrow('Forbidden');
  });

  it('reorderCollectionPhoto accepts exactly the bound and proceeds to the lookup', async () => {
    prismaMock.collection.findUnique.mockResolvedValue(null);
    const ids = Array.from({ length: PHOTO_ID_LIST_MAX }, (_, i) => `p${i}`);
    expect(await reorderCollectionPhoto('c1', ids)).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(prismaMock.collection.findUnique).toHaveBeenCalled();
  });

  it('setPhotoLayout rejects non-string ids', async () => {
    expect(await setPhotoLayout(1 as unknown as string, 'p', 'wide')).toEqual(INVALID_INPUT);
    expect(await setPhotoLayout('c', {} as unknown as string, 'wide')).toEqual(INVALID_INPUT);
    expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
  });

  it('createCollection rejects ill-typed input', async () => {
    expect(await createCollection({ title: 5 } as unknown as { title: string })).toEqual(INVALID_INPUT);
    expect(await createCollection(null as unknown as { title: string })).toEqual(INVALID_INPUT);
    expect(prismaMock.collection.create).not.toHaveBeenCalled();
  });

  it('updateCollection rejects bad id and ill-typed input', async () => {
    expect(await updateCollection(1 as unknown as string, { title: 'x' })).toEqual(INVALID_INPUT);
    expect(
      await updateCollection('c1', { coverPhotoId: 7 } as unknown as { coverPhotoId: string })
    ).toEqual(INVALID_INPUT);
    expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
  });

  it('deleteCollection rejects a bad id', async () => {
    expect(await deleteCollection(1 as unknown as string)).toEqual(INVALID_INPUT);
    expect(mockRequireRole).toHaveBeenCalledWith(['owner']);
    expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
  });
});

describe('AUTHZ-07 typed Prisma errors', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
    useTransactionPassthrough();
    prismaMock.$queryRaw.mockResolvedValue([]);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
    prismaMock.photo.findUnique.mockResolvedValue(livePhoto('user-1'));
    prismaMock.collectionPhoto.count.mockResolvedValue(0);
    prismaMock.collectionPhoto.aggregate.mockResolvedValue(maxSortOrder(null));
    prismaMock.collectionPhoto.findMany.mockResolvedValue([{ photoId: 'p1', sortOrder: 0 }]);
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 0 });
  });

  it('addPhotoToCollection: P2002 -> INVALID_INPUT', async () => {
    prismaMock.collectionPhoto.create.mockRejectedValue(prismaErr('P2002'));
    expect(await addPhotoToCollection('c1', 'p1')).toEqual(INVALID_INPUT);
  });

  it.each(['P2003', 'P2025'])('addPhotoToCollection: %s -> NOT_FOUND', async (code) => {
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.updateMany.mockRejectedValue(prismaErr(code));
    expect(await addPhotoToCollection('c1', 'p1')).toEqual(NOT_FOUND);
  });

  it('addPhotoToCollection rethrows unmapped errors', async () => {
    prismaMock.collectionPhoto.create.mockRejectedValue(prismaErr('P1001'));
    await expect(addPhotoToCollection('c1', 'p1')).rejects.toThrow('P1001');
  });

  it('removePhotoFromCollection: P2025 -> NOT_FOUND', async () => {
    prismaMock.collectionPhoto.delete.mockRejectedValue(prismaErr('P2025'));
    expect(await removePhotoFromCollection('c1', 'p1')).toEqual(NOT_FOUND);
  });

  it('reorderCollectionPhoto: P2025 -> NOT_FOUND', async () => {
    prismaMock.collectionPhoto.count.mockResolvedValue(1);
    prismaMock.$transaction.mockRejectedValue(prismaErr('P2025'));
    expect(await reorderCollectionPhoto('c1', ['p1'])).toEqual(NOT_FOUND);
  });

  // 50 WR-01: Postgres broke a deadlock or write conflict; the transaction rolled back.
  const deadlockFromRaw = () =>
    Object.assign(new Error('Raw query failed'), {
      code: 'P2010',
      meta: { driverAdapterError: { cause: { kind: 'TransactionWriteConflict', originalCode: '40P01' } } },
    });
  const CONCURRENT_CHANGE = { ok: false, error: 'CONCURRENT_CHANGE' };

  it('addPhotoToCollection: P2034 -> CONCURRENT_CHANGE', async () => {
    prismaMock.collectionPhoto.deleteMany.mockRejectedValue(prismaErr('P2034'));
    expect(await addPhotoToCollection('c1', 'p1')).toEqual(CONCURRENT_CHANGE);
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('addPhotoToCollection: a deadlock on the lock statement (P2010 / 40P01) -> CONCURRENT_CHANGE', async () => {
    prismaMock.$queryRaw.mockRejectedValue(deadlockFromRaw());
    expect(await addPhotoToCollection('c1', 'p1')).toEqual(CONCURRENT_CHANGE);
    expect(prismaMock.collectionPhoto.create).not.toHaveBeenCalled();
  });

  it('removePhotoFromCollection: P2034 -> CONCURRENT_CHANGE', async () => {
    prismaMock.collectionPhoto.delete.mockRejectedValue(prismaErr('P2034'));
    expect(await removePhotoFromCollection('c1', 'p1')).toEqual(CONCURRENT_CHANGE);
  });

  it('removePhotoFromCollection: a deadlock on the lock statement -> CONCURRENT_CHANGE', async () => {
    prismaMock.$queryRaw.mockRejectedValue(deadlockFromRaw());
    expect(await removePhotoFromCollection('c1', 'p1')).toEqual(CONCURRENT_CHANGE);
    expect(prismaMock.collectionPhoto.delete).not.toHaveBeenCalled();
  });

  it('reorderCollectionPhoto: P2034 -> CONCURRENT_CHANGE', async () => {
    prismaMock.collectionPhoto.count.mockResolvedValue(1);
    prismaMock.$transaction.mockRejectedValue(prismaErr('P2034'));
    expect(await reorderCollectionPhoto('c1', ['p1'])).toEqual(CONCURRENT_CHANGE);
  });

  it('setPhotoLayout: P2025 -> NOT_FOUND', async () => {
    prismaMock.collectionPhoto.update.mockRejectedValue(prismaErr('P2025'));
    expect(await setPhotoLayout('c1', 'p1', 'wide')).toEqual(NOT_FOUND);
  });

  it('deleteCollection: P2025 -> NOT_FOUND', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({ id: 'c1', kind: 'album' });
    prismaMock.collection.delete.mockRejectedValue(prismaErr('P2025'));
    expect(await deleteCollection('c1')).toEqual(NOT_FOUND);
  });

  it('updateCollection: P2025 -> NOT_FOUND, P2002 -> SLUG_TAKEN', async () => {
    prismaMock.collection.update.mockRejectedValueOnce(prismaErr('P2025'));
    expect(await updateCollection('c1', { title: 'X' })).toEqual(NOT_FOUND);
    prismaMock.collection.update.mockRejectedValueOnce(prismaErr('P2002'));
    expect(await updateCollection('c1', { title: 'X' })).toEqual({ ok: false, error: 'SLUG_TAKEN' });
  });
});

describe('AUTHZ-07 createCollection / updateCollection text rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
    prismaMock.collection.findMany.mockResolvedValue([]);
  });

  it('title that slugifies to empty is created as "album" (DATA-03)', async () => {
    prismaMock.collection.create.mockResolvedValue({});
    expect(await createCollection({ title: '日本' })).toEqual({ ok: true });
    expect(prismaMock.collection.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ title: '日本', slug: 'album' }),
    });
  });

  it('256-char title returns FIELD_TOO_LONG; 2001-char description returns DESCRIPTION_TOO_LONG', async () => {
    expect(await createCollection({ title: 'a'.repeat(256) })).toEqual(FIELD_TOO_LONG);
    expect(await createCollection({ title: 'a', description: 'd'.repeat(2001) })).toEqual(DESCRIPTION_TOO_LONG);
    expect(prismaMock.collection.create).not.toHaveBeenCalled();
  });

  it('255-char title is accepted', async () => {
    prismaMock.collection.create.mockResolvedValue({});
    expect(await createCollection({ title: 'a'.repeat(255) })).toEqual({ ok: true });
  });

  it('create P2002 on every attempt -> SLUG_TAKEN after the retry budget', async () => {
    prismaMock.collection.create.mockRejectedValue(prismaErr('P2002'));
    expect(await createCollection({ title: 'Trip' })).toEqual({ ok: false, error: 'SLUG_TAKEN' });
    expect(prismaMock.collection.create).toHaveBeenCalledTimes(10);
  });

  it('create rethrows unmapped errors', async () => {
    prismaMock.collection.create.mockRejectedValue(prismaErr('P1001'));
    await expect(createCollection({ title: 'Trip' })).rejects.toThrow('P1001');
  });

  it('updateCollection: long title -> FIELD_TOO_LONG, long description -> DESCRIPTION_TOO_LONG, no update', async () => {
    expect(await updateCollection('c1', { title: 'a'.repeat(256) })).toEqual(FIELD_TOO_LONG);
    expect(await updateCollection('c1', { description: 'd'.repeat(2001) })).toEqual(DESCRIPTION_TOO_LONG);
    expect(prismaMock.collection.update).not.toHaveBeenCalled();
  });
});

describe('createCollection — slug rules (DATA-03)', () => {
  const SLUG_RESERVED = { ok: false, error: 'SLUG_RESERVED' };
  const createdSlugs = () =>
    prismaMock.collection.create.mock.calls.map(
      (call) => (call[0] as { data: { slug: string } }).data.slug,
    );

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findMany.mockResolvedValue([]);
    prismaMock.collection.create.mockResolvedValue({});
  });

  it.each(['Featured', 'Mémorial', '  FEATURED! ', 'memorial'])(
    'reserved title %j -> SLUG_RESERVED with no create',
    async (title) => {
      expect(await createCollection({ title })).toEqual(SLUG_RESERVED);
      expect(prismaMock.collection.create).not.toHaveBeenCalled();
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    },
  );

  it('a title that only starts with a reserved word is allowed', async () => {
    expect(await createCollection({ title: 'Featured 2' })).toEqual({ ok: true });
    expect(createdSlugs()).toEqual(['featured-2']);
  });

  it('reads existing slugs by prefix', async () => {
    await createCollection({ title: 'Trip' });
    expect(prismaMock.collection.findMany).toHaveBeenCalledWith({
      where: { slug: { startsWith: 'trip' } },
      select: { slug: true },
    });
  });

  it('suffixes -2 when the slug already exists', async () => {
    prismaMock.collection.findMany.mockResolvedValue([{ slug: 'trip' }]);
    expect(await createCollection({ title: 'Trip' })).toEqual({ ok: true });
    expect(createdSlugs()).toEqual(['trip-2']);
  });

  it('takes the lowest free suffix', async () => {
    prismaMock.collection.findMany.mockResolvedValue([
      { slug: 'trip' },
      { slug: 'trip-2' },
      { slug: 'trip-4' },
      { slug: 'tripod' },
    ]);
    await createCollection({ title: 'Trip' });
    expect(createdSlugs()).toEqual(['trip-3']);
  });

  it('an emoji-only title is created as "album"', async () => {
    expect(await createCollection({ title: '🎉' })).toEqual({ ok: true });
    expect(createdSlugs()).toEqual(['album']);
  });

  it('an emoji-only title takes album-2 when "album" exists', async () => {
    prismaMock.collection.findMany.mockResolvedValue([{ slug: 'album' }]);
    await createCollection({ title: '🎉' });
    expect(createdSlugs()).toEqual(['album-2']);
  });

  it('retries a lost race with the next suffix (P2002 twice, then ok)', async () => {
    prismaMock.collection.create
      .mockRejectedValueOnce(prismaErr('P2002'))
      .mockRejectedValueOnce(prismaErr('P2002'))
      .mockResolvedValueOnce({});

    expect(await createCollection({ title: 'Trip' })).toEqual({ ok: true });
    expect(prismaMock.collection.create).toHaveBeenCalledTimes(3);
    const slugs = createdSlugs();
    expect(slugs).toEqual(['trip', 'trip-2', 'trip-3']);
    expect(new Set(slugs).size).toBe(3);
    expect(mockRevalidatePath).toHaveBeenCalledWith('/photos');
  });

  it('re-reads existing slugs on each retry', async () => {
    prismaMock.collection.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ slug: 'trip' }, { slug: 'trip-2' }]);
    prismaMock.collection.create
      .mockRejectedValueOnce(prismaErr('P2002'))
      .mockResolvedValueOnce({});

    expect(await createCollection({ title: 'Trip' })).toEqual({ ok: true });
    expect(createdSlugs()).toEqual(['trip', 'trip-3']);
  });

  it('gives up with SLUG_TAKEN after ten lost races, without revalidating', async () => {
    prismaMock.collection.create.mockRejectedValue(prismaErr('P2002'));

    expect(await createCollection({ title: 'Trip' })).toEqual({ ok: false, error: 'SLUG_TAKEN' });
    expect(prismaMock.collection.create).toHaveBeenCalledTimes(10);
    expect(new Set(createdSlugs()).size).toBe(10);
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('whitespace-only title is still TITLE_REQUIRED with no reads', async () => {
    expect(await createCollection({ title: '   ' })).toEqual({ ok: false, error: 'TITLE_REQUIRED' });
    expect(prismaMock.collection.findMany).not.toHaveBeenCalled();
    expect(prismaMock.collection.create).not.toHaveBeenCalled();
  });
});

// ============================================================
// DATA-08: every collection action expires the cached public photo readers
// (updateTag via revalidateSurfaces) on success, never on an early error return.
// ============================================================

describe('public photo cache invalidation (DATA-08)', () => {
  type Case = {
    name: string;
    arrange: () => void;
    succeed: () => Promise<unknown>;
    fail: () => Promise<unknown>;
    failure: unknown;
  };

  const cases: Case[] = [
    {
      name: 'addPhotoToCollection',
      arrange: () => {
        passthroughTransaction();
        prismaMock.$queryRaw.mockResolvedValue([]);
        prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
        prismaMock.photo.findUnique.mockResolvedValue(livePhoto('user-1'));
        prismaMock.collectionPhoto.aggregate.mockResolvedValue(maxSortOrder(null));
        prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 0 });
        prismaMock.collectionPhoto.create.mockResolvedValue({});
        prismaMock.photo.update.mockResolvedValue({});
      },
      succeed: () => addPhotoToCollection('col1', 'p1'),
      fail: () => {
        prismaMock.photo.findUnique.mockResolvedValue(trashedPhoto('user-1'));
        return addPhotoToCollection('col1', 'p1');
      },
      failure: NOT_FOUND,
    },
    {
      name: 'removePhotoFromCollection',
      arrange: () => {
        prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
        prismaMock.collectionPhoto.delete.mockResolvedValue({});
      },
      succeed: () => removePhotoFromCollection('col1', 'p1'),
      fail: () => {
        prismaMock.collection.findUnique.mockResolvedValue(null);
        return removePhotoFromCollection('col1', 'p1');
      },
      failure: NOT_FOUND,
    },
    {
      name: 'reorderCollectionPhoto',
      arrange: () => {
        passthroughTransaction();
        prismaMock.$queryRaw.mockResolvedValue([]);
        prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
        prismaMock.collectionPhoto.count.mockResolvedValue(2);
        prismaMock.collectionPhoto.findMany.mockResolvedValue([
          { photoId: 'a', sortOrder: 0 },
          { photoId: 'b', sortOrder: 1 },
        ] as never);
        prismaMock.collectionPhoto.update.mockResolvedValue({});
      },
      succeed: () => reorderCollectionPhoto('col1', ['b', 'a']),
      fail: () => reorderCollectionPhoto('col1', ['a', 'a']),
      failure: INVALID_INPUT,
    },
    {
      name: 'setPhotoLayout',
      arrange: () => {
        prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
        prismaMock.collectionPhoto.update.mockResolvedValue({});
      },
      succeed: () => setPhotoLayout('col1', 'p1', 'feature'),
      fail: () => setPhotoLayout('col1', 'p1', 'bogus'),
      failure: INVALID_INPUT,
    },
    {
      name: 'createCollection',
      arrange: () => {
        prismaMock.collection.findMany.mockResolvedValue([]);
        prismaMock.collection.create.mockResolvedValue({});
      },
      succeed: () => createCollection({ title: 'Lake Trip' }),
      fail: () => createCollection({ title: '   ' }),
      failure: { ok: false, error: 'TITLE_REQUIRED' },
    },
    {
      name: 'updateCollection',
      arrange: () => {
        prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
        prismaMock.collection.update.mockResolvedValue({});
      },
      succeed: () => updateCollection('col1', { title: 'New Title' }),
      fail: () => {
        prismaMock.collection.findUnique.mockResolvedValue(null);
        return updateCollection('col1', { title: 'New Title' });
      },
      failure: NOT_FOUND,
    },
    {
      name: 'deleteCollection',
      arrange: () => {
        prismaMock.collection.findUnique.mockResolvedValue({ id: 'col1', kind: 'album' });
        prismaMock.collection.delete.mockResolvedValue({});
      },
      succeed: () => deleteCollection('col1'),
      fail: () => {
        prismaMock.collection.findUnique.mockResolvedValue({ id: 'col1', kind: 'surface' });
        return deleteCollection('col1');
      },
      failure: INVALID_INPUT,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
  });

  it.each(cases)('$name calls updateTag("public-photos") once on success', async (c) => {
    c.arrange();

    expect(await c.succeed()).toEqual({ ok: true });

    expect(mockUpdateTag).toHaveBeenCalledTimes(1);
    expect(mockUpdateTag).toHaveBeenCalledWith(PUBLIC_PHOTOS_TAG);
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it.each(cases)('$name does not call updateTag on an early error return', async (c) => {
    c.arrange();

    expect(await c.fail()).toEqual(c.failure);

    expect(mockUpdateTag).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });
});
