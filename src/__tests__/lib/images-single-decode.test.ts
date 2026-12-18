// @vitest-environment node
// UPL-02: processImage decodes the uploaded bytes exactly once and derives all
// three outputs from the raw pixels. Replaces the prod-readiness images.ts
// regex scan (QUAL-01, D-10).
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockSend = vi.fn();
vi.mock('@aws-sdk/client-s3', () => {
  class S3ClientMock {
    send = mockSend;
  }
  class PutObjectCommandMock {
    Bucket!: string; Key!: string; Body!: unknown; ContentType!: string;
    constructor(args: { Bucket: string; Key: string; Body: unknown; ContentType: string }) {
      Object.assign(this, args);
    }
  }
  return { S3Client: S3ClientMock, PutObjectCommand: PutObjectCommandMock };
});

vi.mock('sharp', async (importOriginal) => {
  const mod = await importOriginal<typeof import('sharp')>();
  const real = mod.default;
  const spy = vi.fn((...args: Parameters<typeof real>) => real(...args));
  Object.assign(spy, real);
  return { ...mod, default: spy };
});

import sharp from 'sharp';
import { processImage } from '@/lib/images';

describe('processImage single decode', () => {
  beforeEach(() => {
    mockSend.mockReset();
    mockSend.mockResolvedValue({});
  });

  it('decodes the upload bytes once and writes three objects', async () => {
    const upload = await sharp({
      create: { width: 1600, height: 1200, channels: 3, background: { r: 120, g: 80, b: 200 } },
    })
      .jpeg()
      .toBuffer();
    vi.mocked(sharp).mockClear();

    await processImage(upload, 'p1', 'a1');

    // Every sharp() call that is not fed raw pixels is a decode, whatever the
    // buffer (the upload, a copy or a transformed one).
    const decodes = vi.mocked(sharp).mock.calls.filter(([, options]) => {
      const opts = options as { raw?: unknown } | undefined;
      return !opts || opts.raw === undefined;
    });
    expect(decodes).toHaveLength(1);
    const puts = mockSend.mock.calls.map((c) => c[0]).filter((cmd) => cmd.Body !== undefined);
    expect(puts).toHaveLength(3);
  });
});
