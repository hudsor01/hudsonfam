// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import {
  chicagoDayStart,
  nextChicagoDayStart,
  checkUploadLimits,
  recordUnusableUpload,
  type UploadCountClient,
} from '@/lib/upload-limits';
import { UPLOAD_COPY } from '@/lib/upload-constants';

describe('chicagoDayStart', () => {
  it.each([
    ['2026-12-11T05:59:59Z', '2026-12-10T06:00:00.000Z'],
    ['2026-12-11T06:00:00Z', '2026-12-11T06:00:00.000Z'],
    ['2026-03-08T08:30:00Z', '2026-03-08T06:00:00.000Z'],
    ['2026-03-09T12:00:00Z', '2026-03-09T05:00:00.000Z'],
    ['2026-11-01T06:30:00Z', '2026-11-01T05:00:00.000Z'],
    ['2026-11-02T06:30:00Z', '2026-11-02T06:00:00.000Z'],
  ])('%s -> %s', (now, expected) => {
    expect(chicagoDayStart(new Date(now)).toISOString()).toBe(expected);
  });
});

describe('nextChicagoDayStart', () => {
  it.each([
    ['2026-12-11T05:59:59Z', '2026-12-11T06:00:00.000Z'],
    ['2026-03-08T08:30:00Z', '2026-03-09T05:00:00.000Z'],
    ['2026-10-31T12:00:00Z', '2026-11-01T05:00:00.000Z'],
  ])('%s -> %s', (now, expected) => {
    expect(nextChicagoDayStart(new Date(now)).toISOString()).toBe(expected);
  });
});

function fake(...counts: number[]) {
  const count = vi.fn();
  for (const c of counts) count.mockResolvedValueOnce(c);
  const findUnique = vi.fn().mockResolvedValue(null);
  const $queryRaw = vi.fn().mockResolvedValue([{ count: 1 }]);
  const db = {
    photo: { count },
    rateLimit: { findUnique },
    $queryRaw,
  } as unknown as UploadCountClient;
  return { db, count, findUnique, $queryRaw };
}

const now = new Date('2026-12-11T05:59:00Z');

describe('checkUploadLimits', () => {
  it('member at burst cap', async () => {
    const { db, count } = fake(30);
    expect(await checkUploadLimits(db, { id: 'u1', role: 'member' }, now)).toEqual({
      error: UPLOAD_COPY.burstLimit,
      code: 'burst_limit',
      retryAfterSeconds: 60,
    });
    expect(count).toHaveBeenCalledTimes(1);
  });

  it('member at daily cap', async () => {
    const { db } = fake(29, 300);
    expect(await checkUploadLimits(db, { id: 'u1', role: 'member' }, now)).toEqual({
      error: UPLOAD_COPY.dailyLimit,
      code: 'daily_limit',
      retryAfterSeconds: 60,
    });
  });

  it('member under both caps', async () => {
    const { db } = fake(29, 299);
    expect(await checkUploadLimits(db, { id: 'u1', role: 'member' }, now)).toBeNull();
  });

  it('admin has the daily cap', async () => {
    const { db } = fake(0, 300);
    const r = await checkUploadLimits(db, { id: 'a1', role: 'admin' }, now);
    expect(r?.code).toBe('daily_limit');
  });

  it('owner hits burst cap', async () => {
    const { db } = fake(30);
    const r = await checkUploadLimits(db, { id: 'o1', role: 'owner' }, now);
    expect(r?.code).toBe('burst_limit');
  });

  it('owner skips daily cap', async () => {
    const { db, count } = fake(0);
    expect(await checkUploadLimits(db, { id: 'o1', role: 'owner' }, now)).toBeNull();
    expect(count).toHaveBeenCalledTimes(1);
  });

  it('unusable files today add to the stored photos', async () => {
    const { db, findUnique } = fake(0, 200);
    findUnique.mockResolvedValue({ count: 100, lastRequest: BigInt(now.getTime() + 1) });
    const r = await checkUploadLimits(db, { id: 'u1', role: 'member' }, now);
    expect(r?.code).toBe('daily_limit');
    expect(findUnique).toHaveBeenCalledWith({ where: { key: 'upload|u1|day' } });
  });

  it("yesterday's unusable files no longer count", async () => {
    const { db, findUnique } = fake(0, 200);
    findUnique.mockResolvedValue({ count: 100, lastRequest: BigInt(now.getTime()) });
    expect(await checkUploadLimits(db, { id: 'u1', role: 'member' }, now)).toBeNull();
  });

  it.each([
    [30, undefined],
    [31, 'burst_limit'],
  ])('attempt %i in the minute -> %s', async (n, code) => {
    const { db, $queryRaw } = fake(0);
    $queryRaw.mockResolvedValue([{ count: n }]);
    const r = await checkUploadLimits(db, { id: 'o1', role: 'owner' }, now);
    expect(r?.code).toBe(code);
    // key, then the window end one minute from now
    expect($queryRaw.mock.calls[0][2]).toBe('upload|o1|minute');
    expect($queryRaw.mock.calls[0][3]).toBe(BigInt(now.getTime() + 60_000));
  });

  it('an unusable file is kept until the next Chicago midnight', async () => {
    const { db, $queryRaw } = fake();
    await recordUnusableUpload(db, 'u1', now);
    expect($queryRaw.mock.calls[0][2]).toBe('upload|u1|day');
    expect($queryRaw.mock.calls[0][3]).toBe(BigInt(nextChicagoDayStart(now).getTime()));
  });

  it('count windows', async () => {
    const { db, count } = fake(0, 0);
    await checkUploadLimits(db, { id: 'u1', role: 'member' }, now);
    expect(count).toHaveBeenNthCalledWith(1, {
      where: {
        uploadedById: 'u1',
        createdAt: { gte: new Date(now.getTime() - 60000) },
      },
    });
    expect(count).toHaveBeenNthCalledWith(2, {
      where: { uploadedById: 'u1', createdAt: { gte: chicagoDayStart(now) } },
    });
  });
});
