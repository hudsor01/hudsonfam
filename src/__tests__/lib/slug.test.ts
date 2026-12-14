// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { slugify, RESERVED_SLUGS, isReservedSlug, pickSlug } from '@/lib/slug';
import { FEATURED_SLUG } from '@/lib/featured';

describe('slugify (DATA-03)', () => {
  it('lowercases and dashes words and digits', () => {
    expect(slugify('Summer Trip 2026')).toBe('summer-trip-2026');
  });

  it('folds diacritics to ASCII', () => {
    expect(slugify('Mémorial')).toBe('memorial');
    expect(slugify('Crème Brûlée Night')).toBe('creme-brulee-night');
  });

  it('trims whitespace and punctuation at the edges', () => {
    expect(slugify('  Featured! ')).toBe('featured');
    expect(slugify('--Hello,   World--')).toBe('hello-world');
  });

  it('falls back to "album" when nothing usable remains', () => {
    expect(slugify('🎉🎉')).toBe('album');
    expect(slugify('!!!')).toBe('album');
    expect(slugify('')).toBe('album');
  });

  it('caps the slug at 60 characters', () => {
    expect(slugify('a'.repeat(80))).toHaveLength(60);
  });

  it('never ends with a dash after the cap', () => {
    const slug = slugify('x'.repeat(59) + ' y');
    expect(slug.endsWith('-')).toBe(false);
    expect(slug).toBe('x'.repeat(59));
  });

  it('only emits [a-z0-9-]', () => {
    expect(slugify('Ünïcödé — Ölé ✓ 42')).toMatch(/^[a-z0-9-]+$/);
  });
});

describe('isReservedSlug', () => {
  it('reserves the surface slugs', () => {
    expect(RESERVED_SLUGS).toContain(FEATURED_SLUG);
    expect(isReservedSlug('featured')).toBe(true);
    expect(isReservedSlug('memorial')).toBe(true);
  });

  it('matches exactly', () => {
    expect(isReservedSlug('featured-2')).toBe(false);
    expect(isReservedSlug('family')).toBe(false);
  });

  it('catches case, accent and punctuation variants once slugified', () => {
    expect(isReservedSlug(slugify('FEATURED'))).toBe(true);
    expect(isReservedSlug(slugify('Mémorial!'))).toBe(true);
  });
});

describe('pickSlug', () => {
  it('keeps a free base', () => {
    expect(pickSlug('trip', new Set())).toBe('trip');
  });

  it('suffixes -2 when the base is taken', () => {
    expect(pickSlug('trip', new Set(['trip']))).toBe('trip-2');
  });

  it('takes the lowest free suffix', () => {
    expect(pickSlug('trip', new Set(['trip', 'trip-2', 'trip-4']))).toBe('trip-3');
  });

  it('ignores unrelated slugs that share the prefix', () => {
    expect(pickSlug('trip', new Set(['tripod', 'trip-planning']))).toBe('trip');
  });
});
