import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const { getSessionMock, processImageMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  processImageMock: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  auth: { api: { getSession: getSessionMock } },
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('@/lib/images', () => ({
  processImage: processImageMock,
  deleteImageFiles: vi.fn().mockResolvedValue(undefined),
}));

// The attempt counter is covered in upload-limits.test.ts.
vi.mock('@/lib/window-counter', () => ({
  bumpWindowCounter: vi.fn(async () => 1),
}));

vi.mock('@/lib/owner-notice', () => ({ tellOwner: vi.fn() }));

import '../mocks/prisma';
import { prismaMock, passthroughTransaction } from '../mocks/prisma';
import { POST } from '@/app/api/photos/route';
import { UPLOAD_COPY, MAX_FILE_SIZE } from '@/lib/upload-constants';
import { PERMISSION_DENIED_MESSAGE } from '@/lib/action-result';
import { FEATURED_SLUG, FEATURED_MAX, FEATURED_FULL_MESSAGE } from '@/lib/featured';

const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const GIF = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61];
const WEBP = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];
const HEIC = [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63];

type Opts = {
  bytes?: Uint8Array | number[];
  name?: string;
  type?: string;
  collectionId?: string;
  takenAt?: string;
  headers?: Record<string, string>;
  extra?: Record<string, string | File>;
};

function makeRequest(o: Opts = {}) {
  const fd = new FormData();
  const bytes = o.bytes instanceof Uint8Array ? o.bytes : new Uint8Array(o.bytes ?? JPEG);
  fd.set('file', new File([bytes as BlobPart], o.name ?? 'a.jpg', { type: o.type ?? 'image/jpeg' }));
  if (o.collectionId) fd.set('collectionId', o.collectionId);
  if (o.takenAt !== undefined) fd.set('takenAt', o.takenAt);
  for (const [k, v] of Object.entries(o.extra ?? {})) fd.set(k, v);
  const formData = vi.fn(async () => fd);
  const req = {
    headers: new Headers(o.headers),
    formData,
  } as unknown as NextRequest;
  return { req, formData };
}

const owner = { user: { id: 'owner-1', role: 'owner', banned: false }, session: { id: 's' } };
const member = { user: { id: 'member-1', role: 'member', banned: false }, session: { id: 's' } };

describe('POST /api/photos validation (UPL-01, UPL-02, UPL-04)', () => {
  beforeEach(() => {
    getSessionMock.mockReset();
    getSessionMock.mockResolvedValue(member);
    processImageMock.mockReset();
    processImageMock.mockResolvedValue({
      originalPath: 'originals/unassigned/p.webp',
      thumbnailPath: 'derived/p-thumbnail.webp',
      width: 10,
      height: 10,
      takenAt: new Date('1999-01-01T00:00:00Z'),
    });
    // The photo create runs inside an interactive $transaction (DATA-01).
    prismaMock.$transaction.mockReset();
    passthroughTransaction();
    prismaMock.collection.findUnique.mockReset();
    prismaMock.collectionPhoto.count.mockReset();
    prismaMock.photo.count.mockReset();
    prismaMock.photo.count.mockResolvedValue(0);
    prismaMock.photo.create.mockReset();
    prismaMock.photo.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      ...data,
      createdAt: new Date('2026-12-07T00:00:00Z'),
    }));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('413 on oversized Content-Length before formData is read', async () => {
    const { req, formData } = makeRequest({ headers: { 'content-length': '5000000' } });
    const res = await POST(req);
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.tooLarge });
    expect(formData).not.toHaveBeenCalled();
    expect(processImageMock).not.toHaveBeenCalled();
  });

  it('413 when the file exceeds MAX_FILE_SIZE', async () => {
    const big = new Uint8Array(MAX_FILE_SIZE + 1);
    big.set(JPEG);
    const { req } = makeRequest({ bytes: big });
    const res = await POST(req);
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.tooLarge });
    expect(processImageMock).not.toHaveBeenCalled();
  });

  describe('413 file.size check runs after the collection checks (41 D-19)', () => {
    function oversized(collectionId: string) {
      const big = new Uint8Array(MAX_FILE_SIZE + 1);
      big.set(JPEG);
      return makeRequest({ bytes: big, collectionId }).req;
    }

    it('404 for an oversized file to a missing collection', async () => {
      getSessionMock.mockResolvedValue(owner);
      prismaMock.collection.findUnique.mockResolvedValue(null);
      const res = await POST(oversized('nope'));
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'Collection not found' });
    });

    it('403 for an oversized file to a collection the member cannot change', async () => {
      prismaMock.collection.findUnique.mockResolvedValue({
        id: 'album-9',
        kind: 'album',
        slug: 'theirs',
        createdById: 'someone-else',
      });
      const res = await POST(oversized('album-9'));
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: PERMISSION_DENIED_MESSAGE });
    });

    it('409 for an oversized file to a full Featured', async () => {
      getSessionMock.mockResolvedValue({
        user: { id: 'owner-1', role: 'owner', banned: false },
        session: { id: 's' },
      });
      prismaMock.collection.findUnique.mockResolvedValue({
        id: 'featured-1',
        kind: 'surface',
        slug: FEATURED_SLUG,
        createdById: null,
      });
      prismaMock.collectionPhoto.count.mockResolvedValue(FEATURED_MAX);
      const res = await POST(oversized('featured-1'));
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: FEATURED_FULL_MESSAGE });
    });

    it('413 for an oversized file to an allowed collection, before the limit check', async () => {
      getSessionMock.mockResolvedValue(owner);
      prismaMock.collection.findUnique.mockResolvedValue({
        id: 'album-1',
        kind: 'album',
        slug: 'mine',
        createdById: 'member-1',
      });
      prismaMock.collectionPhoto.count.mockResolvedValue(0);
      const res = await POST(oversized('album-1'));
      expect(res.status).toBe(413);
      expect(await res.json()).toEqual({ error: UPLOAD_COPY.tooLarge });
      expect(prismaMock.photo.count).not.toHaveBeenCalled();
      expect(processImageMock).not.toHaveBeenCalled();
    });

    it('header-only Content-Length precheck still precedes the collection checks', async () => {
      prismaMock.collection.findUnique.mockResolvedValue(null);
      const { req } = makeRequest({
        collectionId: 'nope',
        headers: { 'content-length': '5000000' },
      });
      const res = await POST(req);
      expect(res.status).toBe(413);
      expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
    });
  });

  it('400 unreadable for HEIC bytes even with image/heic type', async () => {
    const { req } = makeRequest({ bytes: HEIC, name: 'a.heic', type: 'image/heic' });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.unreadable });
    expect(processImageMock).not.toHaveBeenCalled();
  });

  it('400 unreadable for text renamed to .jpg', async () => {
    const { req } = makeRequest({ bytes: new TextEncoder().encode('hello world') });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.unreadable });
    expect(processImageMock).not.toHaveBeenCalled();
  });

  it('400 unreadable for SVG', async () => {
    const { req } = makeRequest({
      bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
      name: 'a.svg',
      type: 'image/svg+xml',
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: UPLOAD_COPY.unreadable });
    expect(processImageMock).not.toHaveBeenCalled();
  });

  it.each([
    ['PNG', PNG],
    ['GIF', GIF],
    ['WebP', WEBP],
  ])('accepts %s magic bytes with an empty declared type', async (_n, bytes) => {
    const { req } = makeRequest({ bytes, type: '' });
    const res = await POST(req);
    expect(res.status).toBe(201);
    expect(processImageMock).toHaveBeenCalledTimes(1);
  });

  it('404 for a missing collection before sniffing HEIC bytes', async () => {
    getSessionMock.mockResolvedValue(owner);
    prismaMock.collection.findUnique.mockResolvedValue(null);
    const { req } = makeRequest({ bytes: HEIC, type: 'image/heic', collectionId: 'nope' });
    const res = await POST(req);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Collection not found' });
  });

  describe('text field validation (AUTHZ-07)', () => {
    const aFile = () => new File(['x'], 'x.txt', { type: 'text/plain' });
    it.each([
      ['File in title', { title: aFile() }],
      ['File in collectionId', { collectionId: aFile() }],
      ['File in caption', { caption: aFile() }],
      ['File in takenAt', { takenAt: aFile() }],
      ['256-char title', { title: 'a'.repeat(256) }],
      ['1001-char caption', { caption: 'a'.repeat(1001) }],
      ["published 'yes'", { published: 'yes' }],
      ['33-char takenAt', { takenAt: '2'.repeat(33) }],
    ])('400 invalid_fields for %s', async (_n, extra) => {
      const { req } = makeRequest({ extra });
      const res = await POST(req);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: UPLOAD_COPY.invalidFields, code: 'invalid_fields' });
      expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
      expect(processImageMock).not.toHaveBeenCalled();
      expect(prismaMock.photo.create).not.toHaveBeenCalled();
    });

    it('empty collectionId behaves as no collection', async () => {
      const { req } = makeRequest({ extra: { collectionId: '' } });
      const res = await POST(req);
      expect(res.status).toBe(201);
      expect(prismaMock.collection.findUnique).not.toHaveBeenCalled();
    });

    it('missing file still 400 No file provided', async () => {
      const { req } = makeRequest();
      const fd = await req.formData();
      fd.delete('file');
      const res = await POST(req);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'No file provided' });
    });

    it('unauthenticated is 401 before any parse', async () => {
      getSessionMock.mockResolvedValue(null);
      const { req, formData } = makeRequest();
      const res = await POST(req);
      expect(res.status).toBe(401);
      expect(formData).not.toHaveBeenCalled();
    });
  });

  it('400 Invalid form data when the body cannot be parsed', async () => {
    const req = {
      headers: new Headers(),
      formData: vi.fn(async () => {
        throw new TypeError('bad body');
      }),
    } as unknown as NextRequest;
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid form data' });
    expect(processImageMock).not.toHaveBeenCalled();
  });

  it('accepts JPEG bytes declared as image/heic (bytes decide, not the declared type)', async () => {
    const { req } = makeRequest({ bytes: JPEG, name: 'a.heic', type: 'image/heic' });
    const res = await POST(req);
    expect(res.status).toBe(201);
    expect(processImageMock).toHaveBeenCalledTimes(1);
  });

  it('201 body has exactly the public keys and no storage keys or user ids', async () => {
    const { req } = makeRequest();
    const res = await POST(req);
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(Object.keys(json).sort()).toEqual(
      [
        'id', 'title', 'caption', 'published', 'width', 'height', 'takenAt',
        'thumbnailUrl', 'mediumUrl', 'originalUrl', 'createdAt',
      ].sort()
    );
    expect(json.thumbnailUrl).toBe(`/api/images/${json.id}?size=thumbnail`);
    expect(json.mediumUrl).toBe(`/api/images/${json.id}?size=medium`);
    expect(json.originalUrl).toBe(`/api/images/${json.id}?size=original`);
    for (const k of ['originalPath', 'thumbnailPath', 'uploadedById']) {
      expect(json).not.toHaveProperty(k);
    }
  });

  it('stores the validated takenAt as a UTC-labelled Date', async () => {
    const { req } = makeRequest({ takenAt: '2024-07-04T09:15:30' });
    await POST(req);
    const data = prismaMock.photo.create.mock.calls[0][0].data;
    expect(data.takenAt).toEqual(new Date('2024-07-04T09:15:30Z'));
  });

  it('stores null for garbage takenAt', async () => {
    const { req } = makeRequest({ takenAt: 'garbage' });
    await POST(req);
    expect(prismaMock.photo.create.mock.calls[0][0].data.takenAt).toBeNull();
  });

  it('stores null when takenAt is absent (ignores server-side metadata)', async () => {
    const { req } = makeRequest();
    await POST(req);
    expect(prismaMock.photo.create.mock.calls[0][0].data.takenAt).toBeNull();
  });

  it('stores null for a takenAt two days in the future', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-11T12:00:00Z') });
    const { req } = makeRequest({ takenAt: '2026-12-13T12:00:00' });
    await POST(req);
    expect(prismaMock.photo.create.mock.calls[0][0].data.takenAt).toBeNull();
  });
});
