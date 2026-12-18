import { describe, it, expect } from 'vitest';
import {
  NOT_DELETED,
  PUBLIC_PHOTO,
  TRASHED,
  TRASH_RETENTION_DAYS,
  trashCutoff,
  daysLeft,
} from '@/lib/soft-delete';

const DAY_MS = 24 * 60 * 60 * 1000;
const now = new Date('2026-12-14T18:00:00.000Z');

describe('soft-delete filter constants', () => {
  it('NOT_DELETED matches rows with no deletion timestamp', () => {
    expect(NOT_DELETED).toEqual({ deletedAt: null });
  });

  it('PUBLIC_PHOTO matches published, non-deleted photos', () => {
    expect(PUBLIC_PHOTO).toEqual({ published: true, deletedAt: null });
  });

  it('TRASHED matches rows with a deletion timestamp', () => {
    expect(TRASHED).toEqual({ deletedAt: { not: null } });
  });

  it('keeps trashed photos for 30 days (D-07)', () => {
    expect(TRASH_RETENTION_DAYS).toBe(30);
  });
});

describe('trashCutoff', () => {
  it('is exactly 30 days before now, to the millisecond', () => {
    expect(trashCutoff(now).getTime()).toBe(now.getTime() - 30 * DAY_MS);
  });
});

describe('daysLeft', () => {
  it('is 30 for a photo deleted just now', () => {
    expect(daysLeft(now, now)).toBe(30);
  });

  it('is 1 for a photo deleted 29.5 days ago', () => {
    expect(daysLeft(new Date(now.getTime() - 29.5 * DAY_MS), now)).toBe(1);
  });

  it('is 0 for a photo deleted exactly 30 days ago', () => {
    expect(daysLeft(new Date(now.getTime() - 30 * DAY_MS), now)).toBe(0);
  });

  it('never goes negative (deleted 40 days ago)', () => {
    expect(daysLeft(new Date(now.getTime() - 40 * DAY_MS), now)).toBe(0);
  });
});
