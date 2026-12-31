import { describe, it, expect, beforeEach, vi } from 'vitest';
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

const { tellOwner } = vi.hoisted(() => ({ tellOwner: vi.fn() }));
vi.mock('@/lib/owner-notice', () => ({ tellOwner }));

import '../mocks/prisma';
import { prismaMock, passthroughTransaction } from '../mocks/prisma';
import { POST } from '@/app/api/photos/route';
import { PERMISSION_DENIED_MESSAGE } from '@/lib/action-result';

type Role = 'owner' | 'admin' | 'member';

function session(role: Role, id = `${role}-1`, banned: boolean | null = false) {
  return { user: { id, role, banned }, session: { id: 'sess-1' } };
}

function request(collectionId?: string, published?: string): NextRequest {
  const fd = new FormData();
  fd.set('file', new File([new Uint8Array([0xff, 0xd8, 0xff])], 'a.jpg', { type: 'image/jpeg' }));
  if (collectionId) fd.set('collectionId', collectionId);
  if (published) fd.set('published', published);
  return { headers: new Headers(), formData: async () => fd } as unknown as NextRequest;
}

function album(createdById: string | null) {
  return { id: 'album-1', kind: 'album', slug: 'trip', createdById };
}

const FEATURED = { id: 'featured-1', kind: 'surface', slug: 'featured', createdById: null };
const MEMORIAL = { id: 'memorial-1', kind: 'surface', slug: 'memorial', createdById: null };

describe('POST /api/photos upload authorization (AUTHZ-04, D-06/D-07)', () => {
  beforeEach(() => {
    getSessionMock.mockReset();
    deleteImageFilesMock.mockReset();
    deleteImageFilesMock.mockResolvedValue(undefined);
    processImageMock.mockReset();
    processImageMock.mockResolvedValue({
      originalPath: 'originals/unassigned/p.webp',
      thumbnailPath: 'derived/p-thumbnail.webp',
      width: 10,
      height: 10,
      takenAt: null,
    });
    prismaMock.session.deleteMany.mockReset();
    prismaMock.session.deleteMany.mockResolvedValue({ count: 1 });
    prismaMock.$transaction.mockReset();
    passthroughTransaction();
    prismaMock.$queryRaw.mockReset();
    prismaMock.$queryRaw.mockResolvedValue([]);
    prismaMock.collectionPhoto.aggregate.mockReset();
    prismaMock.collectionPhoto.aggregate.mockResolvedValue({ _max: { sortOrder: null } });
    prismaMock.collection.findUnique.mockReset();
    prismaMock.collectionPhoto.count.mockReset();
    prismaMock.collectionPhoto.create.mockReset();
    prismaMock.photo.count.mockReset();
    prismaMock.photo.count.mockResolvedValue(0);
    prismaMock.photo.create.mockReset();
    prismaMock.photo.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      ...data,
      createdAt: new Date('2026-12-07T00:00:00Z'),
    }));
    prismaMock.collectionPhoto.create.mockResolvedValue({});
  });

  it('returns 401 when there is no session', async () => {
    getSessionMock.mockResolvedValue(null);
    const res = await POST(request());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Unauthorized' });
    expect(processImageMock).not.toHaveBeenCalled();
  });

  it('returns 403 for a banned session, revokes its sessions and never processes the image', async () => {
    getSessionMock.mockResolvedValue(session('owner', 'owner-1', true));
    const res = await POST(request());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: PERMISSION_DENIED_MESSAGE });
    expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'owner-1' } });
    expect(processImageMock).not.toHaveBeenCalled();
    expect(prismaMock.photo.create).not.toHaveBeenCalled();
  });

  it('does not revoke sessions for a non-banned uploader', async () => {
    getSessionMock.mockResolvedValue(session('member', 'member-1', null));
    const res = await POST(request());
    expect(res.status).toBe(201);
    expect(prismaMock.session.deleteMany).not.toHaveBeenCalled();
  });

  it('returns 403 when a member uploads into a surface', async () => {
    getSessionMock.mockResolvedValue(session('member'));
    prismaMock.collection.findUnique.mockResolvedValue(MEMORIAL);
    const res = await POST(request(MEMORIAL.id));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: PERMISSION_DENIED_MESSAGE });
    expect(processImageMock).not.toHaveBeenCalled();
  });

  it('returns 403 when an admin uploads into a surface', async () => {
    getSessionMock.mockResolvedValue(session('admin'));
    prismaMock.collection.findUnique.mockResolvedValue(FEATURED);
    const res = await POST(request(FEATURED.id));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: PERMISSION_DENIED_MESSAGE });
    expect(processImageMock).not.toHaveBeenCalled();
  });

  it('returns 409 when the owner uploads into a full Featured (9 photos)', async () => {
    getSessionMock.mockResolvedValue(session('owner'));
    prismaMock.collection.findUnique.mockResolvedValue(FEATURED);
    prismaMock.collectionPhoto.count.mockResolvedValue(9);
    const res = await POST(request(FEATURED.id));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Featured is full (9 photos max).' });
    // D-21: the cap counts only members that are not in the Trash.
    expect(prismaMock.collectionPhoto.count).toHaveBeenCalledWith({
      where: { collectionId: FEATURED.id, photo: { deletedAt: null } },
    });
    expect(processImageMock).not.toHaveBeenCalled();
    expect(prismaMock.photo.create).not.toHaveBeenCalled();
  });

  it('D-21: accepts an owner upload into Featured with 9 rows of which 1 is trashed', async () => {
    getSessionMock.mockResolvedValue(session('owner'));
    prismaMock.collection.findUnique.mockResolvedValue(FEATURED);
    prismaMock.collectionPhoto.count.mockImplementation(
      async (args: { where: { photo?: { deletedAt: null } } }) =>
        args.where.photo?.deletedAt === null ? 8 : 9
    );
    // The trashed member keeps its slot: max is 8, so the new photo lands at 9.
    prismaMock.collectionPhoto.aggregate.mockResolvedValue({ _max: { sortOrder: 8 } });
    const res = await POST(request(FEATURED.id));
    expect(res.status).toBe(201);
    expect(prismaMock.photo.create.mock.calls[0][0].data.collections.create).toEqual({
      collectionId: FEATURED.id,
      sortOrder: 9,
    });
  });

  it('accepts an owner upload into Featured with 8 photos', async () => {
    getSessionMock.mockResolvedValue(session('owner'));
    prismaMock.collection.findUnique.mockResolvedValue(FEATURED);
    prismaMock.collectionPhoto.count.mockResolvedValue(8);
    prismaMock.collectionPhoto.aggregate.mockResolvedValue({ _max: { sortOrder: 7 } });
    const res = await POST(request(FEATURED.id));
    expect(res.status).toBe(201);
    expect(processImageMock).toHaveBeenCalledTimes(1);
    expect(prismaMock.collectionPhoto.create).not.toHaveBeenCalled();
    expect(prismaMock.photo.create.mock.calls[0][0].data.collections.create).toEqual({
      collectionId: FEATURED.id,
      sortOrder: 8,
    });
  });

  it('puts an owner upload straight into an album, published', async () => {
    getSessionMock.mockResolvedValue(session('owner'));
    prismaMock.collection.findUnique.mockResolvedValue(album('member-1'));
    const res = await POST(request('album-1'));
    expect(res.status).toBe(201);
    expect(prismaMock.photo.create.mock.calls[0][0].data).toMatchObject({
      published: true,
      uploadedById: 'owner-1',
      collections: { create: { collectionId: 'album-1', sortOrder: 0 } },
    });
  });

  it.each<Role>(['member', 'admin'])(
    'returns 403 when a %s uploads into an album, even their own: an album is public (INVITE-01)',
    async (role) => {
      getSessionMock.mockResolvedValue(session(role));
      prismaMock.collection.findUnique.mockResolvedValue(album(`${role}-1`));
      const res = await POST(request('album-1'));
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: PERMISSION_DENIED_MESSAGE });
      expect(processImageMock).not.toHaveBeenCalled();
      expect(prismaMock.photo.create).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['owner', undefined, true],
    ['owner', 'false', false],
    ['admin', 'true', false],
    ['member', 'true', false],
    ['member', undefined, false],
  ] as const)('a %s photo sent with published=%s is published: %s (INVITE-01)', async (role, asked, published) => {
    getSessionMock.mockResolvedValue(session(role));
    const res = await POST(request(undefined, asked));
    expect(res.status).toBe(201);
    expect(prismaMock.photo.create.mock.calls[0][0].data.published).toBe(published);
    // The owner is told about everyone's photos but their own.
    expect(tellOwner).toHaveBeenCalledTimes(role === 'owner' ? 0 : 1);
  });

  it('tells the owner nothing when the photo is not saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    getSessionMock.mockResolvedValue(session('member'));
    prismaMock.photo.create.mockRejectedValue(new Error('db'));
    expect((await POST(request())).status).toBe(500);
    expect(tellOwner).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown collectionId', async () => {
    getSessionMock.mockResolvedValue(session('owner'));
    prismaMock.collection.findUnique.mockResolvedValue(null);
    const res = await POST(request('nope'));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Collection not found' });
    expect(processImageMock).not.toHaveBeenCalled();
  });

  it('loads only the field the Featured cap needs', async () => {
    getSessionMock.mockResolvedValue(session('owner'));
    prismaMock.collection.findUnique.mockResolvedValue(album(null));
    prismaMock.collectionPhoto.count.mockResolvedValue(0);
    await POST(request('album-1'));
    expect(prismaMock.collection.findUnique).toHaveBeenCalledWith({
      where: { id: 'album-1' },
      select: { slug: true },
    });
  });

  it.each<Role>(['owner', 'admin', 'member'])(
    'accepts a %s upload without a collection',
    async (role) => {
      getSessionMock.mockResolvedValue(session(role));
      const res = await POST(request());
      expect(res.status).toBe(201);
      expect(processImageMock).toHaveBeenCalledTimes(1);
      expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
      expect(prismaMock.photo.create.mock.calls[0][0].data.collections).toBeUndefined();
    }
  );
});
