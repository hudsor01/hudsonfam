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
import { prismaMock } from '../mocks/prisma';

// ============================================================
// Imports of modules under test
// ============================================================

import {
  addPhotoToCollection,
  removePhotoFromCollection,
  reorderCollectionPhoto,
  setPhotoLayout,
  setPhotoPublished,
  createCollection,
  updateCollection,
  deleteCollection,
} from '@/lib/collection-actions';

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

function useTransactionPassthrough() {
  prismaMock.$transaction.mockImplementation((fn: unknown) =>
    typeof fn === 'function'
      ? (fn as (tx: typeof prismaMock) => unknown)(prismaMock)
      : Promise.all(fn as Promise<unknown>[])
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
  expect(prismaMock.photo.update).not.toHaveBeenCalled();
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
    // Default: $transaction runs its callback against the same prismaMock so that
    // assertions on prismaMock.collectionPhoto.* inside the transaction stay valid.
    prismaMock.$transaction.mockImplementation((fn: unknown) =>
      typeof fn === 'function'
        ? (fn as (tx: typeof prismaMock) => unknown)(prismaMock)
        : Promise.all(fn as Promise<unknown>[])
    );
    // Default target collection is an album (exclusivity path).
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'col1',
      kind: 'album',
      slug: 'lake-trip',
      createdById: 'user-1',
    });
  });

  it('counts existing photos and uses count as sortOrder', async () => {
    prismaMock.collectionPhoto.count.mockResolvedValue(2);
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    expect(await addPhotoToCollection('col1', 'p1')).toEqual({ ok: true });

    expect(prismaMock.collectionPhoto.count).toHaveBeenCalledWith({
      where: { collectionId: 'col1' },
    });
    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledWith({
      data: { collectionId: 'col1', photoId: 'p1', sortOrder: 2 },
    });
  });

  it('sets photo published: true', async () => {
    prismaMock.collectionPhoto.count.mockResolvedValue(0);
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    await addPhotoToCollection('col1', 'p1');

    expect(prismaMock.photo.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { published: true },
    });
  });

  it('revalidates surfaces', async () => {
    prismaMock.collectionPhoto.count.mockResolvedValue(0);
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
    prismaMock.collectionPhoto.count.mockResolvedValue(0);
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
    prismaMock.collectionPhoto.count.mockResolvedValue(0);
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

  it('does NOT remove anything when the target is a surface collection', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'mem1',
      kind: 'surface',
      slug: 'memorial',
      createdById: null,
    });
    prismaMock.collectionPhoto.count.mockResolvedValue(3);
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    expect(await addPhotoToCollection('mem1', 'p1')).toEqual({ ok: true });

    // Surface add: no exclusivity removal, no transaction needed.
    expect(prismaMock.collectionPhoto.deleteMany).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    // The membership is still created with sortOrder = current count.
    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledWith({
      data: { collectionId: 'mem1', photoId: 'p1', sortOrder: 3 },
    });
    // Surface add still publishes + revalidates.
    expect(prismaMock.photo.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { published: true },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith('/photos');
  });
});

describe('addPhotoToCollection — featured max-9 guard (FEAT-04)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.$transaction.mockImplementation((fn: unknown) =>
      typeof fn === 'function'
        ? (fn as (tx: typeof prismaMock) => unknown)(prismaMock)
        : Promise.all(fn as Promise<unknown>[])
    );
  });

  it('returns FEATURED_FULL for a 10th featured add and creates no row', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'feat1',
      kind: 'surface',
      slug: 'featured',
      createdById: null,
    });
    prismaMock.collectionPhoto.count.mockResolvedValue(9);

    expect(await addPhotoToCollection('feat1', 'p10')).toEqual({
      ok: false,
      error: 'FEATURED_FULL',
    });

    expect(prismaMock.collectionPhoto.create).not.toHaveBeenCalled();
    expect(prismaMock.photo.update).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('allows the add when featured holds 8 photos', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'feat1',
      kind: 'surface',
      slug: 'featured',
      createdById: null,
    });
    prismaMock.collectionPhoto.count.mockResolvedValue(8);
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    expect(await addPhotoToCollection('feat1', 'p9')).toEqual({ ok: true });

    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledWith({
      data: { collectionId: 'feat1', photoId: 'p9', sortOrder: 8 },
    });
  });

  it('does NOT fire the guard for album collections at >= 9 photos', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'album1',
      kind: 'album',
      slug: 'big-album',
      createdById: 'user-1',
    });
    prismaMock.collectionPhoto.count.mockResolvedValue(20);
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockResolvedValue({});

    await expect(addPhotoToCollection('album1', 'p21')).resolves.toEqual({ ok: true });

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
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
    prismaMock.collectionPhoto.count.mockImplementation(
      async (args: { where: { photoId: { in: string[] } } }) =>
        new Set(args.where.photoId.in).size
    );
  });

  it('calls $transaction with an array of updates in order', async () => {
    // collectionPhoto.update returns something per call; $transaction resolves
    prismaMock.collectionPhoto.update
      .mockResolvedValueOnce({ sortOrder: 0 })
      .mockResolvedValueOnce({ sortOrder: 1 })
      .mockResolvedValueOnce({ sortOrder: 2 });
    prismaMock.$transaction.mockImplementation((ops: unknown[]) =>
      Promise.all(ops as Promise<unknown>[])
    );

    expect(await reorderCollectionPhoto('col1', ['pB', 'pA', 'pC'])).toEqual({ ok: true });

    // Membership check scoped to this collection and the supplied ids
    expect(prismaMock.collectionPhoto.count).toHaveBeenCalledWith({
      where: { collectionId: 'col1', photoId: { in: ['pB', 'pA', 'pC'] } },
    });

    // $transaction was called once with an array
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);

    // collectionPhoto.update was called 3 times
    expect(prismaMock.collectionPhoto.update).toHaveBeenCalledTimes(3);

    // 1st call: pB → sortOrder 0
    expect(prismaMock.collectionPhoto.update).toHaveBeenNthCalledWith(1, {
      where: { collectionId_photoId: { collectionId: 'col1', photoId: 'pB' } },
      data: { sortOrder: 0 },
    });

    // 3rd call: pC → sortOrder 2
    expect(prismaMock.collectionPhoto.update).toHaveBeenNthCalledWith(3, {
      where: { collectionId_photoId: { collectionId: 'col1', photoId: 'pC' } },
      data: { sortOrder: 2 },
    });
  });

  it('requires role', async () => {
    mockRequireRole.mockRejectedValue(new Error('Forbidden'));

    await expect(reorderCollectionPhoto('col1', ['pA'])).rejects.toThrow('Forbidden');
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

describe('setPhotoPublished', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
  });

  it('sets published: false', async () => {
    prismaMock.photo.update.mockResolvedValue({});

    expect(await setPhotoPublished('p1', false)).toEqual({ ok: true });

    expect(prismaMock.photo.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { published: false },
    });
  });

  it('sets published: true', async () => {
    prismaMock.photo.update.mockResolvedValue({});

    await setPhotoPublished('p1', true);

    expect(prismaMock.photo.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { published: true },
    });
  });

  it('revalidates surfaces', async () => {
    prismaMock.photo.update.mockResolvedValue({});

    await setPhotoPublished('p1', false);

    expect(mockRevalidatePath).toHaveBeenCalledWith('/photos');
    expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/photos');
  });

  it('requires role', async () => {
    mockRequireRole.mockRejectedValue(new Error('Forbidden'));

    await expect(setPhotoPublished('p1', true)).rejects.toThrow('Forbidden');
    expect(prismaMock.photo.update).not.toHaveBeenCalled();
  });
});

describe('createCollection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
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
      where: { collectionId_photoId: { collectionId: 'col1', photoId: 'photo-99' } },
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
    prismaMock.collectionPhoto.count.mockResolvedValue(0);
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
    prismaMock.photo.findUnique.mockResolvedValue({ uploadedById: 'member-1' });

    expect(await addPhotoToCollection('mine', 'p1')).toEqual({ ok: true });
    expectCollectionLookup('mine');
    expect(prismaMock.photo.findUnique).toHaveBeenCalledWith({
      where: { id: 'p1' },
      select: { uploadedById: true },
    });
    expect(prismaMock.collectionPhoto.create).toHaveBeenCalledTimes(1);
  });

  it("member + other's album gets PERMISSION_DENIED", async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(otherAlbum);
    prismaMock.photo.findUnique.mockResolvedValue({ uploadedById: 'member-1' });

    expect(await addPhotoToCollection('theirs', 'p1')).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectCollectionLookup('theirs');
    expectNoCollectionWrites();
  });

  it("member + own album + other's photo gets PERMISSION_DENIED", async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(memberAlbum);
    prismaMock.photo.findUnique.mockResolvedValue({ uploadedById: 'someone-else' });

    expect(await addPhotoToCollection('mine', 'p1')).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectNoCollectionWrites();
  });

  it('member + album with null createdById gets PERMISSION_DENIED', async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.collection.findUnique.mockResolvedValue(legacyAlbum);
    prismaMock.photo.findUnique.mockResolvedValue({ uploadedById: 'member-1' });

    expect(await addPhotoToCollection('legacy', 'p1')).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expectNoCollectionWrites();
  });

  it('admin on any album succeeds without a photo ownership lookup', async () => {
    mockRequireRole.mockResolvedValue(adminSession);
    prismaMock.collection.findUnique.mockResolvedValue(otherAlbum);

    expect(await addPhotoToCollection('theirs', 'p1')).toEqual({ ok: true });
    expect(prismaMock.photo.findUnique).not.toHaveBeenCalled();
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

describe('setPhotoPublished — photo ownership rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.photo.update.mockResolvedValue({});
  });

  it('member on own photo succeeds', async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.photo.findUnique.mockResolvedValue({ uploadedById: 'member-1' });

    expect(await setPhotoPublished('p1', false)).toEqual({ ok: true });
    expect(prismaMock.photo.findUnique).toHaveBeenCalledWith({
      where: { id: 'p1' },
      select: { uploadedById: true },
    });
    expect(prismaMock.photo.update).toHaveBeenCalledTimes(1);
  });

  it("member on other's photo gets PERMISSION_DENIED with no update", async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.photo.findUnique.mockResolvedValue({ uploadedById: 'someone-else' });

    expect(await setPhotoPublished('p1', true)).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
    expect(prismaMock.photo.update).not.toHaveBeenCalled();
  });

  it('missing photo for a member returns NOT_FOUND', async () => {
    mockRequireRole.mockResolvedValue(memberSession);
    prismaMock.photo.findUnique.mockResolvedValue(null);

    expect(await setPhotoPublished('missing', true)).toEqual(NOT_FOUND);
    expect(prismaMock.photo.update).not.toHaveBeenCalled();
  });

  it.each([
    ['admin', adminSession],
    ['owner', fakeSession],
  ])('%s succeeds without a photo lookup', async (_label, session) => {
    mockRequireRole.mockResolvedValue(session);

    expect(await setPhotoPublished('p1', true)).toEqual({ ok: true });
    expect(prismaMock.photo.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.photo.update).toHaveBeenCalledTimes(1);
  });
});

describe('createCollection — records the creator (D-08)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
});

// ============================================================
// Phase 44 (AUTHZ-07): zod validation and typed Prisma errors
// ============================================================

const prismaErr = (code: string) => Object.assign(new Error(code), { code });
const FIELD_TOO_LONG = { ok: false, error: 'FIELD_TOO_LONG' };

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
    expect(
      await reorderCollectionPhoto('c1', Array.from({ length: 2001 }, (_, i) => `p${i}`))
    ).toEqual(INVALID_INPUT);
    expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
  });

  it('setPhotoLayout rejects non-string ids', async () => {
    expect(await setPhotoLayout(1 as unknown as string, 'p', 'wide')).toEqual(INVALID_INPUT);
    expect(await setPhotoLayout('c', {} as unknown as string, 'wide')).toEqual(INVALID_INPUT);
    expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
  });

  it('setPhotoPublished rejects bad id and non-boolean flag', async () => {
    expect(await setPhotoPublished(1 as unknown as string, true)).toEqual(INVALID_INPUT);
    expect(await setPhotoPublished('p1', 'true' as unknown as boolean)).toEqual(INVALID_INPUT);
    expect(prismaMock.photo.update).not.toHaveBeenCalled();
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
    prismaMock.collection.findUnique.mockResolvedValue(ownerAlbum);
    prismaMock.collectionPhoto.count.mockResolvedValue(0);
    prismaMock.collectionPhoto.deleteMany.mockResolvedValue({ count: 0 });
  });

  it('addPhotoToCollection: P2002 -> INVALID_INPUT', async () => {
    prismaMock.collectionPhoto.create.mockRejectedValue(prismaErr('P2002'));
    expect(await addPhotoToCollection('c1', 'p1')).toEqual(INVALID_INPUT);
  });

  it.each(['P2003', 'P2025'])('addPhotoToCollection: %s -> NOT_FOUND', async (code) => {
    prismaMock.collectionPhoto.create.mockResolvedValue({});
    prismaMock.photo.update.mockRejectedValue(prismaErr(code));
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

  it('setPhotoLayout: P2025 -> NOT_FOUND', async () => {
    prismaMock.collectionPhoto.update.mockRejectedValue(prismaErr('P2025'));
    expect(await setPhotoLayout('c1', 'p1', 'wide')).toEqual(NOT_FOUND);
  });

  it('setPhotoPublished: P2025 -> NOT_FOUND', async () => {
    prismaMock.photo.update.mockRejectedValue(prismaErr('P2025'));
    expect(await setPhotoPublished('p1', true)).toEqual(NOT_FOUND);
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
  });

  it('title that slugifies to empty returns TITLE_REQUIRED', async () => {
    expect(await createCollection({ title: '日本' })).toEqual({ ok: false, error: 'TITLE_REQUIRED' });
    expect(prismaMock.collection.create).not.toHaveBeenCalled();
  });

  it('256-char title and 2001-char description return FIELD_TOO_LONG', async () => {
    expect(await createCollection({ title: 'a'.repeat(256) })).toEqual(FIELD_TOO_LONG);
    expect(await createCollection({ title: 'a', description: 'd'.repeat(2001) })).toEqual(FIELD_TOO_LONG);
    expect(prismaMock.collection.create).not.toHaveBeenCalled();
  });

  it('255-char title is accepted', async () => {
    prismaMock.collection.create.mockResolvedValue({});
    expect(await createCollection({ title: 'a'.repeat(255) })).toEqual({ ok: true });
  });

  it('create P2002 -> SLUG_TAKEN', async () => {
    prismaMock.collection.create.mockRejectedValue(prismaErr('P2002'));
    expect(await createCollection({ title: 'Trip' })).toEqual({ ok: false, error: 'SLUG_TAKEN' });
  });

  it('create rethrows unmapped errors', async () => {
    prismaMock.collection.create.mockRejectedValue(prismaErr('P1001'));
    await expect(createCollection({ title: 'Trip' })).rejects.toThrow('P1001');
  });

  it('updateCollection: long title or description -> FIELD_TOO_LONG with no update', async () => {
    expect(await updateCollection('c1', { title: 'a'.repeat(256) })).toEqual(FIELD_TOO_LONG);
    expect(await updateCollection('c1', { description: 'd'.repeat(2001) })).toEqual(FIELD_TOO_LONG);
    expect(prismaMock.collection.update).not.toHaveBeenCalled();
  });
});
