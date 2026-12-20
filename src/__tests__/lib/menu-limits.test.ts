import { describe, it, expect } from 'vitest';
import {
  MENU_FULL_MESSAGE,
  MENU_TRIMMED_MESSAGE,
  MENU_MAX_ITEMS,
  MENU_SLUG_MAX,
  isMenuSlug,
  sanitizeMenuSlugs,
} from '@/lib/menu-limits';

describe('isMenuSlug', () => {
  it('accepts strings of length 1..MENU_SLUG_MAX only', () => {
    expect(isMenuSlug('a')).toBe(true);
    expect(isMenuSlug('x'.repeat(MENU_SLUG_MAX))).toBe(true);
    expect(isMenuSlug('')).toBe(false);
    expect(isMenuSlug('x'.repeat(MENU_SLUG_MAX + 1))).toBe(false);
    expect(isMenuSlug(5)).toBe(false);
    expect(isMenuSlug(null)).toBe(false);
  });
});

describe('sanitizeMenuSlugs', () => {
  it('drops bad entries, dedupes, keeps first-seen order', () => {
    expect(
      sanitizeMenuSlugs(['a', 5, '', 'x'.repeat(MENU_SLUG_MAX + 1), 'b', 'a', null]),
    ).toEqual(['a', 'b']);
  });

  it('caps at MENU_MAX_ITEMS keeping the first ones', () => {
    const input = Array.from({ length: 600 }, (_, i) => `s${i}`);
    const out = sanitizeMenuSlugs(input);
    expect(out).toHaveLength(MENU_MAX_ITEMS);
    expect(out[0]).toBe('s0');
    expect(out[MENU_MAX_ITEMS - 1]).toBe(`s${MENU_MAX_ITEMS - 1}`);
  });

  it('full message mentions the cap', () => {
    expect(MENU_FULL_MESSAGE).toContain(String(MENU_MAX_ITEMS));
  });

  it('trimmed message mentions the cap', () => {
    expect(MENU_TRIMMED_MESSAGE).toContain(String(MENU_MAX_ITEMS));
  });
});
