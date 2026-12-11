// @vitest-environment node
// Runs the REAL exifr lite build (no mock) with the exact options the upload form
// uses, on a real JPEG. The component tests mock exifr, which hid that the lite
// build throws on the top-level `pick` option and every upload lost its date.
import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import exifr from 'exifr/dist/lite.esm.mjs';
import { exifDateOptions } from '@/app/(dashboard)/dashboard/photos/upload/prepare-image';
import { exifDateToTakenAt } from '@/lib/taken-at';

async function jpeg(withDate: boolean): Promise<Buffer> {
  const img = sharp({
    create: { width: 64, height: 48, channels: 3, background: { r: 90, g: 120, b: 150 } },
  });
  if (withDate) {
    img.withExif({ IFD2: { DateTimeOriginal: '2024:07:04 09:15:30' } }).withMetadata({ orientation: 6 });
  }
  return img.jpeg().toBuffer();
}

describe('exifr lite with the upload form options', () => {
  it('reads the raw camera DateTimeOriginal string', async () => {
    const result = await exifr.parse(await jpeg(true), exifDateOptions());
    expect(result?.DateTimeOriginal).toBe('2024:07:04 09:15:30');
    expect(exifDateToTakenAt(result?.DateTimeOriginal)).toBe('2024-07-04T09:15:30');
  });

  it('returns no date for a JPEG without EXIF', async () => {
    const result = await exifr.parse(await jpeg(false), exifDateOptions());
    expect(exifDateToTakenAt(result?.DateTimeOriginal)).toBeNull();
  });

  it('documents the lite-build pick bug the options avoid', async () => {
    await expect(
      exifr.parse(await jpeg(true), { pick: ['DateTimeOriginal'], reviveValues: false }),
    ).rejects.toThrow();
  });
});
