import { describe, it, expect } from 'vitest';
import { parseTakenAt, exifDateToTakenAt } from '@/lib/taken-at';

const now = new Date('2026-12-11T00:00:00Z');

describe('parseTakenAt', () => {
  it('stores wall clock as UTC label', () => {
    expect(parseTakenAt('2024-07-04T09:15:30', now)).toEqual(
      new Date('2024-07-04T09:15:30.000Z'),
    );
  });

  it.each([
    null,
    undefined,
    '',
    '2024-07-04 09:15:30',
    '2024-07-04T09:15:30Z',
    '2024-07-04T09:15',
    '2024-02-30T10:00:00',
    '2024-13-01T00:00:00',
    '1899-12-31T23:59:59',
    'garbage',
    '2026-12-12T00:00:01',
  ])('rejects %s', (raw) => {
    expect(parseTakenAt(raw, now)).toBeNull();
  });

  it('accepts lower bound', () => {
    expect(parseTakenAt('1900-01-01T00:00:00', now)).toEqual(
      new Date('1900-01-01T00:00:00.000Z'),
    );
  });

  it('accepts now + 1 day exactly', () => {
    expect(parseTakenAt('2026-12-12T00:00:00', now)).toEqual(
      new Date('2026-12-12T00:00:00.000Z'),
    );
  });
});

describe('exifDateToTakenAt', () => {
  it.each([
    ['2024:07:04 09:15:30', '2024-07-04T09:15:30'],
    ['2024:07:04 09:15:30\0', '2024-07-04T09:15:30'],
    ['  2024:07:04 09:15:30 \0', '2024-07-04T09:15:30'],
  ])('reformats %j', (raw, expected) => {
    expect(exifDateToTakenAt(raw)).toBe(expected);
  });

  it.each([
    '0000:00:00 00:00:00',
    '    :  :     :  :  ',
    '',
    undefined,
    null,
    1720084530,
    new Date(),
    '2024-07-04T09:15:30',
  ])('returns null for %s', (raw) => {
    expect(exifDateToTakenAt(raw)).toBeNull();
  });
});
