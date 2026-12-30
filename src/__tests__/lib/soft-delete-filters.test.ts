// @vitest-environment node
//
// DATA-06 / D-06, RESEARCH Pitfall 4: a trashed photo must be hidden on every
// read path. The filters are explicit (no Prisma extension: nested `include`,
// `some` and `_count` filters bypass extensions), so a missed nested filter is
// easy to ship. This source scan finds every src/app and src/lib file that
// reads photos through Prisma and requires it to reference one of the
// soft-delete tokens, unless the file is on the reasoned ALLOWLIST below.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SCAN_DIRS = ['src/app', 'src/lib'];

/** A Prisma photo read: a photo/collectionPhoto delegate, a `photos` relation or a nested `photo` filter. */
const PHOTO_READ = /prisma\.(photo|collectionPhoto)\.|photos:\s*(\{|true)|photo:\s*\{/;

/** Any of the soft-delete filters from src/lib/soft-delete.ts, or the column itself. */
const SOFT_DELETE_TOKEN = /NOT_DELETED|PUBLIC_PHOTO|WAITING_PHOTO|TRASHED|deletedAt/;

const PHASE_DIR = '.planning/milestones/v7.0-phases/47-correctness-data-integrity';

/**
 * Files that match PHOTO_READ but are not trashed-photo read paths, path -> reason.
 * A temporary entry ends with "removed in 47-NN.", naming the plan that filters
 * the file and deletes the entry; once that plan's SUMMARY exists the entry must
 * be gone, so nothing stays exempt by accident.
 */
export const ALLOWLIST: Record<string, string> = {
  'src/lib/photo-details-write.ts':
    'Writes the details of a photo its two callers have already loaded with a filter, no photo read.',
  'src/lib/prepare-image.ts':
    'Browser-side upload helper; `photo: {` is the upload response object, no database access.',
  'src/lib/permissions.ts':
    'Types only: `photo: { uploadedById }` is a parameter shape for the permission helpers, no query.',
  'src/lib/r2-sweep.ts':
    'Orphan sweep: trashed Photo rows must count as existing so their R2 objects are kept (Phase 50 D-07).',
  'src/lib/shared-item.ts':
    'Types only: `photos: { takenAt }` is the shape of an item sent in from /share, no query.',
  'src/lib/upload-limits.ts':
    'Upload-rate counts include trashed uploads by design (moving a photo to Trash must not refund the daily quota).',
};

/** Read paths that must stay filtered by name, so a regex change cannot drop them from the scan. */
const MUST_FILTER = [
  'src/lib/photo-queries.ts',
  'src/app/sitemap.ts',
  'src/lib/dashboard-actions.ts',
  'src/app/(dashboard)/dashboard/relative-home.tsx',
  'src/app/(dashboard)/dashboard/photos/my-photos.tsx',
  'src/app/(dashboard)/dashboard/shared/page.tsx',
  'src/app/(dashboard)/dashboard/page.tsx',
  'src/app/(dashboard)/dashboard/photos/page.tsx',
  'src/app/(dashboard)/dashboard/photos/featured/page.tsx',
  'src/app/(dashboard)/dashboard/photos/albums/page.tsx',
  'src/app/(dashboard)/dashboard/photos/albums/[id]/page.tsx',
  'src/app/(dashboard)/dashboard/memorial/page.tsx',
  'src/app/(dashboard)/dashboard/memorial/media/page.tsx',
];

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

function rel(file: string): string {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

function read(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

const photoReaders = SCAN_DIRS.flatMap((dir) => sourceFiles(path.join(ROOT, dir)))
  .map(rel)
  .filter((file) => PHOTO_READ.test(read(file)))
  .sort();

describe('soft-delete filters on every photo read path (DATA-06, Pitfall 4)', () => {
  it('finds the known photo read paths', () => {
    expect(photoReaders.length).toBeGreaterThanOrEqual(MUST_FILTER.length);
  });

  it('every photo read path outside the allowlist references a soft-delete filter', () => {
    const offenders = photoReaders.filter(
      (file) => !(file in ALLOWLIST) && !SOFT_DELETE_TOKEN.test(read(file)),
    );
    expect(offenders).toEqual([]);
  });

  it.each(MUST_FILTER)('%s is scanned and filters trashed photos', (file) => {
    expect(fs.existsSync(path.join(ROOT, file))).toBe(true);
    expect(photoReaders).toContain(file);
    expect(read(file)).toMatch(SOFT_DELETE_TOKEN);
  });

  it('must-filter paths are never allowlisted', () => {
    expect(MUST_FILTER.filter((file) => file in ALLOWLIST)).toEqual([]);
  });

  describe('allowlist stays honest', () => {
    it.each(Object.entries(ALLOWLIST))('%s exists, still reads photos and has a reason', (file, reason) => {
      expect(fs.existsSync(path.join(ROOT, file))).toBe(true);
      expect(read(file)).toMatch(PHOTO_READ);
      expect(reason.trim().length).toBeGreaterThan(20);
    });

    it('every temporary entry names the plan that removes it, and that plan has not finished', () => {
      const temporary = Object.entries(ALLOWLIST).filter(([, reason]) => /removed in/i.test(reason));
      for (const [file, reason] of temporary) {
        const plan = /removed in (47-\d{2})\.$/.exec(reason)?.[1];
        expect(plan, `${file}: reason must end with "removed in 47-NN."`).toBeDefined();
        const summary = path.join(ROOT, PHASE_DIR, `${plan}-SUMMARY.md`);
        expect(
          fs.existsSync(summary),
          `${file}: ${plan} is complete; filter the file and remove its allowlist entry`,
        ).toBe(false);
      }
    });
  });
});
