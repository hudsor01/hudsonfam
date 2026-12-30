// DATA-06 / Phase 50 D-07: orphan sweep safety tests. Injected fakes only; no
// live R2 or database access.
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { DeleteObjectsCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';

const mockSend = vi.fn();

vi.mock('@/lib/images', () => ({
  getS3Client: () => ({ send: (...args: unknown[]) => mockSend(...args) }),
}));

import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

import {
  SWEEP_MAX_DELETES,
  SWEEP_MAX_PAGES,
  SWEEP_MIN_AGE_MS,
  SWEEP_PAGE_SIZE,
  createR2SweepIO,
  missingSweepEnv,
  parseSweepKey,
  sweepOrphans,
  sweepStartOffset,
  type SweepIO,
  type SweepObject,
} from '@/lib/r2-sweep';

const NOW = new Date('2026-12-20T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const old = (days = 5) => new Date(NOW.getTime() - days * DAY);

type FakeIO = {
  [K in keyof SweepIO]: Mock<SweepIO[K]>;
};

function fakeIO(overrides: Partial<SweepIO> = {}): FakeIO {
  const base: SweepIO = {
    listPage: async () => ({ objects: [], nextToken: undefined }),
    existingPhotoIds: async () => new Set<string>(),
    referencedKeys: async () => new Set<string>(),
    photoCount: async () => 100,
    startKeyAt: async () => undefined,
    deleteKeys: async (keys) => ({
      deleted: keys.length,
      failed: 0,
      errorCodes: [],
    }),
    ...overrides,
  };
  return {
    listPage: vi.fn(base.listPage),
    existingPhotoIds: vi.fn(base.existingPhotoIds),
    referencedKeys: vi.fn(base.referencedKeys),
    photoCount: vi.fn(base.photoCount),
    startKeyAt: vi.fn(base.startKeyAt),
    deleteKeys: vi.fn(base.deleteKeys),
  };
}

/** listPage that returns the given objects for one prefix and nothing for the other. */
function listing(byPrefix: Record<string, SweepObject[]>) {
  return vi.fn(async (prefix: string) => ({
    objects: byPrefix[prefix] ?? [],
    nextToken: undefined as string | undefined,
  }));
}

describe('parseSweepKey', () => {
  it('parses both layouts', () => {
    expect(parseSweepKey('originals/unassigned/abc123.webp')).toEqual({ prefix: 'originals', photoId: 'abc123' });
    expect(parseSweepKey('originals/alb1/abc123.webp')).toEqual({ prefix: 'originals', photoId: 'abc123' });
    expect(parseSweepKey('derived/abc-123-thumbnail.webp')).toEqual({ prefix: 'derived', photoId: 'abc-123' });
    expect(parseSweepKey('derived/abc-123-medium.webp')).toEqual({ prefix: 'derived', photoId: 'abc-123' });
  });

  it.each([
    'originals/x.webp',
    'originals/a/b/c.webp',
    'originals/a/x.jpg',
    'originals/../x.webp',
    'derived/abc.webp',
    'derived/abc-large.webp',
    'derived/-thumbnail.webp',
    'recipes/x.webp',
    `derived/${'a'.repeat(65)}-thumbnail.webp`,
    `originals/a/${'a'.repeat(65)}.webp`,
    'originals/a/has space.webp',
    'originals/a/has.dot.webp',
    'derived/has.dot-thumbnail.webp',
    'originals/a/x.webp/extra',
  ])('returns null for %s', (key) => {
    expect(parseSweepKey(key)).toBeNull();
  });
});

describe('missingSweepEnv', () => {
  it('returns names only for unset or blank vars', () => {
    expect(missingSweepEnv({ DATABASE_URL: 'x', R2_BUCKET: '  ' })).toEqual([
      'R2_ENDPOINT',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
      'R2_BUCKET',
    ]);
  });
});

describe('sweepOrphans', () => {
  it('keeps young objects and objects with no LastModified without any lookup', async () => {
    const io = fakeIO({
      listPage: listing({
        'originals/': [
          { key: 'originals/unassigned/young1.webp', lastModified: new Date(NOW.getTime() - SWEEP_MIN_AGE_MS + 1000) },
          { key: 'originals/unassigned/undated1.webp' },
        ],
      }),
    });
    const r = await sweepOrphans(io, { now: NOW });
    expect(r.young).toBe(2);
    expect(r.candidates).toBe(0);
    expect(io.existingPhotoIds).not.toHaveBeenCalled();
    expect(io.referencedKeys).not.toHaveBeenCalled();
    expect(io.deleteKeys).not.toHaveBeenCalled();
  });

  it('keeps an old object whose Photo row exists (trashed rows are still rows)', async () => {
    const io = fakeIO({
      listPage: listing({ 'derived/': [{ key: 'derived/p1-thumbnail.webp', lastModified: old() }] }),
      existingPhotoIds: vi.fn(async () => new Set(['p1'])),
    });
    const r = await sweepOrphans(io, { now: NOW });
    expect(r.live).toBe(1);
    expect(r.candidates).toBe(0);
    expect(io.deleteKeys).not.toHaveBeenCalled();
  });

  it('keeps an old object whose key a Photo row references', async () => {
    const key = 'originals/unassigned/p1.webp';
    const io = fakeIO({
      listPage: listing({ 'originals/': [{ key, lastModified: old() }] }),
      referencedKeys: vi.fn(async () => new Set([key])),
    });
    const r = await sweepOrphans(io, { now: NOW });
    expect(r.referenced).toBe(1);
    expect(r.candidates).toBe(0);
    expect(io.deleteKeys).not.toHaveBeenCalled();
  });

  it('keeps unparseable keys', async () => {
    const io = fakeIO({
      listPage: listing({
        'originals/': [{ key: 'originals/unassigned/not.valid.webp', lastModified: old() }],
        'derived/': [{ key: 'derived/p1.webp', lastModified: old() }],
      }),
    });
    const r = await sweepOrphans(io, { now: NOW });
    expect(r.unparsed).toBe(2);
    expect(io.existingPhotoIds).not.toHaveBeenCalled();
    expect(io.deleteKeys).not.toHaveBeenCalled();
  });

  it('keeps keys outside the requested prefix and lists only the two prefixes', async () => {
    const io = fakeIO({
      listPage: listing({
        'originals/': [
          { key: 'derived/p1-thumbnail.webp', lastModified: old() },
          { key: 'recipes/p2.webp', lastModified: old() },
        ],
      }),
    });
    const r = await sweepOrphans(io, { now: NOW });
    expect(r.unparsed).toBe(2);
    expect(r.candidates).toBe(0);
    expect(io.listPage.mock.calls.map((c) => c[0])).toEqual(['originals/', 'derived/']);
    expect(io.deleteKeys).not.toHaveBeenCalled();
  });

  it('follows ContinuationTokens and stops at the page cap with complete false', async () => {
    const tokens: (string | undefined)[] = [];
    const io = fakeIO({
      listPage: vi.fn(async (prefix: string, token?: string) => {
        if (prefix === 'originals/') tokens.push(token);
        return { objects: [], nextToken: 'next' };
      }),
    });
    const r = await sweepOrphans(io, { now: NOW });
    expect(tokens).toHaveLength(SWEEP_MAX_PAGES);
    expect(tokens[0]).toBeUndefined();
    expect(tokens[1]).toBe('next');
    expect(r.complete).toBe(false);
    expect(io.listPage).toHaveBeenCalledTimes(SWEEP_MAX_PAGES * 2);
  });

  it('collects candidates across pages and stays complete when the scan ends', async () => {
    const listPage = vi.fn(async (prefix: string, token?: string) => {
      if (prefix === 'derived/') return { objects: [], nextToken: undefined };
      return token
        ? { objects: [{ key: 'originals/unassigned/o2.webp', lastModified: old() }], nextToken: undefined }
        : { objects: [{ key: 'originals/unassigned/o1.webp', lastModified: old() }], nextToken: 'p2' };
    });
    // Keep the ratio guard satisfied with live objects via existingPhotoIds.
    const existingPhotoIds = vi.fn(async (ids: string[]) => new Set(ids.filter((i) => i === 'o1')));
    const io = fakeIO({ listPage, existingPhotoIds });
    const r = await sweepOrphans(io, { now: NOW, dryRun: true });
    expect(r.scanned).toBe(2);
    expect(r.live).toBe(1);
    expect(r.candidates).toBe(1);
    expect(r.complete).toBe(true);
  });

  it('deletes only the orphan and reports byPrefix and byAge', async () => {
    const io = fakeIO({
      listPage: listing({
        'originals/': [
          { key: 'originals/unassigned/orph.webp', lastModified: old(3) },
          { key: 'originals/unassigned/live1.webp', lastModified: old(10) },
          { key: 'originals/unassigned/live2.webp', lastModified: old(40) },
        ],
        'derived/': [{ key: 'derived/orph-thumbnail.webp', lastModified: old(40) }],
      }),
      existingPhotoIds: vi.fn(async (ids: string[]) => new Set(ids.filter((i) => i.startsWith('live')))),
    });
    const r = await sweepOrphans(io, { now: NOW });
    expect(io.deleteKeys).toHaveBeenCalledTimes(1);
    expect(io.deleteKeys).toHaveBeenCalledWith(['originals/unassigned/orph.webp', 'derived/orph-thumbnail.webp']);
    expect(r.deleted).toBe(2);
    expect(r.byPrefix).toEqual({ originals: 1, derived: 1 });
    expect(r.byAge).toEqual({ '2d-7d': 1, '7d-30d': 0, '30d+': 1 });
  });

  it('sums partial failures reported by deleteKeys', async () => {
    const io = fakeIO({
      listPage: listing({
        'originals/': [
          { key: 'originals/unassigned/o1.webp', lastModified: old() },
          { key: 'originals/unassigned/o2.webp', lastModified: old() },
          { key: 'originals/unassigned/live1.webp', lastModified: old() },
          { key: 'originals/unassigned/live2.webp', lastModified: old() },
          { key: 'originals/unassigned/live3.webp', lastModified: old() },
        ],
      }),
      existingPhotoIds: vi.fn(async (ids: string[]) => new Set(ids.filter((i) => i.startsWith('live')))),
      deleteKeys: vi.fn(async () => ({ deleted: 1, failed: 1, errorCodes: ['AccessDenied'] })),
    });
    const r = await sweepOrphans(io, { now: NOW });
    expect(r.deleted).toBe(1);
    expect(r.failed).toBe(1);
    expect(r.errorCodes).toEqual(['AccessDenied']);
  });

  it('counts a rejected deleteKeys batch as failed with a sanitized code', async () => {
    const err = Object.assign(new Error('https://host.example/secret-key'), { name: 'NetworkingError' });
    const io = fakeIO({
      listPage: listing({
        'originals/': [
          { key: 'originals/unassigned/o1.webp', lastModified: old() },
          { key: 'originals/unassigned/live1.webp', lastModified: old() },
          { key: 'originals/unassigned/live2.webp', lastModified: old() },
        ],
      }),
      existingPhotoIds: vi.fn(async (ids: string[]) => new Set(ids.filter((i) => i.startsWith('live')))),
      deleteKeys: vi.fn(async () => {
        throw err;
      }),
    });
    const r = await sweepOrphans(io, { now: NOW });
    expect(r.failed).toBe(1);
    expect(r.deleted).toBe(0);
    expect(r.errorCodes).toEqual(['NetworkingError']);
    expect(JSON.stringify(r)).not.toContain('host.example');
  });

  it.each([
    ['listPage', (io: FakeIO) => { io.listPage = vi.fn(async () => { throw new Error('list'); }); }],
    ['existingPhotoIds', (io: FakeIO) => { io.existingPhotoIds = vi.fn(async () => { throw new Error('db'); }); }],
    ['referencedKeys', (io: FakeIO) => { io.referencedKeys = vi.fn(async () => { throw new Error('db'); }); }],
    ['photoCount', (io: FakeIO) => { io.photoCount = vi.fn(async () => { throw new Error('db'); }); }],
  ])('a %s failure rejects and deletes nothing', async (_name, breakIt) => {
    const io = fakeIO({
      listPage: listing({
        'originals/': [{ key: 'originals/unassigned/o1.webp', lastModified: old() }],
      }),
    });
    breakIt(io);
    await expect(sweepOrphans(io, { now: NOW })).rejects.toThrow();
    expect(io.deleteKeys).not.toHaveBeenCalled();
  });

  it('a failure on the second page aborts with zero deletions even though page one had orphans', async () => {
    const io = fakeIO({
      listPage: vi.fn(async (prefix: string, token?: string) => {
        if (prefix === 'originals/' && !token) {
          return { objects: [{ key: 'originals/unassigned/o1.webp', lastModified: old() }], nextToken: 'p2' };
        }
        throw new Error('list');
      }),
    });
    await expect(sweepOrphans(io, { now: NOW })).rejects.toThrow();
    expect(io.deleteKeys).not.toHaveBeenCalled();
  });

  it('aborts with no_photos when the Photo table is empty', async () => {
    const io = fakeIO({
      listPage: listing({ 'originals/': [{ key: 'originals/unassigned/o1.webp', lastModified: old() }] }),
      photoCount: vi.fn(async () => 0),
    });
    const r = await sweepOrphans(io, { now: NOW });
    expect(r.aborted).toBe('no_photos');
    expect(r.deleted).toBe(0);
    expect(io.deleteKeys).not.toHaveBeenCalled();
  });

  it('aborts with orphan_ratio when candidates exceed half of eligible objects', async () => {
    const io = fakeIO({
      listPage: listing({
        'originals/': [
          { key: 'originals/unassigned/o1.webp', lastModified: old() },
          { key: 'originals/unassigned/o2.webp', lastModified: old() },
          { key: 'originals/unassigned/live1.webp', lastModified: old() },
        ],
      }),
      existingPhotoIds: vi.fn(async (ids: string[]) => new Set(ids.filter((i) => i.startsWith('live')))),
    });
    const r = await sweepOrphans(io, { now: NOW });
    expect(r.aborted).toBe('orphan_ratio');
    expect(r.candidates).toBe(2);
    expect(r.deleted).toBe(0);
    expect(io.deleteKeys).not.toHaveBeenCalled();
  });

  it('dry run populates counts and never deletes', async () => {
    const io = fakeIO({
      listPage: listing({
        'originals/': [
          { key: 'originals/unassigned/o1.webp', lastModified: old() },
          { key: 'originals/unassigned/live1.webp', lastModified: old() },
          { key: 'originals/unassigned/live2.webp', lastModified: old() },
        ],
      }),
      existingPhotoIds: vi.fn(async (ids: string[]) => new Set(ids.filter((i) => i.startsWith('live')))),
    });
    const r = await sweepOrphans(io, { now: NOW, dryRun: true });
    expect(r.dryRun).toBe(true);
    expect(r.candidates).toBe(1);
    expect(r.byPrefix.originals).toBe(1);
    expect(r.byAge['2d-7d']).toBe(1);
    expect(r.deleted).toBe(0);
    expect(io.deleteKeys).not.toHaveBeenCalled();
  });

  it('caps deletions per run and reports complete false', async () => {
    const total = SWEEP_MAX_DELETES + 5;
    const orphans: SweepObject[] = Array.from({ length: total }, (_, i) => ({
      key: `originals/unassigned/o${i}.webp`,
      lastModified: old(),
    }));
    const lives: SweepObject[] = Array.from({ length: total }, (_, i) => ({
      key: `originals/unassigned/live${i}.webp`,
      lastModified: old(),
    }));
    const io = fakeIO({
      listPage: listing({ 'originals/': [...orphans, ...lives] }),
      existingPhotoIds: vi.fn(async (ids: string[]) => new Set(ids.filter((i) => i.startsWith('live')))),
    });
    // 50% orphans is not "more than" half, so the ratio guard passes.
    const r = await sweepOrphans(io, { now: NOW });
    expect(r.candidates).toBe(total);
    expect(r.complete).toBe(false);
    const sent = io.deleteKeys.mock.calls.flatMap((c) => c[0]);
    expect(sent).toHaveLength(SWEEP_MAX_DELETES);
    expect(Math.max(...io.deleteKeys.mock.calls.map((c) => c[0].length))).toBeLessThanOrEqual(1000);
    expect(r.deleted).toBe(SWEEP_MAX_DELETES);
  });

  it('puts no object key or photo id in the result and does not log', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const io = fakeIO({
      listPage: listing({
        'originals/': [
          { key: 'originals/unassigned/secretorphan9.webp', lastModified: old() },
          { key: 'originals/unassigned/secretlive8.webp', lastModified: old() },
          { key: 'originals/unassigned/secretlive7.webp', lastModified: old() },
        ],
      }),
      existingPhotoIds: vi.fn(async (ids: string[]) => new Set(ids.filter((i) => i.startsWith('secretlive')))),
    });
    const r = await sweepOrphans(io, { now: NOW });
    const json = JSON.stringify(r);
    expect(json).not.toContain('secret');
    expect(json).not.toContain('originals/');
    for (const s of spies) {
      expect(s).not.toHaveBeenCalled();
      s.mockRestore();
    }
  });
});

// IN-01: no stored cursor. Past one run's page budget, the scan starts at a
// day-derived photo offset, reads to the end, then wraps to the start.
describe('sweepStartOffset', () => {
  const WINDOW = SWEEP_MAX_PAGES * SWEEP_PAGE_SIZE;
  const dayMs = (d: number) => d * DAY;

  it('starts from the first key while every photo fits in one run', () => {
    expect(sweepStartOffset('originals/', WINDOW, NOW.getTime())).toBe(0);
    expect(sweepStartOffset('derived/', WINDOW / 2, NOW.getTime())).toBe(0);
    expect(sweepStartOffset('originals/', 0, NOW.getTime())).toBe(0);
  });

  it('advances half a window per UTC day and wraps at the photo count', () => {
    const count = 5 * WINDOW;
    // originals: one key per photo, stride WINDOW / 2 photos.
    expect(sweepStartOffset('originals/', count, dayMs(1))).toBe(WINDOW / 2);
    expect(sweepStartOffset('originals/', count, dayMs(2))).toBe(WINDOW);
    expect(sweepStartOffset('originals/', count, dayMs(10))).toBe(0);
    // derived: two keys per photo, stride WINDOW / 4 photos.
    expect(sweepStartOffset('derived/', count, dayMs(1))).toBe(WINDOW / 4);
    // Same UTC day, same start; next day, a different one.
    expect(sweepStartOffset('originals/', count, dayMs(3) + 1)).toBe(sweepStartOffset('originals/', count, dayMs(3) + DAY - 1));
    expect(sweepStartOffset('originals/', count, dayMs(4))).not.toBe(sweepStartOffset('originals/', count, dayMs(3)));
  });

  it('visits every window start within one lap of days, always inside the table', () => {
    const count = 3 * WINDOW + 123;
    const starts = new Set<number>();
    for (let d = 0; d < 1000; d++) {
      const o = sweepStartOffset('originals/', count, dayMs(d));
      expect(o).toBeGreaterThanOrEqual(0);
      expect(o).toBeLessThan(count);
      starts.add(o);
    }
    // Consecutive windows of WINDOW photos, half a window apart, cover the table.
    const sorted = [...starts].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i] - sorted[i - 1]).toBeLessThanOrEqual(WINDOW);
    expect(count - sorted[sorted.length - 1] + sorted[0]).toBeLessThanOrEqual(WINDOW);
  });
});

describe('sweepOrphans start rotation (IN-01)', () => {
  const BIG = 10 * SWEEP_MAX_PAGES * SWEEP_PAGE_SIZE;
  const START = 'originals/unassigned/m.webp';

  it('a table that fits in one run never asks for a start key and lists from the first key', async () => {
    const io = fakeIO();
    await sweepOrphans(io, { now: NOW });
    expect(io.startKeyAt).not.toHaveBeenCalled();
    expect(io.listPage.mock.calls).toEqual([['originals/', undefined], ['derived/', undefined]]);
  });

  it('reads from the start key to the end, then wraps and stops at the start key without re-reading', async () => {
    const at = (k: string) => ({ key: `originals/unassigned/${k}.webp`, lastModified: old() });
    const listPage = vi.fn(async (prefix: string, _token?: string, startAfter?: string) => {
      if (prefix !== 'originals/') return { objects: [], nextToken: undefined };
      return startAfter === START
        ? { objects: [at('n'), at('z')], nextToken: undefined }
        : { objects: [at('a'), at('m'), at('n'), at('z')], nextToken: undefined };
    });
    const io = fakeIO({
      listPage,
      photoCount: vi.fn(async () => BIG),
      startKeyAt: vi.fn(async (prefix: string) => (prefix === 'originals/' ? START : undefined)),
      existingPhotoIds: vi.fn(async (ids: string[]) => new Set(ids)),
    });
    const r = await sweepOrphans(io, { now: NOW });
    expect(io.startKeyAt).toHaveBeenCalledWith('originals/', sweepStartOffset('originals/', BIG, NOW.getTime()));
    expect(listPage.mock.calls.filter((c) => c[0] === 'originals/')).toEqual([
      ['originals/', undefined, START],
      ['originals/', undefined],
    ]);
    // n and z from the first pass, a and m (the start key itself) from the wrap.
    expect(io.existingPhotoIds.mock.calls.map((c) => c[0])).toEqual([['n', 'z'], ['a', 'm']]);
    expect(r.scanned).toBe(4);
    expect(r.live).toBe(4);
    expect(r.complete).toBe(true);
  });

  it('shares the page cap across both passes and skips the wrap when the cap is hit', async () => {
    const io = fakeIO({
      listPage: vi.fn(async () => ({ objects: [], nextToken: 'next' })),
      photoCount: vi.fn(async () => BIG),
      startKeyAt: vi.fn(async (prefix: string) => `${prefix}x`),
    });
    const r = await sweepOrphans(io, { now: NOW });
    const originals = io.listPage.mock.calls.filter((c) => c[0] === 'originals/');
    expect(originals).toHaveLength(SWEEP_MAX_PAGES);
    expect(originals[0]).toEqual(['originals/', undefined, 'originals/x']);
    expect(originals.slice(1).every((c) => c[1] === 'next' && c.length === 2)).toBe(true);
    expect(r.complete).toBe(false);
  });

  it('keeps every deletion guard: the orphan ratio still aborts a rotated scan', async () => {
    const io = fakeIO({
      listPage: listing({
        'originals/': [
          { key: 'originals/unassigned/o1.webp', lastModified: old() },
          { key: 'originals/unassigned/o2.webp', lastModified: old() },
        ],
      }),
      photoCount: vi.fn(async () => BIG),
      startKeyAt: vi.fn(async () => undefined),
    });
    const r = await sweepOrphans(io, { now: NOW });
    expect(r.aborted).toBe('orphan_ratio');
    expect(io.deleteKeys).not.toHaveBeenCalled();
  });

  it('a startKeyAt failure rejects and deletes nothing', async () => {
    const io = fakeIO({
      listPage: listing({ 'originals/': [{ key: 'originals/unassigned/o1.webp', lastModified: old() }] }),
      photoCount: vi.fn(async () => BIG),
      startKeyAt: vi.fn(async () => {
        throw new Error('db');
      }),
    });
    await expect(sweepOrphans(io, { now: NOW })).rejects.toThrow();
    expect(io.deleteKeys).not.toHaveBeenCalled();
  });
});

describe('createR2SweepIO', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('R2_BUCKET', 'test-bucket');
  });

  it('listPage sends ListObjectsV2 with prefix, token and page size; maps contents', async () => {
    mockSend.mockResolvedValueOnce({
      Contents: [{ Key: 'originals/unassigned/a.webp', LastModified: old() }, { LastModified: old() }],
      IsTruncated: true,
      NextContinuationToken: 'tok2',
    });
    const page = await createR2SweepIO().listPage('originals/', 'tok1');
    const cmd = mockSend.mock.calls[0][0];
    expect(cmd).toBeInstanceOf(ListObjectsV2Command);
    expect(cmd.input).toMatchObject({
      Bucket: 'test-bucket',
      Prefix: 'originals/',
      ContinuationToken: 'tok1',
      MaxKeys: SWEEP_PAGE_SIZE,
    });
    expect(page.objects).toEqual([{ key: 'originals/unassigned/a.webp', lastModified: old() }]);
    expect(page.nextToken).toBe('tok2');
  });

  it('listPage sends StartAfter on the first page only, never with a ContinuationToken', async () => {
    mockSend.mockResolvedValue({ Contents: [], IsTruncated: false });
    const io = createR2SweepIO();
    await io.listPage('originals/', undefined, 'originals/unassigned/m.webp');
    await io.listPage('originals/', 'tok1', 'originals/unassigned/m.webp');
    await io.listPage('originals/');
    expect(mockSend.mock.calls[0][0].input.StartAfter).toBe('originals/unassigned/m.webp');
    expect(mockSend.mock.calls[1][0].input).not.toHaveProperty('StartAfter');
    expect(mockSend.mock.calls[1][0].input.ContinuationToken).toBe('tok1');
    expect(mockSend.mock.calls[2][0].input).not.toHaveProperty('StartAfter');
  });

  it('startKeyAt reads the offset-th originalPath (originals) or id (derived), trashed rows included', async () => {
    const io = createR2SweepIO();
    prismaMock.photo.findMany.mockResolvedValueOnce([{ originalPath: 'originals/alb1/p5.webp' }]);
    expect(await io.startKeyAt('originals/', 5)).toBe('originals/alb1/p5.webp');
    expect(prismaMock.photo.findMany).toHaveBeenLastCalledWith({
      orderBy: { originalPath: 'asc' },
      skip: 5,
      take: 1,
      select: { originalPath: true },
    });
    prismaMock.photo.findMany.mockResolvedValueOnce([{ id: 'p7' }]);
    expect(await io.startKeyAt('derived/', 7)).toBe('derived/p7');
    expect(prismaMock.photo.findMany).toHaveBeenLastCalledWith({
      orderBy: { id: 'asc' },
      skip: 7,
      take: 1,
      select: { id: true },
    });
  });

  it('startKeyAt returns undefined past the end or for a stored path outside the prefix', async () => {
    const io = createR2SweepIO();
    prismaMock.photo.findMany.mockResolvedValueOnce([]);
    expect(await io.startKeyAt('originals/', 9)).toBeUndefined();
    prismaMock.photo.findMany.mockResolvedValueOnce([{ originalPath: 'legacy/p1.webp' }]);
    expect(await io.startKeyAt('originals/', 9)).toBeUndefined();
    prismaMock.photo.findMany.mockResolvedValueOnce([]);
    expect(await io.startKeyAt('derived/', 9)).toBeUndefined();
  });

  it('listPage returns no nextToken when not truncated or when truncated without a token', async () => {
    mockSend.mockResolvedValueOnce({ Contents: [], IsTruncated: false, NextContinuationToken: 'stale' });
    expect((await createR2SweepIO().listPage('derived/')).nextToken).toBeUndefined();
    mockSend.mockResolvedValueOnce({ Contents: [], IsTruncated: true });
    expect((await createR2SweepIO().listPage('derived/')).nextToken).toBeUndefined();
  });

  it('existingPhotoIds queries by id with no deletedAt filter', async () => {
    prismaMock.photo.findMany.mockResolvedValueOnce([{ id: 'p1' }]);
    prismaMock.sharedPhoto.findMany.mockResolvedValueOnce([{ id: 's1' }]);
    const found = await createR2SweepIO().existingPhotoIds(['p1', 'p2', 's1']);
    // A photo that is waiting for the owner, or was declined, still owns its files.
    expect(found).toEqual(new Set(['p1', 's1']));
    expect(prismaMock.sharedPhoto.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['p1', 'p2', 's1'] } },
      select: { id: true },
    });
    const arg = prismaMock.photo.findMany.mock.calls[0][0];
    expect(arg).toEqual({ where: { id: { in: ['p1', 'p2', 's1'] } }, select: { id: true } });
    expect(Object.keys(arg.where)).not.toContain('deletedAt');
  });

  it('existingPhotoIds and referencedKeys skip the query for empty input', async () => {
    const io = createR2SweepIO();
    expect(await io.existingPhotoIds([])).toEqual(new Set());
    expect(await io.referencedKeys([])).toEqual(new Set());
    expect(prismaMock.photo.findMany).not.toHaveBeenCalled();
  });

  it('referencedKeys matches originalPath and thumbnailPath with no deletedAt filter', async () => {
    prismaMock.photo.findMany.mockResolvedValueOnce([
      { originalPath: 'originals/unassigned/p1.webp', thumbnailPath: 'derived/p1-thumbnail.webp' },
    ]);
    const hit = await createR2SweepIO().referencedKeys(['originals/unassigned/p1.webp', 'derived/p9-thumbnail.webp']);
    expect(hit).toEqual(new Set(['originals/unassigned/p1.webp']));
    const arg = prismaMock.photo.findMany.mock.calls[0][0];
    expect(arg.where).toEqual({
      OR: [
        { originalPath: { in: ['originals/unassigned/p1.webp', 'derived/p9-thumbnail.webp'] } },
        { thumbnailPath: { in: ['originals/unassigned/p1.webp', 'derived/p9-thumbnail.webp'] } },
      ],
    });
  });

  it('photoCount counts every row with no where', async () => {
    prismaMock.photo.count.mockResolvedValueOnce(7);
    expect(await createR2SweepIO().photoCount()).toBe(7);
    expect(prismaMock.photo.count).toHaveBeenCalledWith();
  });

  it('deleteKeys sends Quiet false, counts real errors as failed and ignores NoSuchKey', async () => {
    mockSend.mockResolvedValueOnce({
      Errors: [{ Code: 'AccessDenied', Key: 'k1' }, { Code: 'NoSuchKey', Key: 'k2' }],
    });
    const out = await createR2SweepIO().deleteKeys(['k1', 'k2', 'k3']);
    const cmd = mockSend.mock.calls[0][0];
    expect(cmd).toBeInstanceOf(DeleteObjectsCommand);
    expect(cmd.input.Delete).toEqual({ Objects: [{ Key: 'k1' }, { Key: 'k2' }, { Key: 'k3' }], Quiet: false });
    expect(out).toEqual({ deleted: 2, failed: 1, errorCodes: ['AccessDenied'] });
  });

  it('deleteKeys rejects when send rejects', async () => {
    mockSend.mockRejectedValueOnce(new Error('boom'));
    await expect(createR2SweepIO().deleteKeys(['k1'])).rejects.toThrow();
  });

  it('end to end: two pages, one orphan, one trashed-live, one young, deletes only the orphan', async () => {
    const lives = Array.from({ length: 3 }, (_, i) => ({
      Key: `originals/unassigned/live${i}.webp`,
      LastModified: old(),
    }));
    mockSend.mockImplementation(async (command: unknown) => {
      if (command instanceof ListObjectsV2Command) {
        if (command.input.Prefix === 'originals/') {
          return command.input.ContinuationToken
            ? { Contents: [{ Key: 'originals/unassigned/young1.webp', LastModified: NOW }, ...lives.slice(1)], IsTruncated: false }
            : { Contents: [{ Key: 'originals/unassigned/orph1.webp', LastModified: old() }, lives[0]], IsTruncated: true, NextContinuationToken: 't2' };
        }
        return { Contents: [], IsTruncated: false };
      }
      if (command instanceof DeleteObjectsCommand) return {};
      throw new Error('unexpected');
    });
    prismaMock.photo.findMany.mockImplementation(async (arg: { where: { id?: { in: string[] } } }) =>
      (arg.where.id?.in ?? []).filter((i) => i.startsWith('live')).map((id) => ({ id })),
    );
    prismaMock.sharedPhoto.findMany.mockResolvedValue([]);
    prismaMock.photo.count.mockResolvedValue(10);

    const r = await sweepOrphans(createR2SweepIO(), { now: NOW });
    const deletes = mockSend.mock.calls
      .map((c) => c[0])
      .filter((c): c is DeleteObjectsCommand => c instanceof DeleteObjectsCommand);
    expect(deletes).toHaveLength(1);
    expect(deletes[0]?.input.Delete?.Objects).toEqual([{ Key: 'originals/unassigned/orph1.webp' }]);
    expect(r.deleted).toBe(1);
    expect(r.young).toBe(1);
    expect(r.live).toBe(3);
  });
});
