// @vitest-environment node
//
// DATA-06 / D-07, D-09: the daily Trash purge cron. Vercel Cron sends
// `Authorization: Bearer $CRON_SECRET`; the route compares it in constant time,
// fails closed when CRON_SECRET is unset, never caches and returns counts only.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';

const mockPurgeExpiredTrash = vi.fn();

vi.mock('@/lib/trash', () => ({
  purgeExpiredTrash: (...args: unknown[]) => mockPurgeExpiredTrash(...args),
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
}

const ORIGINAL = process.env.CRON_SECRET;

beforeEach(() => {
  vi.clearAllMocks();
  mockPurgeExpiredTrash.mockResolvedValue({ purged: 3, failed: 1, remaining: 0 });
  vi.spyOn(console, 'info').mockImplementation(() => {});
});

afterEach(() => {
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
    expect(await res.json()).toEqual({ purged: 3, failed: 1, remaining: 0 });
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

  it('logs the counts and never the secret or the header', async () => {
    const info = vi.mocked(console.info);
    await call(`Bearer ${TEST_SECRET}`);
    expect(info).toHaveBeenCalledWith('purge-trash', { purged: 3, failed: 1, remaining: 0 });
    expect(JSON.stringify(info.mock.calls)).not.toContain(TEST_SECRET);
  });
});

describe('route module shape', () => {
  it('exports only GET (no POST, no dynamic segment config)', () => {
    expect(Object.keys(route).sort()).toEqual(['GET']);
  });
});

describe('vercel.json cron schedule', () => {
  it('declares exactly one daily cron for the purge route at 06:17 UTC', () => {
    const config = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8'));
    expect(config.crons).toEqual([{ path: '/api/cron/purge-trash', schedule: '17 6 * * *' }]);
  });
});
