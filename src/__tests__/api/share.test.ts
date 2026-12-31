// @vitest-environment node
// SHARE-02, SHARE-05: what anyone can send in, and what stops junk.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { processImage, deleteImageFiles } = vi.hoisted(() => ({ processImage: vi.fn(), deleteImageFiles: vi.fn() }));
vi.mock('@/lib/images', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/images')>()),
  processImage,
  deleteImageFiles,
}));

const { tellOwner } = vi.hoisted(() => ({ tellOwner: vi.fn() }));
vi.mock('@/lib/owner-notice', () => ({ tellOwner }));

import { passthroughTransaction, prismaMock } from '../mocks/prisma';
import { POST as sendWords } from '@/app/api/share/route';
import { POST as sendPhoto } from '@/app/api/share/photo/route';
import { ImageDecodeError } from '@/lib/images';
import { SHARE_COPY, SHARE_LIMITS, SHARED_STORE_MAX } from '@/lib/shared-items';
import { hasContact } from '@/lib/contact-details';
import { SHARED_PHOTOS_MAX, shareFormSchema } from '@/lib/shared-item';
import { UPLOAD_COPY } from '@/lib/upload-constants';

const ID = '7f1a4c1e-8a55-4c3e-9a57-2f7d3f0f6c11';
const WORDS = { id: ID, about: 'memorial', name: 'Ann', memory: 'He taught me to fish.', who: '', date: '', place: '' };
const HEADERS = { 'x-vercel-forwarded-for': '203.0.113.7' };
const SENDER = 'share|203.0.113.7|';

function words(over: object = {}, headers: Record<string, string> = {}) {
  const body = JSON.stringify({ ...WORDS, ...over });
  return sendWords(
    new NextRequest('http://localhost/api/share', {
      method: 'POST',
      body,
      headers: { 'content-type': 'application/json', 'content-length': String(body.length), ...HEADERS, ...headers },
    }),
  );
}

function photo(bytes = [0xff, 0xd8, 0xff, 0xe0], fields: Record<string, string> = { itemId: ID }, length = '1000') {
  const form = new FormData();
  form.set('file', new File([new Uint8Array(bytes)], 'a.jpg', { type: 'image/jpeg' }));
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  return sendPhoto({
    headers: new Headers({ ...HEADERS, 'content-length': length }),
    formData: async () => form,
  } as unknown as NextRequest);
}

const error = async (res: Response) => [res.status, (await res.json()).error];
/** Counter keys bumped, in order. */
const counted = () => prismaMock.$queryRaw.mock.calls.filter((c) => c.length > 3).map((c) => c[2]);
/** Makes the counter for keys starting with `key` answer `n`. */
const countIs = (key: string, n: number) =>
  prismaMock.$queryRaw.mockImplementation(async (_q: unknown, _id: string, k?: string) => [
    { count: k?.startsWith(key) ? n : 1 },
  ]);

beforeEach(() => {
  vi.resetAllMocks();
  passthroughTransaction();
  countIs('nothing', 1);
  prismaMock.sharedItem.updateMany.mockResolvedValue({ count: 0 });
  prismaMock.sharedItem.count.mockResolvedValue(1);
  prismaMock.sharedPhoto.count.mockResolvedValue(0);
  processImage.mockResolvedValue({ originalPath: 'o', thumbnailPath: 't', mediumPath: 'm', width: 4, height: 3 });
  deleteImageFiles.mockResolvedValue(undefined);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('POST /api/share', () => {
  it('saves the words as waiting, with nothing for what was left empty', async () => {
    expect((await words()).status).toBe(201);
    expect(prismaMock.sharedItem.create).toHaveBeenCalledWith({
      data: { id: ID, about: 'memorial', name: 'Ann', memory: 'He taught me to fish.', who: null, date: null, place: null },
    });
    expect(counted()).toEqual([`${SENDER}words`, 'share|all|words']);
    expect(tellOwner.mock.calls).toEqual([[{ via: 'share', send: ID }]]);
  });

  it('tells the owner nothing yet when only photos are coming', async () => {
    expect((await words({ memory: '' })).status).toBe(201);
    expect(tellOwner).not.toHaveBeenCalled();
  });

  it('never lets the sender approve it', async () => {
    await words({ approvedAt: '2026-01-01', deletedAt: null });
    expect(Object.keys(prismaMock.sharedItem.create.mock.calls[0][0].data)).not.toContain('approvedAt');
  });

  it('sending again corrects the same item, only while it waits', async () => {
    prismaMock.sharedItem.updateMany.mockResolvedValue({ count: 1 });
    expect((await words()).status).toBe(201);
    expect(prismaMock.sharedItem.create).not.toHaveBeenCalled();
    expect(prismaMock.sharedItem.updateMany.mock.calls[0][0].where).toMatchObject({ id: ID, approvedAt: null, deletedAt: null });
  });

  it('says so when the item is no longer open', async () => {
    prismaMock.sharedItem.create.mockRejectedValue({ code: 'P2002' });
    expect(await error(await words())).toEqual([409, SHARE_COPY.closed]);
  });

  it.each([
    ['no name', { name: ' ' }],
    ['a phone number', { memory: 'Call 214-555-0100' }],
    ['an email address', { name: 'ann@example.com' }],
    ['a street address', { place: '12 Oak Street, Dallas' }],
    ['a very long memory', { memory: 'x'.repeat(5001) }],
    ['an id it did not make', { id: 'abc' }],
  ])('refuses %s and saves nothing', async (_what, over) => {
    const [status, message] = await error(await words(over));
    expect([status, typeof message]).toEqual([400, 'string']);
    expect(prismaMock.sharedItem.create).not.toHaveBeenCalled();
  });

  it('takes JSON only, of a sensible size', async () => {
    expect((await words({}, { 'content-type': 'text/plain' })).status).toBe(415);
    // Counted as it arrives, whatever size it says it is.
    expect((await words({ extra: 'x'.repeat(70_000) }, { 'content-length': '10' })).status).toBe(413);
    expect(prismaMock.sharedItem.create).not.toHaveBeenCalled();
  });

  it('stops at the length limit before looking for contact details', async () => {
    const memory = 'a'.repeat(60_000);
    expect(shareFormSchema.safeParse({ about: 'family', name: 'A', memory, who: '', date: '', place: '' }).error?.issues).toHaveLength(1);
    expect(hasContact(memory)).toBe(false);
    expect(['me@example.com', 'x a.b+c@d-e.org y'].every(hasContact)).toBe(true);
  });

  it.each([
    ['one sender', SENDER, SHARE_LIMITS.words.sender],
    ['the whole site', 'share|all', SHARE_LIMITS.words.site],
  ])('stops at the daily limit for %s', async (_who, key, max) => {
    countIs(key, max);
    expect((await words()).status).toBe(201);
    prismaMock.sharedItem.create.mockClear();
    countIs(key, max + 1);
    expect(await error(await words())).toEqual([429, SHARE_COPY.limit]);
    expect(prismaMock.sharedItem.create).not.toHaveBeenCalled();
  });

  it("a sender over their limit doesn't use up everyone else's day", async () => {
    countIs(SENDER, 999);
    await words();
    expect(counted()).toEqual([`${SENDER}words`]);
  });
});

describe('POST /api/share/photo', () => {
  it('keeps the photo with its item, apart from the site photos', async () => {
    expect((await photo(undefined, { itemId: ID, takenAt: '2019-07-04T10:00:00' })).status).toBe(201);
    const { data } = prismaMock.sharedPhoto.create.mock.calls[0][0];
    expect(data).toMatchObject({ itemId: ID, originalPath: 'o', width: 4, takenAt: new Date('2019-07-04T10:00:00Z') });
    expect(processImage).toHaveBeenCalledWith(expect.anything(), data.id, 'unassigned');
    expect(prismaMock.photo.create).not.toHaveBeenCalled();
    expect(counted().every((k) => !String(k).startsWith('upload|'))).toBe(true);
    expect(tellOwner.mock.calls).toEqual([[{ via: 'share', send: ID }]]);
  });

  it('needs an open item, before any limit is counted', async () => {
    prismaMock.sharedItem.count.mockResolvedValue(0);
    expect(await error(await photo())).toEqual([409, SHARE_COPY.closed]);
    expect(counted()).toEqual([]);
    expect(processImage).not.toHaveBeenCalled();
  });

  it.each([
    ['a file that is not a photo', [1, 2, 3, 4]],
    ['a HEIC the browser did not convert', [0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]],
  ])('refuses %s', async (_what, bytes) => {
    expect(await error(await photo(bytes))).toEqual([400, UPLOAD_COPY.unreadable]);
    expect(processImage).not.toHaveBeenCalled();
  });

  it('refuses damaged and oversized photos', async () => {
    processImage.mockRejectedValueOnce(new ImageDecodeError('decode'));
    expect(await error(await photo())).toEqual([400, UPLOAD_COPY.unreadable]);
    processImage.mockRejectedValueOnce(new ImageDecodeError('pixel_limit'));
    expect(await error(await photo())).toEqual([413, UPLOAD_COPY.tooLarge]);
    expect((await photo(undefined, undefined, '99999999')).status).toBe(413);
  });

  it('stops at the daily limits and when too many photos are kept', async () => {
    countIs(SENDER, SHARE_LIMITS.photo.sender + 1);
    expect(await error(await photo())).toEqual([429, SHARE_COPY.limit]);
    countIs('nothing', 1);
    prismaMock.sharedPhoto.count.mockResolvedValue(SHARED_STORE_MAX);
    expect(await error(await photo())).toEqual([429, SHARE_COPY.full]);
    expect(processImage).not.toHaveBeenCalled();
  });

  it.each([
    ['approved or declined meanwhile', () => prismaMock.sharedItem.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0), 409],
    ['full', () => prismaMock.sharedPhoto.count.mockResolvedValueOnce(0).mockResolvedValueOnce(SHARED_PHOTOS_MAX), 409],
    ['not saved', () => prismaMock.sharedPhoto.create.mockRejectedValueOnce(new Error('db')), 500],
  ])('removes the files when the item is %s', async (_what, arrange, status) => {
    arrange();
    expect((await photo()).status).toBe(status);
    expect(deleteImageFiles).toHaveBeenCalledWith(processImage.mock.calls[0][1], 'o');
    expect(tellOwner).not.toHaveBeenCalled();
  });
});
