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
import { prismaMock } from '../mocks/prisma';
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
    prismaMock.collectionPhoto.count.mockReset();
    prismaMock.collectionPhoto.count.mockResolvedValue(4);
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

  it('nests the collection link in one photo.create', async () => {
    const res = await POST(request('album-1'));
    expect(res.status).toBe(201);
    expect(prismaMock.photo.create).toHaveBeenCalledTimes(1);
    expect(prismaMock.photo.create.mock.calls[0][0].data.collections).toEqual({
      create: { collectionId: 'album-1', sortOrder: 4 },
    });
    expect(prismaMock.collectionPhoto.create).not.toHaveBeenCalled();
  });

  it('omits collections without a collectionId', async () => {
    const res = await POST(request());
    expect(res.status).toBe(201);
    expect('collections' in prismaMock.photo.create.mock.calls[0][0].data).toBe(false);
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

  it('returns JSON 500 without touching R2 when the sortOrder count rejects', async () => {
    prismaMock.collectionPhoto.count.mockRejectedValue(new Error('pool timeout'));
    const res = await POST(request('album-1'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.server });
    expect(processImageMock).not.toHaveBeenCalled();
    expect(deleteImageFilesMock).not.toHaveBeenCalled();
    expect(prismaMock.photo.create).not.toHaveBeenCalled();
  });

  it('computes sortOrder before any R2 write', async () => {
    const order: string[] = [];
    prismaMock.collectionPhoto.count.mockImplementation(async () => {
      order.push('count');
      return 4;
    });
    processImageMock.mockImplementation(async () => {
      order.push('processImage');
      return META;
    });
    const res = await POST(request('album-1'));
    expect(res.status).toBe(201);
    expect(order).toEqual(['count', 'processImage']);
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
