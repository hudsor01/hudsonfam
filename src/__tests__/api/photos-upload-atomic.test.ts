import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const { getSessionMock, processImageMock, deleteImageFilesMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  processImageMock: vi.fn(),
  deleteImageFilesMock: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  auth: { api: { getSession: getSessionMock } },
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('@/lib/images', () => ({
  processImage: processImageMock,
  deleteImageFiles: deleteImageFilesMock,
}));

import '../mocks/prisma';
import { prismaMock, passthroughTransaction } from '../mocks/prisma';
import { POST } from '@/app/api/photos/route';
import { UPLOAD_COPY } from '@/lib/upload-constants';

const META = {
  originalPath: 'originals/unassigned/p.webp',
  thumbnailPath: 'derived/p-thumbnail.webp',
  mediumPath: 'derived/p-medium.webp',
  width: 10,
  height: 10,
};

function request(collectionId?: string): NextRequest {
  const fd = new FormData();
  fd.set('file', new File([new Uint8Array([0xff, 0xd8, 0xff])], 'a.jpg', { type: 'image/jpeg' }));
  if (collectionId) fd.set('collectionId', collectionId);
  return { headers: new Headers(), formData: async () => fd } as unknown as NextRequest;
}

function decodeError(reason: 'decode' | 'pixel_limit') {
  return Object.assign(new Error('x'), { name: 'ImageDecodeError', reason });
}

describe('POST /api/photos atomicity (UPL-05)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    getSessionMock.mockReset();
    getSessionMock.mockResolvedValue({
      user: { id: 'owner-1', role: 'owner', banned: false },
      session: { id: 'sess-1' },
    });
    processImageMock.mockReset();
    processImageMock.mockResolvedValue(META);
    deleteImageFilesMock.mockReset();
    deleteImageFilesMock.mockResolvedValue(undefined);
    prismaMock.collection.findUnique.mockReset();
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'album-1',
      kind: 'album',
      slug: 'trip',
      createdById: null,
    });
    prismaMock.$transaction.mockReset();
    passthroughTransaction();
    prismaMock.$queryRaw.mockReset();
    prismaMock.$queryRaw.mockResolvedValue([]);
    prismaMock.collectionPhoto.count.mockReset();
    // Members at 0, 1 and 3 after a removal: max is 3, the count would be 3.
    prismaMock.collectionPhoto.aggregate.mockReset();
    prismaMock.collectionPhoto.aggregate.mockResolvedValue({ _max: { sortOrder: 3 } });
    prismaMock.collectionPhoto.create.mockReset();
    prismaMock.photo.count.mockReset();
    prismaMock.photo.count.mockResolvedValue(0);
    prismaMock.photo.create.mockReset();
    prismaMock.photo.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      ...data,
      createdAt: new Date('2026-12-07T00:00:00Z'),
    }));
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it('nests the collection link at max(sortOrder)+1 in one photo.create (members 0, 1, 3 -> 4)', async () => {
    const res = await POST(request('album-1'));
    expect(res.status).toBe(201);
    expect(prismaMock.photo.create).toHaveBeenCalledTimes(1);
    expect(prismaMock.photo.create.mock.calls[0][0].data.collections).toEqual({
      create: { collectionId: 'album-1', sortOrder: 4 },
    });
    expect(prismaMock.collectionPhoto.aggregate).toHaveBeenCalledWith({
      where: { collectionId: 'album-1' },
      _max: { sortOrder: true },
    });
    expect(prismaMock.collectionPhoto.count).not.toHaveBeenCalled();
    expect(prismaMock.collectionPhoto.create).not.toHaveBeenCalled();
  });

  it('starts an empty collection at sortOrder 0', async () => {
    prismaMock.collectionPhoto.aggregate.mockResolvedValue({ _max: { sortOrder: null } });
    const res = await POST(request('album-1'));
    expect(res.status).toBe(201);
    expect(prismaMock.photo.create.mock.calls[0][0].data.collections).toEqual({
      create: { collectionId: 'album-1', sortOrder: 0 },
    });
  });

  it('locks the Collection row (FOR UPDATE, bound id) inside the create transaction, before the sortOrder read', async () => {
    const res = await POST(request('album-1'));
    expect(res.status).toBe(201);
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.$transaction.mock.calls[0][0]).toBeTypeOf('function');
    expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
    const [strings, ...values] = prismaMock.$queryRaw.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
    const sql = strings.join('?');
    expect(sql).toContain('FOR UPDATE');
    expect(sql).toContain('"Collection"');
    expect(values).toEqual(['album-1']);
    const [lock] = prismaMock.$queryRaw.mock.invocationCallOrder;
    const [read] = prismaMock.collectionPhoto.aggregate.mock.invocationCallOrder;
    const [create] = prismaMock.photo.create.mock.invocationCallOrder;
    expect(lock).toBeLessThan(read);
    expect(read).toBeLessThan(create);
  });

  it('omits collections, the lock and the sortOrder read without a collectionId', async () => {
    const res = await POST(request());
    expect(res.status).toBe(201);
    expect('collections' in prismaMock.photo.create.mock.calls[0][0].data).toBe(false);
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
    expect(prismaMock.collectionPhoto.aggregate).not.toHaveBeenCalled();
  });

  it('deletes R2 objects and returns 500 when the DB write fails', async () => {
    prismaMock.photo.create.mockRejectedValue(new Error('db down'));
    const res = await POST(request());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.server });
    const photoId = processImageMock.mock.calls[0][1];
    expect(deleteImageFilesMock).toHaveBeenCalledTimes(1);
    expect(deleteImageFilesMock).toHaveBeenCalledWith(photoId, `originals/unassigned/p.webp`);
  });

  it.each([
    ['the Collection row lock', () => prismaMock.$queryRaw.mockRejectedValue(new Error('lock timeout'))],
    ['the sortOrder read', () => prismaMock.collectionPhoto.aggregate.mockRejectedValue(new Error('pool timeout'))],
  ])('deletes R2 objects and returns 500 when %s fails', async (_label, fail) => {
    fail();
    const res = await POST(request('album-1'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.server });
    expect(prismaMock.photo.create).not.toHaveBeenCalled();
    const photoId = processImageMock.mock.calls[0][1];
    expect(deleteImageFilesMock).toHaveBeenCalledTimes(1);
    expect(deleteImageFilesMock).toHaveBeenCalledWith(photoId, META.originalPath);
  });

  it('reads sortOrder after processImage, inside the locked create transaction', async () => {
    const order: string[] = [];
    processImageMock.mockImplementation(async () => {
      order.push('processImage');
      return META;
    });
    prismaMock.$queryRaw.mockImplementation(async () => {
      order.push('lock');
      return [];
    });
    prismaMock.collectionPhoto.aggregate.mockImplementation(async () => {
      order.push('aggregate');
      return { _max: { sortOrder: 3 } };
    });
    prismaMock.photo.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
      order.push('create');
      return { ...data, createdAt: new Date('2026-12-07T00:00:00Z') };
    });
    const res = await POST(request('album-1'));
    expect(res.status).toBe(201);
    expect(order).toEqual(['processImage', 'lock', 'aggregate', 'create']);
  });

  it('still returns 500 and logs orphan keys when the compensating delete fails', async () => {
    prismaMock.photo.create.mockRejectedValue(new Error('db down'));
    deleteImageFilesMock.mockRejectedValue(new Error('r2 down'));
    const res = await POST(request());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.server });
    const orphanLog = errorSpy.mock.calls.find(
      (c: unknown[]) => typeof c[0] === 'string' && c[0].includes('orphans')
    );
    expect(orphanLog).toBeDefined();
    expect((orphanLog as unknown[])[1]).toMatchObject({
      keys: [META.originalPath, META.thumbnailPath, META.mediumPath],
    });
  });

  it('logs error name/message summaries, never raw error objects (IN-06)', async () => {
    const prismaErr = Object.assign(new Error('x'.repeat(500)), {
      name: 'PrismaClientKnownRequestError',
      code: 'P2002',
      meta: { title: 'private title' },
    });
    prismaMock.photo.create.mockRejectedValue(prismaErr);
    deleteImageFilesMock.mockRejectedValue(new Error('r2 down'));
    await POST(request());
    expect(errorSpy).toHaveBeenCalled();
    for (const call of errorSpy.mock.calls as unknown[][]) {
      for (const arg of call) {
        expect(arg).not.toBeInstanceOf(Error);
        expect(JSON.stringify(arg)).not.toContain('private title');
      }
    }
    const saveLog = (errorSpy.mock.calls as unknown[][]).find(
      (c) => typeof c[0] === 'string' && c[0].startsWith('Photo save failed')
    );
    const summary = (saveLog?.[1] as { error: { name: string; code: string; message: string } }).error;
    expect(summary).toMatchObject({ name: 'PrismaClientKnownRequestError', code: 'P2002' });
    expect(summary.message.length).toBeLessThanOrEqual(203);
  });

  it('maps a decode failure to 400 unreadable', async () => {
    processImageMock.mockRejectedValue(decodeError('decode'));
    const res = await POST(request());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.unreadable });
    expect(prismaMock.photo.create).not.toHaveBeenCalled();
  });

  it('maps a pixel_limit failure to 413 too large', async () => {
    processImageMock.mockRejectedValue(decodeError('pixel_limit'));
    const res = await POST(request());
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.tooLarge });
    expect(prismaMock.photo.create).not.toHaveBeenCalled();
  });

  it('maps any other processing failure to 500 server copy', async () => {
    processImageMock.mockRejectedValue(new Error('boom'));
    const res = await POST(request());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.server });
    expect(prismaMock.photo.create).not.toHaveBeenCalled();
  });
});
