// @vitest-environment node
// REVIEW-02, REVIEW-03, REVIEW-05: what the owner does with things sent in.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const updateTag = vi.fn();
vi.mock('next/cache', () => ({ updateTag: (t: string) => updateTag(t), revalidatePath: vi.fn() }));
const requireRole = vi.fn();
vi.mock('@/lib/session', () => ({ requireRole: (r: string[]) => requireRole(r) }));
const deleteImageFiles = vi.fn();
vi.mock('@/lib/images', () => ({ deleteImageFiles: (...a: unknown[]) => deleteImageFiles(...a) }));

import { passthroughTransaction, prismaMock } from '../mocks/prisma';
import { approvePhotos, approveShared, eraseShared, removeShared, restoreShared } from '@/lib/shared-actions';
import { reviewSchema, toReview, type ReviewValues } from '@/lib/shared-item';
import { purgeExpiredShared, waitingCount } from '@/lib/shared-items';

const VALUES: ReviewValues = {
  name: 'Ann', memory: 'He taught me to fish.', caption: '', date: 'about 1985', place: '', people: [], goesTo: 'memorial', leftOut: [],
};
const PHOTO = { itemId: 'i1', originalPath: 'o', thumbnailPath: 't', width: 4, height: 3, takenAt: null, createdAt: new Date() };
const P1 = { ...PHOTO, id: 'p1' };
const P2 = { ...PHOTO, id: 'p2' };
const SHOWN = ['p1', 'p2'];
const item = (photos: object[] = [], approvedAt: Date | null = null) =>
  prismaMock.sharedItem.findFirst.mockResolvedValue({ approvedAt, photos });
const created = () => prismaMock.photo.create.mock.calls.map((c) => c[0].data);

beforeEach(() => {
  vi.resetAllMocks();
  passthroughTransaction();
  requireRole.mockResolvedValue({ user: { id: 'owner-1', role: 'owner' } });
  prismaMock.familyPerson.findMany.mockResolvedValue([]);
  prismaMock.collection.findFirst.mockResolvedValue({ id: 'c1' });
  prismaMock.collectionPhoto.aggregate.mockResolvedValue({ _max: { sortOrder: 4 } });
  prismaMock.sharedItem.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.sharedItem.deleteMany.mockResolvedValue({ count: 1 });
});

describe('approveShared', () => {
  it('puts a memory on the site and expires the public pages', async () => {
    item();
    expect(await approveShared('i1', VALUES, SHOWN)).toEqual({ ok: true });
    expect(prismaMock.sharedItem.update.mock.calls[0][0].data).toMatchObject({
      name: 'Ann', memory: 'He taught me to fish.', date: 'about 1985', place: null, about: 'memorial', approvedAt: expect.any(Date),
    });
    expect(prismaMock.photo.create).not.toHaveBeenCalled();
    expect(updateTag).toHaveBeenCalledWith('public-photos');
  });

  it('saving an approved memory again keeps its place in the list', async () => {
    const approvedAt = new Date('2026-01-01');
    item([], approvedAt);
    await approveShared('i1', { ...VALUES, goesTo: 'photos' }, SHOWN);
    expect(prismaMock.sharedItem.update.mock.calls[0][0].data).toMatchObject({ about: 'family', approvedAt });
  });

  it('turns its photos into site photos, in order, after the ones already there', async () => {
    item([P1, P2]);
    prismaMock.familyPerson.findMany.mockResolvedValue([{ id: 'ann', name: 'Ann Hudson' }]);
    const people = [{ personId: 'ann', name: 'stale' }, { personId: null, name: 'Uncle Bo' }];
    expect(await approveShared('i1', { ...VALUES, memory: '', caption: 'At the lake', people }, SHOWN)).toEqual({ ok: true });
    expect(created()).toMatchObject([
      {
        id: 'p1', originalPath: 'o', published: true, uploadedById: 'owner-1', sharedBy: 'Ann', storyCaption: 'At the lake', storyDate: 'about 1985',
        people: { create: [{ personId: 'ann', name: 'Ann Hudson', position: 0 }, { personId: null, name: 'Uncle Bo', position: 1 }] },
        collections: { create: { collectionId: 'c1', sortOrder: 5 } },
      },
      { id: 'p2', collections: { create: { sortOrder: 6 } } },
    ]);
    // Photos only: nothing is left of the item.
    expect(prismaMock.sharedItem.delete).toHaveBeenCalledWith({ where: { id: 'i1' } });
  });

  it('photos for the Photos page join no album', async () => {
    item([P1]);
    await approveShared('i1', { ...VALUES, goesTo: 'photos' }, SHOWN);
    expect(created()[0]).not.toHaveProperty('collections');
    expect(prismaMock.sharedPhoto.deleteMany).toHaveBeenCalledWith({ where: { itemId: 'i1' } });
  });

  it('sends the photos left out to the Trash, unpublished', async () => {
    item([P1, P2]);
    await approveShared('i1', { ...VALUES, leftOut: ['p1'] }, SHOWN);
    expect(created()[0]).toMatchObject({ id: 'p1', published: false, deletedAt: expect.any(Date), deletedById: 'owner-1' });
    expect(created()[0]).not.toHaveProperty('collections');
    expect(created()[1]).toMatchObject({ id: 'p2', published: true, collections: { create: { sortOrder: 5 } } });
  });

  it('never publishes a photo that arrived after the owner opened it', async () => {
    item([P1, P2]);
    expect(await approveShared('i1', VALUES, ['p1'])).toEqual({ ok: false, error: 'CONCURRENT_CHANGE' });
    expect(prismaMock.photo.create).not.toHaveBeenCalled();
    expect(prismaMock.sharedItem.update).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing left to show', () => item([P1]), { memory: '', leftOut: ['p1'] }, 'INVALID_INPUT'],
    ['a memory emptied out', () => item(), { memory: ' ' }, 'INVALID_INPUT'],
    ['a date the site cannot use', () => item(), { date: 'last summer' }, 'INVALID_INPUT'],
    ['something already gone', () => prismaMock.sharedItem.findFirst.mockResolvedValue(null), {}, 'NOT_FOUND'],
    ['an album that is gone', () => { item([P1]); prismaMock.collection.findFirst.mockResolvedValue(null); }, { goesTo: 'x' }, 'NOT_FOUND'],
    ['someone no longer in the tree', () => item([P1]), { people: [{ personId: 'gone', name: 'X' }] }, 'NOT_FOUND'],
  ])('refuses %s', async (_what, arrange, over, code) => {
    arrange();
    expect(await approveShared('i1', { ...VALUES, ...over }, SHOWN)).toEqual({ ok: false, error: code });
    expect(prismaMock.photo.create).not.toHaveBeenCalled();
    expect(prismaMock.sharedItem.update).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });
});

describe('approvePhotos: photos from signed-in relatives (INVITE-01)', () => {
  const details = { caption: 'At the lake', date: '1985', place: '', people: [{ personId: 'ann', name: 'stale' }] };
  const bare = { caption: '', date: '', place: '', people: [] };
  const both = [{ id: 'p1', details }, { id: 'p2', details: bare }];
  const waiting = (...ids: string[]) =>
    prismaMock.photo.findMany.mockResolvedValue(ids.map((id) => ({ id, people: [] })));
  const published = () =>
    prismaMock.photo.update.mock.calls.map((c) => c[0]).filter((c) => c.data.published);

  beforeEach(() => {
    waiting('p1', 'p2');
    prismaMock.familyPerson.findMany.mockResolvedValue([{ id: 'ann', name: 'Ann Hudson' }]);
  });

  it('publishes them in order, with the details the owner saw', async () => {
    expect(await approvePhotos(both, 'c1')).toEqual({ ok: true });
    expect(prismaMock.photo.findMany.mock.calls[0][0].where).toEqual({
      id: { in: ['p1', 'p2'] }, published: false, deletedAt: null,
    });
    expect(prismaMock.photo.update.mock.calls[0][0].data).toEqual({
      storyCaption: 'At the lake', storyDate: '1985', storyPlace: null,
    });
    expect(prismaMock.photoPerson.createMany.mock.calls[0][0].data).toEqual([
      { photoId: 'p1', personId: 'ann', name: 'Ann Hudson', position: 0 },
    ]);
    expect(published()).toEqual([
      { where: { id: 'p1' }, data: { published: true, collections: { create: { collectionId: 'c1', sortOrder: 5 } } } },
      { where: { id: 'p2' }, data: { published: true, collections: { create: { collectionId: 'c1', sortOrder: 6 } } } },
    ]);
    expect(updateTag).toHaveBeenCalledWith('public-photos');
  });

  it('photos for the Photos page join no album', async () => {
    await approvePhotos(both, 'photos');
    expect(published()[0].data).toEqual({ published: true });
    expect(prismaMock.collection.findFirst).not.toHaveBeenCalled();
  });

  it.each([
    ['one that is not waiting any more', () => waiting('p1'), both, 'c1', 'CONCURRENT_CHANGE'],
    ['an album that is gone', () => prismaMock.collection.findFirst.mockResolvedValue(null), both, 'x', 'NOT_FOUND'],
    ['the same photo twice', () => {}, [both[0], both[0]], 'c1', 'INVALID_INPUT'],
    ['no photo at all', () => {}, [], 'c1', 'INVALID_INPUT'],
    ['contact details', () => {}, [{ id: 'p1', details: { ...bare, caption: 'Call 214-555-0100' } }], 'c1', 'INVALID_INPUT'],
  ])('refuses %s, and publishes nothing', async (_what, arrange, photos, goesTo, code) => {
    arrange();
    expect(await approvePhotos(photos, goesTo)).toEqual({ ok: false, error: code });
    expect(prismaMock.photo.update).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it('undoes the ones before it when a person is gone from the tree', async () => {
    prismaMock.familyPerson.findMany.mockResolvedValue([]);
    let outcome = 'committed';
    prismaMock.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => {
      try {
        return await fn(prismaMock);
      } catch (err) {
        outcome = 'rolled back';
        throw err;
      }
    });
    expect(await approvePhotos([both[1], both[0]], 'photos')).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(outcome).toBe('rolled back');
    expect(updateTag).not.toHaveBeenCalled();
  });
});

describe('decline, take down, put back, erase', () => {
  it('declining or taking down moves it to the Trash and off the site', async () => {
    expect(await removeShared('i1')).toEqual({ ok: true });
    expect(prismaMock.sharedItem.updateMany).toHaveBeenCalledWith({
      where: { id: 'i1', deletedAt: null },
      data: { deletedAt: expect.any(Date), approvedAt: null },
    });
    expect(updateTag).toHaveBeenCalled();
  });

  it('putting it back makes it wait again', async () => {
    expect(await restoreShared('i1')).toEqual({ ok: true });
    expect(prismaMock.sharedItem.updateMany.mock.calls[0][0].data).toEqual({ deletedAt: null });
    prismaMock.sharedItem.updateMany.mockResolvedValue({ count: 0 });
    expect(await restoreShared('i1')).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('erasing removes the row, then the files, only from the Trash', async () => {
    prismaMock.sharedItem.findMany.mockResolvedValue([{ id: 'i1', photos: [P1, P2] }]);
    expect(await eraseShared('i1')).toEqual({ ok: true });
    expect(prismaMock.sharedItem.deleteMany).toHaveBeenCalledWith({ where: { id: 'i1', deletedAt: { not: null } } });
    expect(deleteImageFiles.mock.calls).toEqual([['p1', 'o'], ['p2', 'o']]);
  });

  it.each([
    ['approveShared', () => approveShared('i1', VALUES, SHOWN)],
    ['approvePhotos', () => approvePhotos([{ id: 'p1', details: { caption: '', date: '', place: '', people: [] } }], 'photos')],
    ['removeShared', () => removeShared('i1')],
    ['restoreShared', () => restoreShared('i1')],
    ['eraseShared', () => eraseShared('i1')],
  ])('%s is the owner\'s alone', async (_name, act) => {
    requireRole.mockRejectedValue(new Error('NEXT_REDIRECT'));
    await expect(act()).rejects.toThrow('NEXT_REDIRECT');
    expect(requireRole).toHaveBeenCalledWith(['owner']);
    expect(prismaMock.sharedItem.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});

it('waitingCount adds what was sent in and what relatives uploaded', async () => {
  prismaMock.sharedItem.count.mockResolvedValue(2);
  prismaMock.photo.count.mockResolvedValue(3);
  expect(await waitingCount()).toBe(5);
  expect(prismaMock.photo.count).toHaveBeenCalledWith({ where: { published: false, deletedAt: null } });
});

describe('purgeExpiredShared', () => {
  const now = new Date('2026-12-30T12:00:00Z');

  it('erases what has been in the Trash 30 days, and empty items after a day', async () => {
    prismaMock.sharedItem.findMany.mockResolvedValue([{ id: 'i1', photos: [P1] }]);
    expect(await purgeExpiredShared(now)).toEqual({ purged: 1, failed: 0 });
    expect(prismaMock.sharedItem.findMany.mock.calls[0][0].where).toEqual({
      AND: [{ deletedAt: { lt: new Date('2026-11-30T12:00:00Z') } }, { deletedAt: { not: null } }],
    });
    expect(prismaMock.sharedItem.deleteMany.mock.calls[0][0].where).toEqual({
      approvedAt: null, memory: null, photos: { none: {} }, createdAt: { lt: new Date('2026-12-29T12:00:00Z') },
    });
  });

  it('keeps the files of an item put back meanwhile, and counts files it could not remove', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    prismaMock.sharedItem.findMany.mockResolvedValue([{ id: 'i1', photos: [P1] }, { id: 'i2', photos: [P2] }]);
    prismaMock.sharedItem.deleteMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });
    deleteImageFiles.mockRejectedValue(new Error('r2'));
    expect(await purgeExpiredShared(now)).toEqual({ purged: 1, failed: 1 });
    expect(deleteImageFiles.mock.calls).toEqual([['p2', 'o']]);
  });
});

describe('toReview', () => {
  const sent = { name: 'Ann', about: 'family', memory: null, who: null, date: null, place: null, photos: [] as { takenAt: Date | null }[] };

  it("splits the names, and fills the date from a single photo's camera", () => {
    const review = toReview({ ...sent, who: 'Ann, Bob and Uncle Andy; Ann', photos: [{ takenAt: new Date('2019-07-04T10:00:00Z') }] });
    expect(review.people.map((p) => p.name)).toEqual(['Ann', 'Bob', 'Uncle Andy']);
    expect([review.date, review.goesTo]).toEqual(['July 4, 2019', 'photos']);
    expect(reviewSchema.safeParse(review).success).toBe(true);
  });

  it('starts photos of him with his own entry in the tree', () => {
    const review = toReview({ ...sent, about: 'memorial', photos: [{ takenAt: null }, { takenAt: new Date() }] });
    expect(review).toMatchObject({ goesTo: 'memorial', date: '', people: [{ personId: 'richard-sr' }] });
    expect(toReview({ ...sent, about: 'memorial', memory: 'x' }).people).toEqual([]);
  });
});
