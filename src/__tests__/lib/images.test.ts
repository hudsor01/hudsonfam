// @vitest-environment node
import { describe, it, expect, vi, beforeEach, beforeAll, afterEach } from 'vitest';
import sharp from 'sharp';

// Mock @aws-sdk/client-s3
// S3ClientMock captures constructor args so endpoint normalization tests can assert the endpoint
const mockSend = vi.fn();
let lastS3ClientConfig: { endpoint?: string } = {};
vi.mock('@aws-sdk/client-s3', () => {
  class S3ClientMock {
    send = mockSend;
    constructor(config: { endpoint?: string }) {
      lastS3ClientConfig = config;
    }
  }
  class PutObjectCommandMock {
    Bucket!: string; Key!: string; Body!: unknown; ContentType!: string;
    constructor(args: { Bucket: string; Key: string; Body: unknown; ContentType: string }) {
      Object.assign(this, args);
    }
  }
  class GetObjectCommandMock {
    Bucket!: string; Key!: string;
    constructor(args: { Bucket: string; Key: string }) {
      Object.assign(this, args);
    }
  }
  class DeleteObjectsCommandMock {
    Bucket!: string; Delete!: unknown;
    constructor(args: { Bucket: string; Delete: unknown }) {
      Object.assign(this, args);
    }
  }
  class NoSuchKeyMock extends Error { override name = 'NoSuchKey'; }
  return {
    S3Client: S3ClientMock,
    PutObjectCommand: PutObjectCommandMock,
    GetObjectCommand: GetObjectCommandMock,
    DeleteObjectsCommand: DeleteObjectsCommandMock,
    NoSuchKey: NoSuchKeyMock,
  };
});

import {
  processImage,
  buildThumbnail,
  ImageDecodeError,
  resolveImageKey,
  deleteImageFiles,
  normalizeR2Endpoint,
} from '@/lib/images';

const BG = { r: 120, g: 80, b: 200 };

async function makeJpeg(
  width: number,
  height: number,
  exif?: Record<string, Record<string, string>>,
  orientation?: number
) {
  let img = sharp({ create: { width, height, channels: 3, background: BG } }).jpeg();
  if (orientation) img = img.withMetadata({ orientation });
  if (exif) img = img.withExif(exif);
  return img.toBuffer();
}

let jpeg4000x3000: Buffer;
let jpeg3000x4000: Buffer;
let jpegOrient6: Buffer;
let jpegSmall: Buffer;
let jpegExif: Buffer;
let jpegHuge: Buffer;
let pngAlpha: Buffer;

beforeAll(async () => {
  jpeg4000x3000 = await makeJpeg(4000, 3000);
  jpeg3000x4000 = await makeJpeg(3000, 4000);
  jpegOrient6 = await makeJpeg(4000, 3000, undefined, 6);
  expect((await sharp(jpegOrient6).metadata()).orientation).toBe(6);
  jpegSmall = await makeJpeg(640, 480);
  jpegExif = await makeJpeg(800, 600, {
    IFD0: { Orientation: '1', Copyright: 'secret' },
    IFD3: { GPSLatitudeRef: 'N', GPSLongitudeRef: 'W' },
  });
  jpegHuge = await makeJpeg(7000, 6000);
  pngAlpha = await sharp({
    create: { width: 300, height: 200, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 0.5 } },
  })
    .png()
    .toBuffer();
}, 60_000);

function putCalls() {
  return mockSend.mock.calls
    .map((c) => c[0])
    .filter((cmd) => cmd.Body !== undefined) as { Key: string; Body: Buffer; ContentType: string }[];
}

async function dims(key: string) {
  const put = putCalls().find((c) => c.Key === key)!;
  const m = await sharp(put.Body).metadata();
  return { width: m.width, height: m.height, hasAlpha: m.hasAlpha, exif: m.exif };
}

describe('image utilities (R2-backed)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSend.mockResolvedValue({
      // PutObject returns empty; GetObject returns a Body stream
      Body: null,
    });
  });

  describe('processImage', () => {
    const O = 'originals/album-1/photo-123.webp';
    const M = 'derived/photo-123-medium.webp';
    const T = 'derived/photo-123-thumbnail.webp';

    it('landscape 4000x3000 -> 2400x1800 / 1200x900 / 800x600', async () => {
      const result = await processImage(jpeg4000x3000, 'photo-123', 'album-1', 'photo.jpg');
      expect(await dims(O)).toMatchObject({ width: 2400, height: 1800 });
      expect(await dims(M)).toMatchObject({ width: 1200, height: 900 });
      expect(await dims(T)).toMatchObject({ width: 800, height: 600 });
      expect(result.width).toBe(2400);
      expect(result.height).toBe(1800);
    });

    it('portrait 3000x4000 -> 1800x2400 / 1200x1600 / 800x1067', async () => {
      const result = await processImage(jpeg3000x4000, 'photo-123', 'album-1');
      expect(await dims(O)).toMatchObject({ width: 1800, height: 2400 });
      expect(await dims(M)).toMatchObject({ width: 1200, height: 1600 });
      expect(await dims(T)).toMatchObject({ width: 800, height: 1067 });
      expect(result.width).toBe(1800);
      expect(result.height).toBe(2400);
    });

    it('bakes EXIF orientation 6 into pixels (4000x3000 -> 1800x2400)', async () => {
      await processImage(jpegOrient6, 'photo-123', 'album-1');
      expect(await dims(O)).toMatchObject({ width: 1800, height: 2400 });
    });

    it('does not enlarge small images', async () => {
      await processImage(jpegSmall, 'photo-123', 'album-1');
      expect(await dims(O)).toMatchObject({ width: 640, height: 480 });
      expect((await dims(M)).width).toBe(640);
      expect((await dims(T)).width).toBe(640);
    });

    it('preserves PNG alpha in the original', async () => {
      await processImage(pngAlpha, 'photo-123', 'album-1');
      expect((await dims(O)).hasAlpha).toBe(true);
    });

    it('strips EXIF/GPS from every output', async () => {
      expect((await sharp(jpegExif).metadata()).exif).toBeDefined();
      await processImage(jpegExif, 'photo-123', 'album-1');
      for (const k of [O, M, T]) {
        expect((await dims(k)).exif).toBeUndefined();
      }
    });

    it('rejects a 42 MP image with ImageDecodeError pixel_limit before any put', async () => {
      const err = await processImage(jpegHuge, 'photo-123', 'album-1').catch((e) => e);
      expect(err).toBeInstanceOf(ImageDecodeError);
      expect(err.reason).toBe('pixel_limit');
      expect(mockSend).not.toHaveBeenCalled();
    }, 30_000);

    it('rejects a truncated JPEG with ImageDecodeError decode before any put', async () => {
      const truncated = jpeg4000x3000.subarray(0, Math.floor(jpeg4000x3000.length / 2));
      const err = await processImage(truncated, 'photo-123', 'album-1').catch((e) => e);
      expect(err).toBeInstanceOf(ImageDecodeError);
      expect(err.reason).toBe('decode');
      expect(mockSend).not.toHaveBeenCalled();
    });

    it('rejects random bytes with ImageDecodeError decode before any put', async () => {
      const err = await processImage(Buffer.from('not an image at all'), 'photo-123', 'album-1').catch((e) => e);
      expect(err).toBeInstanceOf(ImageDecodeError);
      expect(err.reason).toBe('decode');
      expect(mockSend).not.toHaveBeenCalled();
    });

    it('PutObjects three R2 keys with image/webp and returns keys (not filesystem paths)', async () => {
      const result = await processImage(jpegSmall, 'photo-123', 'album-1');
      const puts = putCalls();
      expect(puts).toHaveLength(3);
      expect(puts.map((p) => p.Key).sort()).toEqual([O, M, T].sort());
      for (const p of puts) expect(p.ContentType).toBe('image/webp');
      expect(result.originalPath).toBe(O);
      expect(result.thumbnailPath).toBe(T);
      expect(result.mediumPath).toBe(M);
      expect(result).not.toHaveProperty('takenAt');
    });

    it('cleans up written keys and rethrows when a later put fails', async () => {
      const boom = new Error('R2 down');
      mockSend
        .mockResolvedValueOnce({})
        .mockRejectedValueOnce(boom)
        .mockResolvedValue({});
      await expect(processImage(jpegSmall, 'photo-123', 'album-1')).rejects.toBe(boom);
      const del = mockSend.mock.calls.map((c) => c[0]).find((c) => c.Delete);
      expect(del).toBeDefined();
      const keys = del.Delete.Objects.map((o: { Key: string }) => o.Key);
      expect(keys).toEqual(expect.arrayContaining([O, M, T]));
    });

    it('throws the original error even when cleanup also fails', async () => {
      const boom = new Error('R2 down');
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockSend
        .mockResolvedValueOnce({})
        .mockRejectedValueOnce(boom)
        .mockRejectedValue(new Error('cleanup failed'));
      await expect(processImage(jpegSmall, 'photo-123', 'album-1')).rejects.toBe(boom);
      expect(errSpy).toHaveBeenCalled();
      errSpy.mockRestore();
    });
  });

  describe('buildThumbnail', () => {
    it('800 wide for landscape 2400x1800', async () => {
      const src = await sharp({ create: { width: 2400, height: 1800, channels: 3, background: BG } }).webp().toBuffer();
      const out = await buildThumbnail(src);
      const m = await sharp(out).metadata();
      expect(m.format).toBe('webp');
      expect(m).toMatchObject({ width: 800, height: 600 });
    });

    it('800x1067 for portrait 1800x2400', async () => {
      const src = await sharp({ create: { width: 1800, height: 2400, channels: 3, background: BG } }).webp().toBuffer();
      const m = await sharp(await buildThumbnail(src)).metadata();
      expect(m).toMatchObject({ width: 800, height: 1067 });
    });
  });

  describe('resolveImageKey', () => {
    it('returns R2 key for thumbnail', () => {
      const key = resolveImageKey('photo-123', 'thumbnail');
      expect(key).toBe('derived/photo-123-thumbnail.webp');
    });

    it('returns R2 key for medium (default)', () => {
      const key = resolveImageKey('photo-123', 'medium');
      expect(key).toBe('derived/photo-123-medium.webp');
    });

    it('returns originalKey for original when provided', () => {
      const key = resolveImageKey('photo-123', 'original', 'originals/album-1/photo-123.webp');
      expect(key).toBe('originals/album-1/photo-123.webp');
    });

    it('falls back to medium key for original when no originalKey provided', () => {
      const key = resolveImageKey('photo-123', 'original');
      expect(key).toBe('derived/photo-123-medium.webp');
    });

    it('returns medium key by default when size is unrecognized', () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const key = resolveImageKey('photo-123', 'unknown' as any);
      expect(key).toBe('derived/photo-123-medium.webp');
    });
  });

  describe('deleteImageFiles', () => {
    it('DeleteObjects all three R2 keys with Quiet false', async () => {
      mockSend.mockResolvedValue({});

      await deleteImageFiles('photo-123', 'originals/album-1/photo-123.webp');

      expect(mockSend).toHaveBeenCalledTimes(1);
      const call = mockSend.mock.calls[0][0];
      const keys = call.Delete.Objects.map((o: { Key: string }) => o.Key);
      expect(keys).toContain('originals/album-1/photo-123.webp');
      expect(keys).toContain('derived/photo-123-thumbnail.webp');
      expect(keys).toContain('derived/photo-123-medium.webp');
      // Quiet must be false so per-object Errors[] are returned and inspected
      expect(call.Delete.Quiet).toBe(false);
    });

    it('ignores NoSuchKey/NotFound per-object errors (missing key is not a failure)', async () => {
      mockSend.mockResolvedValue({
        Errors: [
          { Key: 'derived/photo-123-thumbnail.webp', Code: 'NoSuchKey' },
          { Key: 'derived/photo-123-medium.webp', Code: 'NotFound' },
        ],
      });

      await expect(
        deleteImageFiles('photo-123', 'originals/album-1/photo-123.webp')
      ).resolves.not.toThrow();
    });

    it('throws on a genuine per-object error (e.g. AccessDenied)', async () => {
      mockSend.mockResolvedValue({
        Errors: [
          { Key: 'originals/album-1/photo-123.webp', Code: 'AccessDenied', Message: 'nope' },
        ],
      });

      await expect(
        deleteImageFiles('photo-123', 'originals/album-1/photo-123.webp')
      ).rejects.toThrow(/DeleteObjects failed/);
    });
  });

  describe('normalizeR2Endpoint', () => {
    const BUCKET = 'hudsonfam-photos';

    it('strips an exact trailing /<bucket> segment', () => {
      expect(
        normalizeR2Endpoint('https://acct.r2.cloudflarestorage.com/hudsonfam-photos', BUCKET)
      ).toBe('https://acct.r2.cloudflarestorage.com');
    });

    it('strips a trailing /<bucket>/ (with trailing slash)', () => {
      expect(
        normalizeR2Endpoint('https://acct.r2.cloudflarestorage.com/hudsonfam-photos/', BUCKET)
      ).toBe('https://acct.r2.cloudflarestorage.com');
    });

    it('strips a trailing /<bucket>?query (with query string)', () => {
      expect(
        normalizeR2Endpoint('https://acct.r2.cloudflarestorage.com/hudsonfam-photos?x=1', BUCKET)
      ).toBe('https://acct.r2.cloudflarestorage.com');
    });

    it('leaves an already-correct origin-only endpoint unchanged', () => {
      expect(
        normalizeR2Endpoint('https://acct.r2.cloudflarestorage.com', BUCKET)
      ).toBe('https://acct.r2.cloudflarestorage.com');
    });

    it('leaves the endpoint unchanged when the trailing segment is not the bucket', () => {
      expect(
        normalizeR2Endpoint('https://acct.r2.cloudflarestorage.com/some-other-path', BUCKET)
      ).toBe('https://acct.r2.cloudflarestorage.com/some-other-path');
    });

    it('does not strip a bucket name appearing only as a subdomain', () => {
      expect(
        normalizeR2Endpoint('https://hudsonfam-photos.acct.r2.cloudflarestorage.com', BUCKET)
      ).toBe('https://hudsonfam-photos.acct.r2.cloudflarestorage.com');
    });

    it('returns the raw input unchanged when it is not a parseable URL', () => {
      expect(normalizeR2Endpoint('not a url', BUCKET)).toBe('not a url');
    });
  });

  describe('getR2Client endpoint normalization', () => {
    const originalR2Endpoint = process.env.R2_ENDPOINT;
    const originalR2Bucket = process.env.R2_BUCKET;
    const originalR2AccessKey = process.env.R2_ACCESS_KEY_ID;
    const originalR2SecretKey = process.env.R2_SECRET_ACCESS_KEY;

    afterEach(() => {
      // Restore env vars to pre-test state
      if (originalR2Endpoint === undefined) {
        delete process.env.R2_ENDPOINT;
      } else {
        process.env.R2_ENDPOINT = originalR2Endpoint;
      }
      if (originalR2Bucket === undefined) {
        delete process.env.R2_BUCKET;
      } else {
        process.env.R2_BUCKET = originalR2Bucket;
      }
      process.env.R2_ACCESS_KEY_ID = originalR2AccessKey ?? '';
      process.env.R2_SECRET_ACCESS_KEY = originalR2SecretKey ?? '';
    });

    it('strips trailing /<bucket> from R2_ENDPOINT when present', async () => {
      process.env.R2_ENDPOINT = 'https://acct.r2.cloudflarestorage.com/hudsonfam-photos';
      process.env.R2_BUCKET = 'hudsonfam-photos';
      process.env.R2_ACCESS_KEY_ID = 'test-key';
      process.env.R2_SECRET_ACCESS_KEY = 'test-secret';

      // processImage triggers getR2Client (which constructs S3Client)
      await processImage(jpegSmall, 'photo-norm-1', 'album-1');

      expect(lastS3ClientConfig.endpoint).toBe('https://acct.r2.cloudflarestorage.com');
    });

    it('leaves R2_ENDPOINT unchanged when it does not contain /<bucket> suffix', async () => {
      process.env.R2_ENDPOINT = 'https://acct.r2.cloudflarestorage.com';
      process.env.R2_BUCKET = 'hudsonfam-photos';
      process.env.R2_ACCESS_KEY_ID = 'test-key';
      process.env.R2_SECRET_ACCESS_KEY = 'test-secret';

      await processImage(jpegSmall, 'photo-norm-2', 'album-1');

      expect(lastS3ClientConfig.endpoint).toBe('https://acct.r2.cloudflarestorage.com');
    });

    it('does not strip bucket name appearing mid-path (only trailing segment is stripped)', async () => {
      // e.g. endpoint has bucket name as a subdomain, not path suffix
      process.env.R2_ENDPOINT = 'https://hudsonfam-photos.acct.r2.cloudflarestorage.com';
      process.env.R2_BUCKET = 'hudsonfam-photos';
      process.env.R2_ACCESS_KEY_ID = 'test-key';
      process.env.R2_SECRET_ACCESS_KEY = 'test-secret';

      await processImage(jpegSmall, 'photo-norm-3', 'album-1');

      expect(lastS3ClientConfig.endpoint).toBe('https://hudsonfam-photos.acct.r2.cloudflarestorage.com');
    });
  });
});
