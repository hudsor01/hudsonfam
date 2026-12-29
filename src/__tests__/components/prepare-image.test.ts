import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { UPLOAD_COPY } from '@/lib/upload-constants';
const exifrParse = vi.hoisted(() => vi.fn());
vi.mock('exifr/dist/lite.esm.mjs', () => ({ default: { parse: exifrParse } }));

const heicTo = vi.hoisted(() => vi.fn());
// The /csp build: the default one needs eval, which the site's policy blocks.
vi.mock('heic-to/csp', () => ({ heicTo }));

import {
  prepareFile,
  PrepareError,
  TARGET_BYTES,
  computeTargetSize,
  isHeicBrand,
  isHeicLike,
  HEAD_BYTES,
  classifyResponse,
  reasonCopy,
  type FailReason,
} from '@/app/(dashboard)/dashboard/photos/upload/prepare-image';

// ISO-BMFF ftyp box: size, 'ftyp', major brand, minor version, compatible brands.
function ftyp(major: string, compatible: string[] = []): Uint8Array {
  const size = 16 + compatible.length * 4;
  const bytes = new Uint8Array(size);
  new DataView(bytes.buffer).setUint32(0, size);
  const text = 'ftyp' + major + '\0\0\0\0' + compatible.join('');
  for (let i = 0; i < text.length; i++) bytes[4 + i] = text.charCodeAt(i);
  return bytes;
}
const head = (brand: string) => ftyp(brand);
// Typical iPhone HEIC head: major heic, compatible mif1 + heic.
const iphoneHeic = ftyp('heic', ['mif1', 'heic']);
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
  it.each(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs'])('accepts major brand %s', (b) => {
    expect(isHeicBrand(head(b))).toBe(true);
  });
  it.each(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs'])(
    'accepts %s as a compatible brand',
    (b) => {
      expect(isHeicBrand(ftyp('isom', ['mif1', b]))).toBe(true);
    },
  );
  it('accepts a typical iPhone head and reads within HEAD_BYTES', () => {
    expect(isHeicBrand(iphoneHeic)).toBe(true);
    expect(HEAD_BYTES).toBe(32);
  });
  it.each(['mif1', 'msf1'])('accepts generic %s when no avif brand is present', (b) => {
    expect(isHeicBrand(head(b))).toBe(true);
    expect(isHeicBrand(ftyp(b, ['miaf']))).toBe(true);
  });
  it.each([
    ['mif1', ['avif']],
    ['mif1', ['mif1', 'miaf', 'avif']],
    ['msf1', ['avis']],
    ['avif', ['mif1', 'miaf']],
  ])('rejects AVIF that uses %s with %j', (major, compatible) => {
    expect(isHeicBrand(ftyp(major, compatible))).toBe(false);
  });
  it('ignores brands past the ftyp box size', () => {
    const bytes = new Uint8Array(32);
    bytes.set(ftyp('isom'));
    bytes.set(new TextEncoder().encode('heic'), 16);
    expect(isHeicBrand(bytes)).toBe(false);
  });
  it('rejects avif, jpeg, png and short arrays', () => {
    expect(isHeicBrand(head('avif'))).toBe(false);
    expect(isHeicBrand(jpegHead)).toBe(false);
    expect(isHeicBrand(pngHead)).toBe(false);
    expect(isHeicBrand(new Uint8Array(5))).toBe(false);
  });
});

describe('isHeicLike (pick-time preview hint only)', () => {
  it('detects by extension', () => {
    expect(isHeicLike({ name: 'IMG_1.HEIC', type: '' })).toBe(true);
    expect(isHeicLike({ name: 'IMG_1.heif', type: '' })).toBe(true);
  });
  it('detects by MIME', () => {
    expect(isHeicLike({ name: 'a.jpg', type: 'image/heif' })).toBe(true);
    expect(isHeicLike({ name: 'a.jpg', type: 'image/heic' })).toBe(true);
  });
  it('rejects a real jpeg', () => {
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

  it('400 with code invalid_fields -> invalid_fields', async () => {
    expect(
      await classifyResponse(json({ error: UPLOAD_COPY.invalidFields, code: 'invalid_fields' }, 400)),
    ).toEqual({ ok: false, reason: 'invalid_fields' });
  });

  it('400 non-JSON -> unreadable', async () => {
    const res = new Response('bad', { status: 400, headers: { 'content-type': 'text/plain' } });
    expect(await classifyResponse(res)).toEqual({ ok: false, reason: 'unreadable' });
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
    ['invalid_fields', UPLOAD_COPY.invalidFields],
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


// ---- prepareFile (browser APIs stubbed) -----------------------------------------

describe('prepareFile', () => {
  const MB = 1024 * 1024;
  let sizes: number[];
  let qualities: number[];
  let closeSpy: ReturnType<typeof vi.fn>;
  let order: string[];
  let canvasInstances: { width: number; height: number }[];
  let draws: { width: number; height: number; smoothing: boolean; quality: string }[];

  class FakeCanvas {
    width: number;
    height: number;
    constructor(w: number, h: number) {
      this.width = w;
      this.height = h;
      canvasInstances.push(this);
    }
    // A fresh context per call models the state reset a canvas resize causes:
    // smoothing starts off and "low" until the code sets it again.
    getContext() {
      const ctx = {
        fillStyle: '',
        imageSmoothingEnabled: false,
        imageSmoothingQuality: 'low',
        fillRect: vi.fn(),
        drawImage: vi.fn((_src: unknown, _x: number, _y: number, width: number, height: number) => {
          draws.push({
            width,
            height,
            smoothing: ctx.imageSmoothingEnabled,
            quality: ctx.imageSmoothingQuality,
          });
        }),
      };
      return ctx;
    }
    async convertToBlob({ quality }: { type: string; quality: number }) {
      qualities.push(quality);
      const size = sizes.length > 1 ? sizes.shift()! : sizes[0];
      return new Blob([new Uint8Array(size)], { type: 'image/jpeg' });
    }
  }

  function makeFile(name: string, type: string, headBytes?: Uint8Array) {
    const f = new File([(headBytes ?? jpegHead) as BlobPart, new Uint8Array(32)], name, { type });
    return f;
  }

  beforeEach(() => {
    sizes = [1000];
    qualities = [];
    order = [];
    canvasInstances = [];
    draws = [];
    closeSpy = vi.fn();
    exifrParse.mockReset().mockImplementation(async () => {
      order.push('exifr');
      return { DateTimeOriginal: '2024:07:04 09:15:30' };
    });
    heicTo.mockReset();
    vi.stubGlobal('OffscreenCanvas', FakeCanvas);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        order.push('decode');
        return { width: 4000, height: 3000, close: closeSpy };
      }),
    );
  });
  const realCreateObjectURL = URL.createObjectURL;
  const realRevokeObjectURL = URL.revokeObjectURL;
  afterEach(() => {
    vi.unstubAllGlobals();
    // Restore the URL statics a test may have replaced (IN-10).
    URL.createObjectURL = realCreateObjectURL;
    URL.revokeObjectURL = realRevokeObjectURL;
  });

  it('reads EXIF from the original file first with reviveValues:false', async () => {
    const file = makeFile('IMG_0001.JPG', 'image/jpeg');
    const out = await prepareFile(file);
    expect(out.takenAt).toBe('2024-07-04T09:15:30');
    expect(exifrParse).toHaveBeenCalledWith(file, {
      exif: { pick: ['DateTimeOriginal'] },
      gps: false,
      interop: false,
      ifd1: false,
      reviveValues: false,
    });
    expect(order).toEqual(['exifr', 'decode']);
  });

  it('continues with null takenAt when exifr throws', async () => {
    exifrParse.mockRejectedValueOnce(new Error('bad exif'));
    const out = await prepareFile(makeFile('a.jpg', 'image/jpeg'));
    expect(out.takenAt).toBeNull();
    expect(out.blob.type).toBe('image/jpeg');
  });

  it('decodes with from-image orientation, sizes the canvas and names the file .jpg', async () => {
    const file = makeFile('IMG_0001.JPG', 'image/jpeg');
    const out = await prepareFile(file);
    expect(createImageBitmap).toHaveBeenCalledWith(file, { imageOrientation: 'from-image' });
    expect(canvasInstances[0]).toBeDefined();
    expect(out.fileName).toBe('IMG_0001.jpg');
    expect(out.blob.type).toBe('image/jpeg');
    expect(closeSpy).toHaveBeenCalled();
  });

  it('steps quality 0.9 -> 0.8 -> 0.7 until under target', async () => {
    sizes = [5 * MB, 4 * MB, 3 * MB];
    const out = await prepareFile(makeFile('a.jpg', 'image/jpeg'));
    expect(qualities).toEqual([0.9, 0.8, 0.7]);
    expect(out.blob.size).toBe(3 * MB);
    expect(out.blob.size).toBeLessThanOrEqual(TARGET_BYTES);
  });

  it('draws with high-quality smoothing on every resize pass (WR-02)', async () => {
    sizes = [5 * MB, 5 * MB, 5 * MB, 1000];
    await prepareFile(makeFile('a.jpg', 'image/jpeg'));
    expect(draws).toEqual([
      { width: 2400, height: 1800, smoothing: true, quality: 'high' },
      { width: 2040, height: 1530, smoothing: true, quality: 'high' },
    ]);
  });

  it('rejects too_large when it never fits above the minimum edge', async () => {
    sizes = [5 * MB];
    await expect(prepareFile(makeFile('a.jpg', 'image/jpeg'))).rejects.toMatchObject({
      name: 'PrepareError',
      reason: 'too_large',
    });
    expect(closeSpy).toHaveBeenCalled();
  });

  describe('HEIC routing (WR-03)', () => {
    // Fresh module per test so the once-per-session converter flag never leaks
    // between tests (IN-10).
    async function freshModule() {
      vi.resetModules();
      return import('@/app/(dashboard)/dashboard/photos/upload/prepare-image');
    }
    function rejectNativeDecode() {
      vi.stubGlobal(
        'createImageBitmap',
        vi.fn(async () => {
          order.push('decode');
          throw new DOMException('unsupported', 'InvalidStateError');
        }),
      );
    }

    it('decodes HEIC natively first (Safari) without loading the converter or captions', async () => {
      const mod = await freshModule();
      const onConverterLoading = vi.fn();
      const onConverting = vi.fn();
      const file = makeFile('IMG_1.HEIC', 'image/heic', iphoneHeic);
      const out = await mod.prepareFile(file, { onConverterLoading, onConverting });
      expect(createImageBitmap).toHaveBeenCalledWith(file, { imageOrientation: 'from-image' });
      expect(heicTo).not.toHaveBeenCalled();
      expect(onConverterLoading).not.toHaveBeenCalled();
      expect(onConverting).not.toHaveBeenCalled();
      expect(out.fileName).toBe('IMG_1.jpg');
    });

    it('falls back to the converter when native decode fails, reporting hooks once per load', async () => {
      const mod = await freshModule();
      rejectNativeDecode();
      const onConverterLoading = vi.fn();
      const onConverting = vi.fn();
      heicTo.mockImplementation(async () => ({ width: 3000, height: 2000, close: closeSpy }));
      const file = makeFile('x.jpg', '', iphoneHeic);
      await mod.prepareFile(file, { onConverterLoading, onConverting });
      expect(createImageBitmap).toHaveBeenCalledTimes(1);
      expect(heicTo).toHaveBeenCalledWith({ blob: file, type: 'bitmap' });
      expect(onConverterLoading).toHaveBeenCalledTimes(1);
      expect(onConverting).toHaveBeenCalledTimes(1);

      await mod.prepareFile(makeFile('y.heic', '', iphoneHeic), { onConverterLoading, onConverting });
      expect(onConverterLoading).toHaveBeenCalledTimes(1);
      expect(onConverting).toHaveBeenCalledTimes(2);
    });

    it('sends a JPEG named .heic down the normal path', async () => {
      const mod = await freshModule();
      const onConverterLoading = vi.fn();
      const onConverting = vi.fn();
      const out = await mod.prepareFile(makeFile('IMG_2.heic', 'image/heic', jpegHead), {
        onConverterLoading,
        onConverting,
      });
      expect(createImageBitmap).toHaveBeenCalledTimes(1);
      expect(heicTo).not.toHaveBeenCalled();
      expect(onConverterLoading).not.toHaveBeenCalled();
      expect(onConverting).not.toHaveBeenCalled();
      expect(out.blob.type).toBe('image/jpeg');
    });

    it('a JPEG named .heic that fails to decode is unreadable, not a HEIC failure', async () => {
      const mod = await freshModule();
      rejectNativeDecode();
      class BadImage {
        src = '';
        naturalWidth = 0;
        naturalHeight = 0;
        decode() {
          return Promise.reject(new Error('img'));
        }
      }
      vi.stubGlobal('Image', BadImage);
      const err = await mod.prepareFile(makeFile('a.heic', 'image/heic', jpegHead)).catch((e) => e);
      expect(err).toBeInstanceOf(mod.PrepareError);
      expect(err.reason).toBe('unreadable');
      expect(heicTo).not.toHaveBeenCalled();
    });

    it('sends AVIF with a generic mif1 major brand down the normal path', async () => {
      const mod = await freshModule();
      await mod.prepareFile(makeFile('a.avif', 'image/avif', ftyp('mif1', ['avif'])));
      expect(heicTo).not.toHaveBeenCalled();
    });

    it('maps a converter failure to PrepareError heic', async () => {
      const mod = await freshModule();
      rejectNativeDecode();
      heicTo.mockRejectedValue(new Error('wasm'));
      const onConverterLoading = vi.fn();
      const err = await mod
        .prepareFile(makeFile('z.heic', '', iphoneHeic), { onConverterLoading })
        .catch((e) => e);
      expect(err).toBeInstanceOf(mod.PrepareError);
      expect(err.reason).toBe('heic');
      expect(onConverterLoading).toHaveBeenCalledTimes(1);
    });
  });

  it('maps a total decode failure to PrepareError unreadable', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('nope')));
    class BadImage {
      src = '';
      naturalWidth = 0;
      naturalHeight = 0;
      decode() {
        return Promise.reject(new Error('img'));
      }
    }
    vi.stubGlobal('Image', BadImage);
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const err = await prepareFile(makeFile('a.jpg', 'image/jpeg')).catch((e) => e);
    expect(err).toBeInstanceOf(PrepareError);
    expect(err.reason).toBe('unreadable');
  });
});
