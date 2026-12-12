// @vitest-environment node
// SEC-06 / D-09: no public asset may carry EXIF or location metadata.
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import exifr from 'exifr';

const PUBLIC_DIR = path.join(process.cwd(), 'public');
const IMAGE_EXT = /\.(jpe?g|png|webp|heic|tiff?|avif)$/i;
const FORBIDDEN = /^(Make|Model|latitude|longitude|GPS.*|DateTimeOriginal|CreateDate|Software|LensModel)$/i;

async function forbiddenKeys(buf: Buffer): Promise<string[]> {
  const meta = await exifr.parse(buf, {
    tiff: true,
    exif: true,
    gps: true,
    xmp: true,
    iptc: true,
    mergeOutput: true,
  });
  if (!meta) return [];
  return Object.keys(meta).filter((k) => FORBIDDEN.test(k));
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (IMAGE_EXT.test(entry.name)) out.push(full);
  }
  return out;
}

describe('public/ EXIF guard', () => {
  it('no image under public/ carries forbidden metadata', async () => {
    const files = walk(PUBLIC_DIR);
    expect(files.length).toBeGreaterThanOrEqual(4);
    const offenders: string[] = [];
    for (const file of files) {
      const keys = await forbiddenKeys(readFileSync(file));
      if (keys.length > 0) offenders.push(`${path.relative(PUBLIC_DIR, file)}: ${keys.join(', ')}`);
    }
    expect(offenders).toEqual([]);
  });

  it('public/images/recipes/_inbox does not exist', () => {
    expect(existsSync(path.join(PUBLIC_DIR, 'images', 'recipes', '_inbox'))).toBe(false);
  });

  it('positive control: detector flags a JPEG with device metadata', async () => {
    const buf = await sharp({
      create: { width: 32, height: 32, channels: 3, background: { r: 10, g: 20, b: 30 } },
    })
      .withExif({ IFD0: { Make: 'TestCam', Model: 'T1' } })
      .jpeg()
      .toBuffer();
    const keys = await forbiddenKeys(buf);
    expect(keys).toEqual(expect.arrayContaining(['Make', 'Model']));
  });
});
