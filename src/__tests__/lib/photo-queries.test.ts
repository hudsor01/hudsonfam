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
  getPhotosByPerson,
  getNewest,
} from '@/lib/photo-queries';
import { toPublicPhoto } from '@/lib/public-photo';
import { FEATURED_SLUG, FEATURED_MAX } from '@/lib/featured';

/** A photo as STORY_SELECT reads it, with nothing written about it. */
const row = (id: string, over: object = {}) => ({
  id, altText: null, storyCaption: null, storyDate: null, storyPlace: null, people: [], ...over,
});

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

  it('selects published, non-trashed photos only, ordered by sortOrder then id, capped at FEATURED_MAX, ids only', async () => {
    prismaMock.collection.findUnique.mockResolvedValue(null);

    await getFeaturedPhotos();

    expect(prismaMock.collection.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        select: {
          photos: {
            where: { photo: { published: true, deletedAt: null } },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            take: FEATURED_MAX,
            select: { photo: { select: { id: true, altText: true } } },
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

  it('maps CollectionPhoto join rows to { id, alt } only when collection exists', async () => {
    const photo1 = { id: 'p1', altText: ' A dog ' };
    const photo2 = { id: 'p2', altText: null };
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'col1',
      slug: FEATURED_SLUG,
      photos: [
        { id: 'cp1', sortOrder: 0, photo: photo1 },
        { id: 'cp2', sortOrder: 1, photo: photo2 },
      ],
    } as never);

    const result = await getFeaturedPhotos();

    expect(result).toEqual([
      { id: 'p1', alt: 'A dog' },
      { id: 'p2', alt: null },
    ]);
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
          published: true,
          deletedAt: null,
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

  it('excludes trashed photos from the album picker library', async () => {
    prismaMock.photo.findMany.mockResolvedValue([]);

    await getUncollectedPhotos();

    const callArg = prismaMock.photo.findMany.mock.calls[0][0] as {
      where: { deletedAt: unknown };
    };
    expect(callArg.where.deletedAt).toBeNull();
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

describe('toPublicPhoto', () => {
  it('trims alt text and maps empty or null to null', () => {
    expect(toPublicPhoto({ id: 'p1', altText: '  A dog on a porch  ' })).toEqual({
      id: 'p1',
      alt: 'A dog on a porch',
    });
    expect(toPublicPhoto({ id: 'p1', altText: null })).toEqual({ id: 'p1', alt: null });
    expect(toPublicPhoto({ id: 'p1', altText: '   ' })).toEqual({ id: 'p1', alt: null });
  });
});

describe('getPublicUncollectedPhotos', () => {
  beforeEach(() => vi.clearAllMocks());

  it('filters published, non-trashed and album none, selecting only what visitors see', async () => {
    prismaMock.photo.findMany.mockResolvedValue([row('p1', { altText: 'A cat' })]);

    const result = await getPublicUncollectedPhotos();

    expect(prismaMock.photo.findMany).toHaveBeenCalledWith({
      where: {
        published: true,
        deletedAt: null,
        collections: { none: { collection: { kind: 'album' } } },
      },
      orderBy: { createdAt: 'desc' },
      select: expect.objectContaining({ id: true, altText: true, storyCaption: true }),
    });
    expect(result).toEqual([{ id: 'p1', alt: 'A cat' }]);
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

  it('filters published, non-trashed photos in photos and _count, with no filter on the album list', async () => {
    prismaMock.collection.findMany.mockResolvedValue([]);

    await getPublicAlbumCards();

    const arg = prismaMock.collection.findMany.mock.calls[0][0] as {
      where: unknown;
      select: {
        coverPhoto: unknown;
        photos: { where: unknown; orderBy: unknown };
        _count: { select: { photos: { where: unknown } } };
      };
    };
    expect(arg.where).toEqual({ kind: 'album' });
    expect(arg.select.coverPhoto).toEqual({
      select: {
        id: true,
        published: true,
        deletedAt: true,
        collections: {
          where: { collection: { is: { kind: 'album' } } },
          select: { collectionId: true },
        },
      },
    });
    expect(arg.select.photos.where).toEqual({
      photo: { published: true, deletedAt: null },
    });
    expect(arg.select.photos.orderBy).toEqual([{ sortOrder: 'asc' }, { id: 'asc' }]);
    expect(arg.select._count.select.photos.where).toEqual({
      photo: { published: true, deletedAt: null },
    });
  });

  it('uses the cover when published, else first published photo, else null', async () => {
    prismaMock.collection.findMany.mockResolvedValue([
      { ...base, id: 'a1', coverPhoto: { id: 'c1', published: true, deletedAt: null, collections: [{ collectionId: 'a1' }] }, photos: [{ photo: { id: 'f1' } }], _count: { photos: 2 } },
      { ...base, id: 'a2', coverPhoto: { id: 'c2', published: false, deletedAt: null, collections: [{ collectionId: 'a2' }] }, photos: [{ photo: { id: 'f2' } }], _count: { photos: 1 } },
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

  it('falls back to the first visible photo when the cover is trashed', async () => {
    prismaMock.collection.findMany.mockResolvedValue([
      {
        ...base,
        id: 'a1',
        coverPhoto: { id: 'c1', published: true, deletedAt: new Date('2026-12-01'), collections: [{ collectionId: 'a1' }] },
        photos: [{ photo: { id: 'p2' } }],
        _count: { photos: 1 },
      },
      {
        ...base,
        id: 'a2',
        coverPhoto: { id: 'c1', published: true, deletedAt: null, collections: [{ collectionId: 'a2' }] },
        photos: [{ photo: { id: 'p2' } }],
        _count: { photos: 2 },
      },
      {
        ...base,
        id: 'a3',
        coverPhoto: { id: 'c3', published: true, deletedAt: new Date('2026-12-01'), collections: [{ collectionId: 'a3' }] },
        photos: [],
        _count: { photos: 0 },
      },
    ] as never);

    const result = await getPublicAlbumCards();

    expect(result.map((r) => r.coverPhotoId)).toEqual(['p2', 'c1', null]);
    expect(result.map((r) => r.photoCount)).toEqual([1, 2, 0]);
    for (const card of result) {
      expect(card).not.toHaveProperty('coverPhoto');
      expect(card).not.toHaveProperty('deletedAt');
    }
  });
});

describe('getPublicAlbumCards cover membership (WR-02, D-02)', () => {
  beforeEach(() => vi.clearAllMocks());

  const base = { slug: 's', title: 'T', description: null, date: null };

  it('uses a published, live cover that belongs to this album', async () => {
    prismaMock.collection.findMany.mockResolvedValue([
      {
        ...base,
        id: 'a1',
        coverPhoto: { id: 'c1', published: true, deletedAt: null, collections: [{ collectionId: 'a1' }] },
        photos: [{ photo: { id: 'f1' } }],
        _count: { photos: 2 },
      },
    ] as never);

    expect((await getPublicAlbumCards())[0].coverPhotoId).toBe('c1');
  });

  it('falls back to the first visible photo when the live cover belongs to another album', async () => {
    prismaMock.collection.findMany.mockResolvedValue([
      {
        ...base,
        id: 'a1',
        coverPhoto: { id: 'c1', published: true, deletedAt: null, collections: [{ collectionId: 'a9' }] },
        photos: [{ photo: { id: 'f1' } }],
        _count: { photos: 1 },
      },
    ] as never);

    expect((await getPublicAlbumCards())[0].coverPhotoId).toBe('f1');
  });

  it('falls back when the cover has no album membership, and to null when the album has no visible photo', async () => {
    prismaMock.collection.findMany.mockResolvedValue([
      {
        ...base,
        id: 'a1',
        coverPhoto: { id: 'c1', published: true, deletedAt: null, collections: [] },
        photos: [{ photo: { id: 'f1' } }],
        _count: { photos: 1 },
      },
      {
        ...base,
        id: 'a2',
        coverPhoto: { id: 'c2', published: true, deletedAt: null, collections: [] },
        photos: [],
        _count: { photos: 0 },
      },
    ] as never);

    expect((await getPublicAlbumCards()).map((c) => c.coverPhotoId)).toEqual(['f1', null]);
  });

  it('falls back for an unpublished or trashed member cover', async () => {
    prismaMock.collection.findMany.mockResolvedValue([
      {
        ...base,
        id: 'a1',
        coverPhoto: { id: 'c1', published: false, deletedAt: null, collections: [{ collectionId: 'a1' }] },
        photos: [{ photo: { id: 'f1' } }],
        _count: { photos: 1 },
      },
      {
        ...base,
        id: 'a2',
        coverPhoto: { id: 'c2', published: true, deletedAt: new Date('2026-12-01'), collections: [{ collectionId: 'a2' }] },
        photos: [{ photo: { id: 'f2' } }],
        _count: { photos: 1 },
      },
    ] as never);

    expect((await getPublicAlbumCards()).map((c) => c.coverPhotoId)).toEqual(['f1', 'f2']);
  });

  it('returns exactly the public card keys (no membership ids leak)', async () => {
    prismaMock.collection.findMany.mockResolvedValue([
      {
        ...base,
        id: 'a1',
        coverPhoto: { id: 'c1', published: true, deletedAt: null, collections: [{ collectionId: 'a1' }] },
        photos: [],
        _count: { photos: 1 },
      },
    ] as never);

    const [card] = await getPublicAlbumCards();
    expect(Object.keys(card).sort()).toEqual(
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

  it.each(['../etc', 'UPPER', 'a'.repeat(81), '', 'has space', 'trip%2F..'])(
    'rejects malformed slug %j without a query (T-47-44)',
    async (slug) => {
      expect(await getPublicAlbumBySlug(slug)).toBeNull();
      expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
    }
  );

  it('queries a well-formed slug as before', async () => {
    prismaMock.collection.findUnique.mockResolvedValue(null);

    await getPublicAlbumBySlug('family-trip');

    expect(prismaMock.collection.findUnique).toHaveBeenCalledTimes(1);
    expect(prismaMock.collection.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: 'family-trip' } })
    );
  });

  it('accepts an 80-character slug', async () => {
    prismaMock.collection.findUnique.mockResolvedValue(null);

    await getPublicAlbumBySlug('a'.repeat(80));

    expect(prismaMock.collection.findUnique).toHaveBeenCalledTimes(1);
  });

  it('filters published, non-trashed photos and returns ids only', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({
      title: 'T',
      description: null,
      kind: 'album',
      photos: [{ photo: row('p1', { altText: ' A lake ' }) }],
    } as never);

    const result = await getPublicAlbumBySlug('x');

    const arg = prismaMock.collection.findUnique.mock.calls[0][0] as {
      where: unknown;
      select: { photos: { where: unknown; orderBy: unknown } };
    };
    expect(arg.where).toEqual({ slug: 'x' });
    expect(arg.select.photos.where).toEqual({
      photo: { published: true, deletedAt: null },
    });
    expect(arg.select.photos.orderBy).toEqual([{ sortOrder: 'asc' }, { id: 'asc' }]);
    expect(result).toEqual({
      title: 'T',
      description: null,
      kind: 'album',
      photos: [{ id: 'p1', alt: 'A lake' }],
    });
    expect(Object.keys(result!.photos[0]).sort()).toEqual(['alt', 'id']);
  });
});

describe('getPublicMemorialPhotos', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows what the owner wrote, and never the dashboard-only captions', async () => {
    prismaMock.familyPerson.findMany.mockResolvedValue([{ id: 'ann' }]);
    prismaMock.collectionPhoto.findMany.mockResolvedValue([
      {
        caption: 'cp',
        photo: row('p1', {
          altText: '  A man on a boat  ',
          caption: 'ph',
          storyCaption: 'Out fishing',
          storyDate: 'about 1985',
          storyPlace: 'Port Aransas',
          people: [
            { personId: 'ann', name: 'Ann' },
            { personId: 'gone', name: 'Bob' },
            { personId: null, name: 'A friend' },
          ],
        }),
      },
      { caption: null, photo: row('p2', { caption: 'ph' }) },
    ] as never);

    expect(await getPublicMemorialPhotos()).toEqual([
      {
        id: 'p1',
        alt: 'A man on a boat',
        story: {
          caption: 'Out fishing',
          date: 'about 1985',
          place: 'Port Aransas',
          // Someone no longer in the tree keeps their name, without a link.
          people: [
            { id: 'ann', name: 'Ann' },
            { id: null, name: 'Bob' },
            { id: null, name: 'A friend' },
          ],
        },
      },
      { id: 'p2', alt: null },
    ]);
    const arg = prismaMock.collectionPhoto.findMany.mock.calls[0][0];
    expect(Object.keys(arg.select)).toEqual(['photo']);
    expect(Object.keys(arg.select.photo.select).sort()).toEqual([
      'altText', 'id', 'people', 'storyCaption', 'storyDate', 'storyPlace',
    ]);
    expect(arg.where).toEqual({
      collection: { slug: 'memorial' },
      photo: { published: true, deletedAt: null },
    });
    expect(arg.orderBy).toEqual([{ sortOrder: 'asc' }, { id: 'asc' }]);
  });
});

describe('getPhotosByPerson', () => {
  beforeEach(() => vi.clearAllMocks());

  it('gives each person in the tree their published photos, oldest first', async () => {
    const ann = { personId: 'ann', name: 'Ann' };
    const bob = { personId: 'bob', name: 'Bob' };
    prismaMock.familyPerson.findMany.mockResolvedValue([{ id: 'ann' }]);
    prismaMock.photo.findMany.mockResolvedValue([
      row('undated', { people: [ann] }),
      row('later', { storyDate: 'Summer 1992', people: [ann, bob] }),
      row('first', { storyDate: 'about 1985', people: [ann] }),
    ]);

    const result = await getPhotosByPerson();
    expect(Object.keys(result)).toEqual(['ann']);
    expect(result.ann.map((p) => p.id)).toEqual(['first', 'later', 'undated']);
    expect(prismaMock.photo.findMany.mock.calls[0][0].where).toEqual({
      published: true,
      deletedAt: null,
      people: { some: { personId: { not: null } } },
    });
  });
});

// HOME-04: only what is approved, the newest first.
describe('getNewest', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reads visible photos outside the featured grid, and memories that are on the site', async () => {
    prismaMock.photo.findMany.mockResolvedValue([row('a', { altText: 'A pier' })]);
    prismaMock.sharedItem.findMany.mockResolvedValue([
      { about: 'memorial', name: 'Ann', memory: 'He taught me to fish.', date: null, place: null },
    ]);

    expect(await getNewest()).toEqual({
      photos: [{ id: 'a', alt: 'A pier' }],
      memories: [{ about: 'memorial', name: 'Ann', memory: 'He taught me to fish.', date: null, place: null }],
    });
    expect(prismaMock.photo.findMany.mock.calls[0][0]).toMatchObject({
      where: { published: true, deletedAt: null, collections: { none: { collection: { slug: FEATURED_SLUG } } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: 4,
    });
    expect(prismaMock.sharedItem.findMany.mock.calls[0][0]).toMatchObject({
      where: { memory: { not: null }, approvedAt: { not: null }, deletedAt: null },
      orderBy: [{ approvedAt: 'desc' }, { id: 'asc' }],
      take: 2,
    });
  });
});
