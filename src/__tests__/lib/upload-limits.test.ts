// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import {
  chicagoDayStart,
  nextChicagoDayStart,
  checkUploadLimits,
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
  return { db: { photo: { count } } as UploadCountClient, count };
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
