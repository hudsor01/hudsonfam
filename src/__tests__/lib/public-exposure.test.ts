// @vitest-environment node
//
// SEC-03 source scan: public components and pages must not carry user ids,
// R2 object keys or unpublished-capable joins into the RSC payload.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(process.cwd(), 'src');
const PUBLIC_APP = path.join(SRC, 'app/(public)');

function read(file: string): string {
  return fs.readFileSync(file, 'utf8');
}

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

describe('public client components receive ids only', () => {
  const components = ['album-photo-grid.tsx', 'lightbox.tsx', 'photo-grid-preview.tsx', 'memories.tsx'];
  for (const name of components) {
    it(`${name} references no photo storage or user fields`, () => {
      const src = read(path.join(SRC, 'components/public', name));
      for (const forbidden of [
        'thumbnailPath',
        'originalPath',
        'uploadedById',
        'takenAt',
        '.title',
        '.caption',
        'captionSuggestion',
        'altText',
      ]) {
        expect(src).not.toContain(forbidden);
      }
    });
  }
});

describe('public pages', () => {
  it('no file under (public) exposes full photo rows or storage keys', () => {
    for (const file of walk(PUBLIC_APP)) {
      const src = read(file);
      for (const forbidden of [
        'include: { photo: true }',
        'thumbnailPath',
        'originalPath',
        'uploadedById',
      ]) {
        expect(src, `${file} contains ${forbidden}`).not.toContain(forbidden);
      }
    }
  });

  it('photo pages read through photo-queries, not prisma', () => {
    for (const rel of ['page.tsx', 'photos/page.tsx', 'photos/[album]/page.tsx', 'richard-hudson-sr/page.tsx']) {
      expect(read(path.join(PUBLIC_APP, rel))).not.toContain('@/lib/prisma');
    }
  });

  it('pages call the published-only helpers', () => {
    const photos = read(path.join(PUBLIC_APP, 'photos/page.tsx'));
    expect(photos).toContain('getPublicAlbumCards');
    expect(photos).toContain('getPublicUncollectedPhotos');
    expect(read(path.join(PUBLIC_APP, 'photos/[album]/page.tsx'))).toContain('getPublicAlbumBySlug');
    expect(read(path.join(PUBLIC_APP, 'richard-hudson-sr/page.tsx'))).toContain('getPublicMemorialPhotos');
    expect(read(path.join(PUBLIC_APP, 'page.tsx'))).toContain('getFeaturedPhotos');
    expect(read(path.join(PUBLIC_APP, 'page.tsx'))).toContain('getNewest');
  });
});
