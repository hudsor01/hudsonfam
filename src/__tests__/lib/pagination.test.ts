import { describe, it, expect } from 'vitest';
import {
  DASHBOARD_PAGE_SIZE,
  pageHref,
  pageItems,
  parsePageParam,
  totalPagesFor,
} from '@/lib/pagination';

describe('DASHBOARD_PAGE_SIZE', () => {
  it('is 48', () => {
    expect(DASHBOARD_PAGE_SIZE).toBe(48);
  });
});

describe('parsePageParam', () => {
  it.each([
    [undefined, 1],
    ['3', 3],
    ['1', 1],
    ['0', 1],
    ['-2', 1],
    ['abc', 1],
    ['2.5', 1],
    ['', 1],
    [['4', '5'], 4],
    [[], 1],
  ] as const)('%j -> %d', (raw, expected) => {
    expect(parsePageParam(raw as string | string[] | undefined)).toBe(expected);
  });
});

describe('totalPagesFor', () => {
  it.each([
    [0, 1],
    [1, 1],
    [48, 1],
    [49, 2],
    [96, 2],
    [97, 3],
  ])('%d items -> %d pages', (total, expected) => {
    expect(totalPagesFor(total)).toBe(expected);
  });

  it('honours a custom page size', () => {
    expect(totalPagesFor(10, 3)).toBe(4);
  });
});

describe('pageItems', () => {
  it('lists every page when there are 7 or fewer', () => {
    expect(pageItems(1, 1)).toEqual([1]);
    expect(pageItems(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('collapses both sides around a middle page', () => {
    expect(pageItems(5, 10)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
  });

  it('drops an ellipsis that would hide no page', () => {
    expect(pageItems(1, 10)).toEqual([1, 2, 'ellipsis', 10]);
    expect(pageItems(2, 10)).toEqual([1, 2, 3, 'ellipsis', 10]);
    expect(pageItems(3, 10)).toEqual([1, 2, 3, 4, 'ellipsis', 10]);
    expect(pageItems(9, 10)).toEqual([1, 'ellipsis', 8, 9, 10]);
    expect(pageItems(10, 10)).toEqual([1, 'ellipsis', 9, 10]);
  });

  it('never repeats a page', () => {
    for (let p = 1; p <= 20; p++) {
      const numbers = pageItems(p, 20).filter((i) => i !== 'ellipsis');
      expect(new Set(numbers).size).toBe(numbers.length);
      expect(numbers).toContain(p);
      expect(numbers[0]).toBe(1);
      expect(numbers[numbers.length - 1]).toBe(20);
    }
  });
});

describe('pageHref', () => {
  it('links page 1 to the bare path', () => {
    expect(pageHref('/dashboard/photos', 1)).toBe('/dashboard/photos');
  });

  it('adds ?page= for later pages', () => {
    expect(pageHref('/dashboard/photos', 3)).toBe('/dashboard/photos?page=3');
  });

  it('keeps a filter on page 1 (no page param)', () => {
    expect(pageHref('/dashboard/photos?alt=review', 1)).toBe('/dashboard/photos?alt=review');
  });

  it('appends page with & when the base path already has a query', () => {
    expect(pageHref('/dashboard/photos?alt=review', 2)).toBe('/dashboard/photos?alt=review&page=2');
  });
});
