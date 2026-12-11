import { describe, it, expect } from 'vitest';
import { UPLOAD_COPY } from '@/lib/upload-constants';
import {
  computeTargetSize,
  isHeicBrand,
  isHeicLike,
  classifyResponse,
  reasonCopy,
  type FailReason,
} from '@/app/(dashboard)/dashboard/photos/upload/prepare-image';

function head(brand: string): Uint8Array {
  const bytes = new Uint8Array(16);
  const text = 'ftyp' + brand;
  for (let i = 0; i < text.length; i++) bytes[4 + i] = text.charCodeAt(i);
  return bytes;
}
const jpegHead = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1]);
const pngHead = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]);

describe('computeTargetSize', () => {
  it.each([
    [4000, 3000, 2400, 1800],
    [3000, 4000, 1800, 2400],
    [2400, 2400, 2400, 2400],
    [800, 600, 800, 600],
    [12000, 10, 2400, 2],
  ])('%i x %i -> %i x %i', (w, h, ew, eh) => {
    expect(computeTargetSize(w, h)).toEqual({ width: ew, height: eh });
  });

  it('honors a custom max edge', () => {
    expect(computeTargetSize(2000, 1000, 1000)).toEqual({ width: 1000, height: 500 });
  });
});

describe('isHeicBrand', () => {
  it.each(['heic', 'mif1', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'msf1'])('accepts %s', (b) => {
    expect(isHeicBrand(head(b))).toBe(true);
  });
  it('rejects avif, jpeg, png and short arrays', () => {
    expect(isHeicBrand(head('avif'))).toBe(false);
    expect(isHeicBrand(jpegHead)).toBe(false);
    expect(isHeicBrand(pngHead)).toBe(false);
    expect(isHeicBrand(new Uint8Array(5))).toBe(false);
  });
});

describe('isHeicLike', () => {
  it('detects by extension', () => {
    expect(isHeicLike({ name: 'IMG_1.HEIC', type: '' })).toBe(true);
    expect(isHeicLike({ name: 'IMG_1.heif', type: '' })).toBe(true);
  });
  it('detects by MIME', () => {
    expect(isHeicLike({ name: 'a.jpg', type: 'image/heif' })).toBe(true);
    expect(isHeicLike({ name: 'a.jpg', type: 'image/heic' })).toBe(true);
  });
  it('detects by brand bytes', () => {
    expect(isHeicLike({ name: 'a.jpg', type: '' }, head('heic'))).toBe(true);
  });
  it('rejects a real jpeg', () => {
    expect(isHeicLike({ name: 'a.jpg', type: 'image/jpeg' }, jpegHead)).toBe(false);
    expect(isHeicLike({ name: 'a.jpg', type: 'image/jpeg' })).toBe(false);
  });
});

describe('classifyResponse', () => {
  const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json', ...headers },
    });

  it('201 -> ok with photo', async () => {
    const out = await classifyResponse(json({ id: 'p1', thumbnailUrl: '/t/p1' }, 201));
    expect(out).toEqual({ ok: true, photo: { id: 'p1', thumbnailUrl: '/t/p1' } });
  });

  it('413 html -> too_large without parsing the body', async () => {
    const res = new Response('<html>Request Entity Too Large</html>', {
      status: 413,
      headers: { 'content-type': 'text/html' },
    });
    expect(await classifyResponse(res)).toEqual({ ok: false, reason: 'too_large' });
  });

  it('413 json -> too_large', async () => {
    expect(await classifyResponse(json({ error: 'x' }, 413))).toEqual({ ok: false, reason: 'too_large' });
  });

  it('429 daily_limit', async () => {
    expect(await classifyResponse(json({ code: 'daily_limit' }, 429))).toEqual({ ok: false, reason: 'daily_limit' });
  });

  it.each([
    ['5', 5000],
    [undefined, 60000],
    ['999', 120000],
    ['0', 1000],
  ])('429 burst_limit Retry-After %s -> %i ms', async (ra, ms) => {
    const headers: Record<string, string> = ra === undefined ? {} : { 'retry-after': ra };
    const out = await classifyResponse(json({ code: 'burst_limit' }, 429, headers));
    expect(out).toEqual({ ok: false, reason: 'burst_limit', retryAfterMs: ms });
  });

  it('429 unknown code -> server', async () => {
    expect(await classifyResponse(json({ code: 'zzz' }, 429))).toEqual({ ok: false, reason: 'server' });
  });

  it('400 -> unreadable', async () => {
    expect(await classifyResponse(json({ error: 'bad' }, 400))).toEqual({ ok: false, reason: 'unreadable' });
  });

  it.each([401, 403, 404, 409])('%i with error -> passthrough', async (status) => {
    expect(await classifyResponse(json({ error: 'Nope here' }, status))).toEqual({
      ok: false,
      reason: { passthrough: 'Nope here' },
    });
  });

  it('403 without JSON -> server', async () => {
    const res = new Response('forbidden', { status: 403, headers: { 'content-type': 'text/plain' } });
    expect(await classifyResponse(res)).toEqual({ ok: false, reason: 'server' });
  });

  it('500 html -> server', async () => {
    const res = new Response('<html>boom</html>', { status: 500, headers: { 'content-type': 'text/html' } });
    expect(await classifyResponse(res)).toEqual({ ok: false, reason: 'server' });
  });

  it('200 with invalid JSON -> server', async () => {
    const res = new Response('not json', { status: 200 });
    expect(await classifyResponse(res)).toEqual({ ok: false, reason: 'server' });
  });
});

describe('reasonCopy', () => {
  const cases: [FailReason, string][] = [
    ['too_large', UPLOAD_COPY.tooLarge],
    ['unreadable', UPLOAD_COPY.unreadable],
    ['heic', UPLOAD_COPY.heic],
    ['daily_limit', UPLOAD_COPY.dailyLimit],
    ['burst_limit', UPLOAD_COPY.burstLimit],
    ['network', UPLOAD_COPY.network],
    ['server', UPLOAD_COPY.server],
    [{ passthrough: 'Custom message' }, 'Custom message'],
  ];
  it.each(cases)('%j', (reason, copy) => {
    expect(reasonCopy(reason)).toBe(copy);
    expect(reasonCopy(reason)).not.toMatch(/^Upload failed/);
  });
});
