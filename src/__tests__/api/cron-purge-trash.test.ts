// @vitest-environment node
//
// DATA-06 / D-07, D-09: the daily Trash purge cron. Vercel Cron sends
// `Authorization: Bearer $CRON_SECRET`; the route compares it in constant time,
// fails closed when CRON_SECRET is unset, never caches and returns counts only.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import type { SweepResult } from '@/lib/r2-sweep';

const mockPurgeExpiredTrash = vi.fn();
const mockRevalidateTag = vi.fn();
const mockUpdateTag = vi.fn();
const mockSweepOrphans = vi.fn();
const SWEEP_IO = { sentinel: 'sweep-io' };
const mockCreateR2SweepIO = vi.fn(() => SWEEP_IO);

// DATA-08: spy on cache invalidation (the real revalidateTag needs a request store).
vi.mock('next/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/cache')>()),
  revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
  updateTag: (...args: unknown[]) => mockUpdateTag(...args),
}));

vi.mock('@/lib/trash', () => ({
  purgeExpiredTrash: (...args: unknown[]) => mockPurgeExpiredTrash(...args),
}));

vi.mock('@/lib/r2-sweep', () => ({
  sweepOrphans: (...args: unknown[]) => mockSweepOrphans(...args),
  createR2SweepIO: () => mockCreateR2SweepIO(),
}));

const mockPurgeExpiredShared = vi.fn();
vi.mock('@/lib/shared-items', () => ({ purgeExpiredShared: () => mockPurgeExpiredShared() }));

const mockRecordCleanupSuccess = vi.fn();
vi.mock('@/lib/cleanup-heartbeat', () => ({
  recordCleanupSuccess: () => mockRecordCleanupSuccess(),
}));

import * as route from '@/app/api/cron/purge-trash/route';

// Test-only value; never a real secret.
const TEST_SECRET = 'test-only-cron-secret-0123456789';
const URL = 'http://localhost/api/cron/purge-trash';

function call(authorization?: string) {
  const headers = new Headers();
  if (authorization !== undefined) headers.set('authorization', authorization);
  return route.GET(new NextRequest(URL, { headers }));
}

async function expectUnauthorized(res: Response) {
  expect(res.status).toBe(401);
  expect(res.headers.get('Cache-Control')).toContain('no-store');
  expect(await res.json()).toEqual({ error: 'Unauthorized' });
  expect(mockPurgeExpiredTrash).not.toHaveBeenCalled();
  expect(mockPurgeExpiredShared).not.toHaveBeenCalled();
  expect(mockRevalidateTag).not.toHaveBeenCalled();
  expect(mockSweepOrphans).not.toHaveBeenCalled();
  expect(mockCreateR2SweepIO).not.toHaveBeenCalled();
  expect(mockRecordCleanupSuccess).not.toHaveBeenCalled();
}

// IN-02: typed, so the fixture can only take shapes the real sweep returns.
const SWEEP_RESULT: SweepResult = {
  dryRun: false,
  scanned: 40,
  unparsed: 0,
  young: 1,
  live: 36,
  referenced: 0,
  candidates: 3,
  deleted: 3,
  failed: 0,
  errorCodes: [],
  complete: true,
  aborted: null,
  byPrefix: { originals: 1, derived: 2 },
  byAge: { '2d-7d': 0, '7d-30d': 0, '30d+': 3 },
};
const SWEEP_SUMMARY = {
  dryRun: false,
  scanned: 40,
  candidates: 3,
  deleted: 3,
  failed: 0,
  errorCodes: [],
  complete: true,
  aborted: null,
};

const ORIGINAL = process.env.CRON_SECRET;

beforeEach(() => {
  vi.clearAllMocks();
  mockPurgeExpiredTrash.mockResolvedValue({ purged: 3, failed: 1, remaining: 0 });
  mockPurgeExpiredShared.mockResolvedValue({ purged: 0, failed: 0 });
  mockSweepOrphans.mockResolvedValue(SWEEP_RESULT);
  mockRecordCleanupSuccess.mockResolvedValue(undefined);
  vi.spyOn(console, 'info').mockImplementation(() => {});
  // Default: the production deployment (real deletes). WR-02 tests override it.
  vi.stubEnv('VERCEL_ENV', 'production');
});

afterEach(() => {
  vi.unstubAllEnvs();
  if (ORIGINAL === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = ORIGINAL;
  vi.restoreAllMocks();
});

describe('GET /api/cron/purge-trash with CRON_SECRET unset (fail closed)', () => {
  beforeEach(() => {
    delete process.env.CRON_SECRET;
  });

  it.each([undefined, '', 'Bearer ', 'Bearer undefined', 'Bearer null'])(
    'rejects authorization %j',
    async (authorization) => {
      await expectUnauthorized(await call(authorization));
    },
  );

  it('rejects when CRON_SECRET is an empty string', async () => {
    process.env.CRON_SECRET = '';
    await expectUnauthorized(await call('Bearer '));
  });
});

describe('GET /api/cron/purge-trash with CRON_SECRET set', () => {
  beforeEach(() => {
    process.env.CRON_SECRET = TEST_SECRET;
  });

  it('rejects a missing header', async () => {
    await expectUnauthorized(await call());
  });

  it('rejects a wrong secret of the same length', async () => {
    const wrong = TEST_SECRET.slice(0, -1) + (TEST_SECRET.endsWith('9') ? '8' : '9');
    await expectUnauthorized(await call(`Bearer ${wrong}`));
  });

  it.each([
    ['a shorter secret', `Bearer ${TEST_SECRET.slice(0, 8)}`],
    ['a longer secret', `Bearer ${TEST_SECRET}x`],
    ['the bare secret without the scheme', TEST_SECRET],
    ['a different scheme', `Basic ${TEST_SECRET}`],
  ])('rejects %s', async (_label, authorization) => {
    await expectUnauthorized(await call(authorization));
  });

  it('purges expired Trash and returns counts only, never cached', async () => {
    const res = await call(`Bearer ${TEST_SECRET}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(await res.json()).toEqual({ purged: 3, failed: 1, remaining: 0, sweep: SWEEP_SUMMARY });
    expect(mockPurgeExpiredTrash).toHaveBeenCalledTimes(1);
    // The cutoff is computed server-side; nothing from the request is passed in.
    expect(mockPurgeExpiredTrash).toHaveBeenCalledWith();
  });

  it('ignores query parameters', async () => {
    const headers = new Headers({ authorization: `Bearer ${TEST_SECRET}` });
    const res = await route.GET(new NextRequest(`${URL}?olderThan=2000-01-01&limit=100000`, { headers }));
    expect(res.status).toBe(200);
    expect(mockPurgeExpiredTrash).toHaveBeenCalledWith();
  });

  it('expires the public photo cache with revalidateTag(tag, { expire: 0 }) when photos were purged (DATA-08)', async () => {
    const res = await call(`Bearer ${TEST_SECRET}`);
    expect(res.status).toBe(200);
    expect(mockRevalidateTag).toHaveBeenCalledTimes(1);
    expect(mockRevalidateTag).toHaveBeenCalledWith('public-photos', { expire: 0 });
    // Route handlers cannot use updateTag (it throws outside a Server Action).
    expect(mockUpdateTag).not.toHaveBeenCalled();
  });

  it('leaves the cache alone when nothing was purged', async () => {
    mockPurgeExpiredTrash.mockResolvedValue({ purged: 0, failed: 0, remaining: 0 });
    const res = await call(`Bearer ${TEST_SECRET}`);
    expect(res.status).toBe(200);
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it('logs the counts and never the secret or the header', async () => {
    const info = vi.mocked(console.info);
    await call(`Bearer ${TEST_SECRET}`);
    expect(info).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith('purge-trash', {
      purged: 3,
      failed: 1,
      remaining: 0,
      sweep: SWEEP_SUMMARY,
    });
    expect(JSON.stringify(info.mock.calls)).not.toContain(TEST_SECRET);
  });

  it('runs the sweep once, after the purge, with the R2 adapter; production deletes for real', async () => {
    await call(`Bearer ${TEST_SECRET}`);
    expect(mockSweepOrphans).toHaveBeenCalledTimes(1);
    expect(mockSweepOrphans).toHaveBeenCalledWith(SWEEP_IO, { dryRun: false });
    expect(mockPurgeExpiredTrash.mock.invocationCallOrder[0]).toBeLessThan(
      mockSweepOrphans.mock.invocationCallOrder[0],
    );
  });

  // 50 WR-02: a non-production deployment (or next dev / next start) may pair a
  // branch database with the production bucket, so it only ever counts.
  it.each([
    ['preview', 'preview'],
    ['development', 'development'],
    ['unset (next dev / next start)', undefined],
    ['an unexpected value', 'Production'],
  ])('VERCEL_ENV %s runs the sweep as a dry run and reports it', async (_label, value) => {
    vi.stubEnv('VERCEL_ENV', value);
    mockSweepOrphans.mockResolvedValue({ ...SWEEP_RESULT, dryRun: true, deleted: 0 });
    const res = await call(`Bearer ${TEST_SECRET}`);
    expect(res.status).toBe(200);
    expect(mockSweepOrphans).toHaveBeenCalledWith(SWEEP_IO, { dryRun: true });
    expect((await res.json()).sweep).toEqual({ ...SWEEP_SUMMARY, dryRun: true, deleted: 0 });
  });

  // 50 WR-04: aborts and delete failures reach error level with codes, never keys.
  it.each(['orphan_ratio', 'no_photos'] as const)(
    'logs a %s abort at error level with counts only',
    async (reason) => {
      const err = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockSweepOrphans.mockResolvedValue({ ...SWEEP_RESULT, deleted: 0, aborted: reason });
      const res = await call(`Bearer ${TEST_SECRET}`);
      expect(res.status).toBe(200);
      expect((await res.json()).sweep).toEqual({ ...SWEEP_SUMMARY, deleted: 0, aborted: reason });
      expect(err).toHaveBeenCalledTimes(1);
      expect(err).toHaveBeenCalledWith('purge-trash: orphan sweep aborted', {
        reason,
        candidates: 3,
        scanned: 40,
        dryRun: false,
      });
    },
  );

  it('logs delete failures at error level and returns their error codes', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockSweepOrphans.mockResolvedValue({
      ...SWEEP_RESULT,
      deleted: 1,
      failed: 2,
      errorCodes: ['AccessDenied', 'InternalError'],
    });
    const res = await call(`Bearer ${TEST_SECRET}`);
    expect((await res.json()).sweep).toEqual({
      ...SWEEP_SUMMARY,
      deleted: 1,
      failed: 2,
      errorCodes: ['AccessDenied', 'InternalError'],
    });
    expect(err).toHaveBeenCalledTimes(1);
    expect(err).toHaveBeenCalledWith('purge-trash: orphan sweep delete failures', {
      failed: 2,
      deleted: 1,
      errorCodes: ['AccessDenied', 'InternalError'],
    });
  });

  it('logs nothing at error level for a clean sweep', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await call(`Bearer ${TEST_SECRET}`);
    expect(err).not.toHaveBeenCalled();
  });

  it('runs the sweep even when nothing was purged', async () => {
    mockPurgeExpiredTrash.mockResolvedValue({ purged: 0, failed: 0, remaining: 0 });
    const res = await call(`Bearer ${TEST_SECRET}`);
    expect(mockSweepOrphans).toHaveBeenCalledTimes(1);
    expect((await res.json()).sweep).toEqual(SWEEP_SUMMARY);
  });

  it('keeps the purge counts, returns sweep null and logs only a code when the sweep fails', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockSweepOrphans.mockRejectedValue(
      Object.assign(new Error('secret-detail originals/zz/abc.webp'), { name: 'S3ServiceException' }),
    );
    const res = await call(`Bearer ${TEST_SECRET}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(await res.json()).toEqual({ purged: 3, failed: 1, remaining: 0, sweep: null });
    expect(err).toHaveBeenCalledTimes(1);
    expect(err).toHaveBeenCalledWith('purge-trash: orphan sweep failed', { code: 'S3ServiceException' });
    expect(JSON.stringify(err.mock.calls)).not.toContain('originals/');
    expect(JSON.stringify(err.mock.calls)).not.toContain('secret-detail');
    expect(mockRevalidateTag).toHaveBeenCalledTimes(1);
  });

  // 50 IN-08: a failed purge still runs the sweep and answers 500 no-store.
  it('answers 500 no-store with a sanitized code when the purge throws, and still runs the sweep', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockPurgeExpiredTrash.mockRejectedValue(
      Object.assign(new Error('connect to db.host.example failed'), { code: 'P1001' }),
    );
    const res = await call(`Bearer ${TEST_SECRET}`);
    expect(res.status).toBe(500);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(await res.json()).toEqual({ error: 'Purge failed', code: 'P1001', sweep: SWEEP_SUMMARY });
    expect(mockSweepOrphans).toHaveBeenCalledTimes(1);
    expect(err).toHaveBeenCalledWith('purge-trash: purge failed', { code: 'P1001' });
    expect(JSON.stringify(err.mock.calls)).not.toContain('host.example');
    // Rows may have been purged before the failure: the public cache is expired.
    expect(mockRevalidateTag).toHaveBeenCalledWith('public-photos', { expire: 0 });
  });

  it('answers 500 no-store with sweep null when both the purge and the sweep throw', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockPurgeExpiredTrash.mockRejectedValue(Object.assign(new Error('db'), { code: 'P1001' }));
    mockSweepOrphans.mockRejectedValue(Object.assign(new Error('r2'), { name: 'S3ServiceException' }));
    const res = await call(`Bearer ${TEST_SECRET}`);
    expect(res.status).toBe(500);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(await res.json()).toEqual({ error: 'Purge failed', code: 'P1001', sweep: null });
  });

  it('puts no R2 key in any log or in the response, even if the sweep result carried keys', async () => {
    const KEY = 'originals/unassigned/leak-me.webp';
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockSweepOrphans.mockResolvedValue({ ...SWEEP_RESULT, keys: [KEY], byPrefix: { [KEY]: 1 } });
    const res = await call(`Bearer ${TEST_SECRET}`);
    const body = JSON.stringify(await res.json());
    const logs = JSON.stringify([
      ...vi.mocked(console.info).mock.calls,
      ...vi.mocked(console.error).mock.calls,
    ]);
    expect(body).not.toContain('leak-me');
    expect(logs).not.toContain('leak-me');
  });
});

describe('cleanup heartbeat (read by the daily check)', () => {
  beforeEach(() => {
    process.env.CRON_SECRET = TEST_SECRET;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockPurgeExpiredTrash.mockResolvedValue({ purged: 3, failed: 0, remaining: 0 });
  });

  it('records a success after a clean run', async () => {
    await call(`Bearer ${TEST_SECRET}`);
    expect(mockRecordCleanupSuccess).toHaveBeenCalledTimes(1);
    expect(mockSweepOrphans.mock.invocationCallOrder[0]).toBeLessThan(
      mockRecordCleanupSuccess.mock.invocationCallOrder[0],
    );
  });

  it.each<[string, () => void]>([
    ['the purge fails', () => mockPurgeExpiredTrash.mockRejectedValue(new Error('db'))],
    ['the sweep fails', () => mockSweepOrphans.mockRejectedValue(new Error('r2'))],
    ['the sweep aborts', () => mockSweepOrphans.mockResolvedValue({ ...SWEEP_RESULT, aborted: 'no_photos' })],
    ['a photo cannot be purged', () => mockPurgeExpiredTrash.mockResolvedValue({ purged: 3, failed: 1, remaining: 0 })],
    ['an orphan delete fails', () => mockSweepOrphans.mockResolvedValue({ ...SWEEP_RESULT, failed: 1 })],
    ['it is not production', () => vi.stubEnv('VERCEL_ENV', 'preview')],
  ])('records nothing when %s', async (_label, arrange) => {
    arrange();
    await call(`Bearer ${TEST_SECRET}`);
    expect(mockRecordCleanupSuccess).not.toHaveBeenCalled();
  });

  it('still reports the purge when the heartbeat cannot be written', async () => {
    mockRecordCleanupSuccess.mockRejectedValue(Object.assign(new Error('host.example'), { name: 'AccessDenied' }));
    const res = await call(`Bearer ${TEST_SECRET}`);
    expect(res.status).toBe(200);
    expect(console.error).toHaveBeenCalledWith('purge-trash: heartbeat failed', { code: 'AccessDenied' });
  });
});

describe('route module shape', () => {
  it('exports only GET (no POST, no dynamic segment config)', () => {
    expect(Object.keys(route).sort()).toEqual(['GET']);
  });
});

describe('vercel.json cron schedule', () => {
  it('declares the purge at 06:17 UTC and the owner reminder at 14:00 UTC, each once a day', () => {
    const config = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8'));
    expect(config.crons).toEqual([
      { path: '/api/cron/purge-trash', schedule: '17 6 * * *' },
      { path: '/api/cron/waiting', schedule: '0 14 * * *' },
    ]);
  });
});
