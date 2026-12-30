// @vitest-environment node
// STORY-01, STORY-03, STORY-06: what the owner writes about a photo.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const updateTag = vi.fn();
vi.mock('next/cache', () => ({ updateTag: (t: string) => updateTag(t), revalidatePath: vi.fn() }));
const requireRole = vi.fn();
vi.mock('@/lib/session', () => ({ requireRole: (r: string[]) => requireRole(r) }));

import { passthroughTransaction, prismaMock } from '../mocks/prisma';
import { photoDetailsSchema, toPhotoDetails } from '@/lib/photo-details';
import { savePhotoDetails } from '@/lib/photo-details-actions';

const EMPTY = { caption: '', date: '', place: '', people: [] };
const ok = (over: object) => photoDetailsSchema.safeParse({ ...EMPTY, ...over }).success;

describe('photoDetailsSchema', () => {
  it.each(['', '1985', 'about 1985', 'Summer 1992', 'July 4, 1976', 'early 1960s'])('takes the date %j', (date) => {
    expect(ok({ date })).toBe(true);
  });

  it.each(['last summer', 'February 30, 1985', '2999'])('refuses the date %j', (date) => {
    expect(ok({ date })).toBe(false);
  });

  it('refuses contact details everywhere', () => {
    expect(ok({ caption: 'Call 214-555-0100' })).toBe(false);
    expect(ok({ place: '12 Oak Street, Dallas' })).toBe(false);
    expect(ok({ people: [{ personId: null, name: 'ann@example.com' }] })).toBe(false);
    expect(ok({ place: 'Corpus Christi, Texas' })).toBe(true);
  });

  it('refuses the same person twice, but not two people with one name', () => {
    const ann = { personId: 'ann', name: 'Ann' };
    const typed = { personId: null, name: 'Ann' };
    expect(ok({ people: [ann, ann] })).toBe(false);
    expect(ok({ people: [ann, typed, typed] })).toBe(true);
  });
});

describe('toPhotoDetails', () => {
  const row = {
    storyCaption: null, storyDate: null, storyPlace: null, takenAt: null, caption: null, captionSuggestion: null, people: [],
  };

  it("starts from the camera's date and offers the dashboard caption without filling it in", () => {
    const takenAt = new Date('2019-07-04T23:30:00Z');
    expect(toPhotoDetails({ ...row, takenAt, caption: 'mine', captionSuggestion: 'AI' })).toEqual({
      values: { ...EMPTY, date: 'July 4, 2019' },
      saved: false,
      suggestion: 'mine',
    });
    expect(ok({ date: 'July 4, 2019' })).toBe(true);
  });

  it("keeps the owner's date over the camera's", () => {
    const { values, saved } = toPhotoDetails({ ...row, takenAt: new Date('2019-07-04'), storyDate: 'about 1985' });
    expect([values.date, saved]).toEqual(['about 1985', true]);
  });
});

describe('savePhotoDetails', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    passthroughTransaction();
    requireRole.mockResolvedValue({ user: { id: 'owner-1', role: 'owner' } });
    prismaMock.photo.findFirst.mockResolvedValue({ id: 'p1', people: [{ personId: 'gone', name: 'Bob' }] });
    prismaMock.familyPerson.findMany.mockResolvedValue([{ id: 'ann', name: 'Ann Hudson' }]);
  });

  it('needs someone signed in', async () => {
    requireRole.mockRejectedValue(new Error('redirect'));
    await expect(savePhotoDetails('p1', EMPTY)).rejects.toThrow('redirect');
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  // INVITE-04
  it.each([
    ['the sender of a waiting photo', 'ann', { uploadedById: 'ann', published: false }, true],
    ['the sender once it is approved', 'ann', { uploadedById: 'ann', published: true }, false],
    ["someone else's waiting photo", 'bob', { uploadedById: 'ann', published: false }, false],
  ])('%s', async (_what, id, photo, allowed) => {
    requireRole.mockResolvedValue({ user: { id, role: 'member' } });
    prismaMock.photo.findFirst.mockResolvedValue({ id: 'p1', people: [], ...photo });
    expect(await savePhotoDetails('p1', EMPTY)).toEqual(allowed ? { ok: true } : { ok: false, error: 'PERMISSION_DENIED' });
    expect(prismaMock.photo.update).toHaveBeenCalledTimes(allowed ? 1 : 0);
  });

  it('names people from the tree, keeps someone since deleted, and stores typed names', async () => {
    const people = [
      { personId: 'ann', name: 'Wrong name' },
      { personId: 'gone', name: 'Wrong name' },
      { personId: null, name: ' A friend ' },
    ];
    expect(await savePhotoDetails('p1', { ...EMPTY, caption: ' Out fishing ', people })).toEqual({ ok: true });
    expect(prismaMock.photo.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { storyCaption: 'Out fishing', storyDate: null, storyPlace: null },
    });
    expect(prismaMock.photoPerson.createMany.mock.calls[0][0].data).toEqual([
      { photoId: 'p1', personId: 'ann', name: 'Ann Hudson', position: 0 },
      { photoId: 'p1', personId: 'gone', name: 'Bob', position: 1 },
      { photoId: 'p1', personId: null, name: 'A friend', position: 2 },
    ]);
    expect(updateTag).toHaveBeenCalledWith('public-photos');
  });

  it('writes nothing for an unknown person, a photo in the Trash or bad input', async () => {
    const stranger = { ...EMPTY, people: [{ personId: 'stranger', name: 'X' }] };
    expect(await savePhotoDetails('p1', stranger)).toEqual({ ok: false, error: 'NOT_FOUND' });
    prismaMock.photo.findFirst.mockResolvedValue(null);
    expect(await savePhotoDetails('p1', EMPTY)).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(prismaMock.photo.findFirst.mock.calls[0][0].where).toEqual({ id: 'p1', deletedAt: null });
    expect(await savePhotoDetails('p1', { ...EMPTY, date: 'someday' })).toEqual({ ok: false, error: 'INVALID_INPUT' });
    expect(prismaMock.photo.update).not.toHaveBeenCalled();
    expect(prismaMock.photoPerson.deleteMany).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it('asks to try again when the tree was saved at the same moment', async () => {
    prismaMock.$transaction.mockRejectedValue(Object.assign(new Error(), { code: 'P2034' }));
    expect(await savePhotoDetails('p1', EMPTY)).toEqual({ ok: false, error: 'CONCURRENT_CHANGE' });
  });
});
