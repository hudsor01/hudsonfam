// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { nextSortOrder, mergeOrder } from '@/lib/sort-order';

describe('nextSortOrder (DATA-01)', () => {
  it('starts an empty collection at 0', () => {
    expect(nextSortOrder(null)).toBe(0);
    expect(nextSortOrder(undefined)).toBe(0);
  });

  it('returns one past the highest position', () => {
    expect(nextSortOrder(0)).toBe(1);
    expect(nextSortOrder(4)).toBe(5);
  });

  it('uses the max, not the member count, after a removal (members 0, 1, 3)', () => {
    expect(nextSortOrder(Math.max(0, 1, 3))).toBe(4);
  });
});

describe('mergeOrder (slot-preserving reorder, Pitfall 5)', () => {
  it('moves supplied ids into the slots they already hold and keeps the rest', () => {
    expect(mergeOrder(['a', 't', 'b', 'c'], ['c', 'b'])).toEqual(['a', 't', 'c', 'b']);
  });

  it('keeps a trashed member in its slot when every visible member moves', () => {
    expect(mergeOrder(['a', 't', 'b', 'c'], ['c', 'b', 'a'])).toEqual(['c', 't', 'b', 'a']);
  });

  it('swaps a full list', () => {
    expect(mergeOrder(['a', 'b'], ['b', 'a'])).toEqual(['b', 'a']);
  });

  it('returns the current order when the supplied order matches it', () => {
    expect(mergeOrder(['a', 't', 'b'], ['a', 'b'])).toEqual(['a', 't', 'b']);
  });

  it('does not mutate its inputs', () => {
    const current = ['a', 'b', 'c'];
    const supplied = ['c', 'a'];
    mergeOrder(current, supplied);
    expect(current).toEqual(['a', 'b', 'c']);
    expect(supplied).toEqual(['c', 'a']);
  });

  it('throws on a supplied id that is not a member', () => {
    expect(() => mergeOrder(['a', 'b'], ['a', 'x'])).toThrow(/not a member/);
  });

  it('throws on duplicate supplied ids', () => {
    expect(() => mergeOrder(['a', 'b'], ['a', 'a'])).toThrow(/duplicate/);
  });
});
