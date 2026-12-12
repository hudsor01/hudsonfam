import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock prisma before importing the module under test
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

import {
  getUncollectedPhotos,
  getFeaturedPhotos,
  getPublicUncollectedPhotos,
  getPublicAlbumCards,
  getPublicAlbumBySlug,
  getPublicMemorialPhotos,
} from '@/lib/photo-queries';
import { FEATURED_SLUG, FEATURED_MAX } from '@/lib/featured';

describe('getFeaturedPhotos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls collection.findUnique with where slug === FEATURED_SLUG', async () => {
    prismaMock.collection.findUnique.mockResolvedValue(null);

    await getFeaturedPhotos();

    expect(prismaMock.collection.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { slug: FEATURED_SLUG },
      })
    );
  });

  it('selects published photos only, ordered by sortOrder asc, capped at FEATURED_MAX, ids only', async () => {
    prismaMock.collection.findUnique.mockResolvedValue(null);

    await getFeaturedPhotos();

    expect(prismaMock.collection.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        select: {
          photos: {
            where: { photo: { published: true } },
            orderBy: { sortOrder: 'asc' },
            take: FEATURED_MAX,
            select: { photo: { select: { id: true } } },
          },
        },
      })
    );
  });

  it('returns [] when findUnique resolves null (featured collection row absent)', async () => {
    prismaMock.collection.findUnique.mockResolvedValue(null);

    const result = await getFeaturedPhotos();

    expect(result).toEqual([]);
  });

  it('maps CollectionPhoto join rows to { id } only when collection exists', async () => {
    const photo1 = { id: 'p1' };
    const photo2 = { id: 'p2' };
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'col1',
      slug: FEATURED_SLUG,
      photos: [
        { id: 'cp1', sortOrder: 0, photo: photo1 },
        { id: 'cp2', sortOrder: 1, photo: photo2 },
      ],
    } as never);

    const result = await getFeaturedPhotos();

    expect(result).toEqual([photo1, photo2]);
  });
});

describe('getUncollectedPhotos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls findMany with none filter on album-kind collections', async () => {
    prismaMock.photo.findMany.mockResolvedValue([]);

    await getUncollectedPhotos();

    expect(prismaMock.photo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          collections: {
            none: {
              collection: {
                kind: 'album',
              },
            },
          },
        },
      })
    );
  });

  it('orders by createdAt descending (newest first)', async () => {
    prismaMock.photo.findMany.mockResolvedValue([]);

    await getUncollectedPhotos();

    expect(prismaMock.photo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: {
          createdAt: 'desc',
        },
      })
    );
  });

  it('returns whatever findMany resolves (pass-through)', async () => {
    const fakePhotos = [
      { id: 'p1', title: 'Sunset', createdAt: new Date('2025-01-02') },
      { id: 'p2', title: 'Beach', createdAt: new Date('2025-01-01') },
    ];
    prismaMock.photo.findMany.mockResolvedValue(fakePhotos as never);

    const result = await getUncollectedPhotos();

    expect(result).toBe(fakePhotos);
  });

  it('returns photos that are only in surface collections (memorial/featured)', async () => {
    // A photo with only surface memberships has NO album-kind CollectionPhoto rows,
    // so the `none` filter over album-kind collections passes → it IS returned.
    // This test verifies the filter targets only "album" kind.
    const surfaceOnlyPhoto = [{ id: 'p-surface', title: 'Memorial Photo', createdAt: new Date() }];
    prismaMock.photo.findMany.mockResolvedValue(surfaceOnlyPhoto as never);

    const result = await getUncollectedPhotos();

    // The query uses kind: "album" — surface photos are not excluded
    expect(result).toEqual(surfaceOnlyPhoto);

    // Verify the where clause does NOT target "surface" kind
    const callArg = prismaMock.photo.findMany.mock.calls[0][0] as {
      where: { collections: { none: { collection: { kind: string } } } };
    };
    expect(callArg.where.collections.none.collection.kind).toBe('album');
  });

  it('returns empty array when no uncollected photos exist', async () => {
    prismaMock.photo.findMany.mockResolvedValue([]);

    const result = await getUncollectedPhotos();

    expect(result).toEqual([]);
  });
});

describe('getPublicUncollectedPhotos', () => {
  beforeEach(() => vi.clearAllMocks());

  it('filters published and album none, selecting ids only', async () => {
    prismaMock.photo.findMany.mockResolvedValue([{ id: 'p1' }]);

    const result = await getPublicUncollectedPhotos();

    expect(prismaMock.photo.findMany).toHaveBeenCalledWith({
      where: {
        published: true,
        collections: { none: { collection: { kind: 'album' } } },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    expect(result).toEqual([{ id: 'p1' }]);
  });
});

describe('getPublicAlbumCards', () => {
  beforeEach(() => vi.clearAllMocks());

  const base = {
    id: 'a1',
    slug: 's',
    title: 'T',
    description: null,
    date: null,
  };

  it('filters published in photos and _count, with no filter on the album list', async () => {
    prismaMock.collection.findMany.mockResolvedValue([]);

    await getPublicAlbumCards();

    const arg = prismaMock.collection.findMany.mock.calls[0][0] as {
      where: unknown;
      select: {
        photos: { where: unknown };
        _count: { select: { photos: { where: unknown } } };
      };
    };
    expect(arg.where).toEqual({ kind: 'album' });
    expect(arg.select.photos.where).toEqual({ photo: { published: true } });
    expect(arg.select._count.select.photos.where).toEqual({
      photo: { published: true },
    });
  });

  it('uses the cover when published, else first published photo, else null', async () => {
    prismaMock.collection.findMany.mockResolvedValue([
      { ...base, id: 'a1', coverPhoto: { id: 'c1', published: true }, photos: [{ photo: { id: 'f1' } }], _count: { photos: 2 } },
      { ...base, id: 'a2', coverPhoto: { id: 'c2', published: false }, photos: [{ photo: { id: 'f2' } }], _count: { photos: 1 } },
      { ...base, id: 'a3', coverPhoto: null, photos: [], _count: { photos: 0 } },
    ] as never);

    const result = await getPublicAlbumCards();

    expect(result.map((r) => r.coverPhotoId)).toEqual(['c1', 'f2', null]);
    expect(result[2].photoCount).toBe(0);
    expect(result).toHaveLength(3);
    expect(Object.keys(result[0]).sort()).toEqual(
      ['coverPhotoId', 'date', 'description', 'id', 'photoCount', 'slug', 'title']
    );
  });
});

describe('getPublicAlbumBySlug', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns null when not found', async () => {
    prismaMock.collection.findUnique.mockResolvedValue(null);
    expect(await getPublicAlbumBySlug('x')).toBeNull();
  });

  it('filters published photos and returns ids only', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({
      title: 'T',
      description: null,
      kind: 'album',
      photos: [{ photo: { id: 'p1' } }],
    } as never);

    const result = await getPublicAlbumBySlug('x');

    const arg = prismaMock.collection.findUnique.mock.calls[0][0] as {
      where: unknown;
      select: { photos: { where: unknown } };
    };
    expect(arg.where).toEqual({ slug: 'x' });
    expect(arg.select.photos.where).toEqual({ photo: { published: true } });
    expect(result).toEqual({
      title: 'T',
      description: null,
      kind: 'album',
      photos: [{ id: 'p1' }],
    });
    expect(Object.keys(result!.photos[0])).toEqual(['id']);
  });
});

describe('getPublicMemorialPhotos', () => {
  beforeEach(() => vi.clearAllMocks());

  it('filters memorial slug and published; caption precedence cp, photo, null', async () => {
    prismaMock.collectionPhoto.findMany.mockResolvedValue([
      { caption: 'cp', photo: { id: 'p1', caption: 'ph' } },
      { caption: null, photo: { id: 'p2', caption: 'ph2' } },
      { caption: null, photo: { id: 'p3', caption: null } },
    ] as never);

    const result = await getPublicMemorialPhotos();

    const arg = prismaMock.collectionPhoto.findMany.mock.calls[0][0] as {
      where: unknown;
    };
    expect(arg.where).toEqual({
      collection: { slug: 'memorial' },
      photo: { published: true },
    });
    expect(result).toEqual([
      { id: 'p1', caption: 'cp' },
      { id: 'p2', caption: 'ph2' },
      { id: 'p3', caption: null },
    ]);
    expect(Object.keys(result[0]).sort()).toEqual(['caption', 'id']);
  });
});
