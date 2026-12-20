// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getRecipeBySlugMock } = vi.hoisted(() => ({ getRecipeBySlugMock: vi.fn() }));

vi.mock('@/lib/recipes', () => ({ getRecipeBySlug: getRecipeBySlugMock }));

import { MENU_MAX_ITEMS, MENU_RAW_MAX } from '@/lib/menu-limits';
import { getMenuRecipes } from '@/app/(public)/my-menu/actions';

function recipe(slug: string) {
  return {
    slug,
    frontmatter: {
      title: `T-${slug}`,
      category: 'dinner',
      ingredients: ['a'],
      instructions: ['b'],
    },
  };
}

describe('getMenuRecipes input validation (AUTHZ-07)', () => {
  beforeEach(() => {
    getRecipeBySlugMock.mockReset();
    getRecipeBySlugMock.mockImplementation(async (s: string) => recipe(s));
  });

  it.each([
    ['a string', 'x' as never],
    ['more than MENU_RAW_MAX entries', Array.from({ length: MENU_RAW_MAX + 1 }, (_, i) => `s${i}`)],
  ])('resolves [] for %s without loading recipes', async (_n, input) => {
    expect(await getMenuRecipes(input)).toEqual([]);
    expect(getRecipeBySlugMock).not.toHaveBeenCalled();
  });

  it('keeps order and dedupes valid slugs', async () => {
    const out = await getMenuRecipes(['b', 'a', 'b']);
    expect(out.map((r) => r.slug)).toEqual(['b', 'a']);
    expect(getRecipeBySlugMock).toHaveBeenCalledTimes(2);
  });

  it('caps at MENU_MAX_ITEMS unique slugs', async () => {
    const slugs = Array.from({ length: 300 }, (_, i) => `s${i}`);
    const out = await getMenuRecipes(slugs);
    expect(out).toHaveLength(MENU_MAX_ITEMS);
  });

  it('resolves the first 200 of 600 entries (above the old 500 cap)', async () => {
    const slugs = Array.from({ length: 600 }, (_, i) => `s${i}`);
    const out = await getMenuRecipes(slugs);
    expect(out).toHaveLength(200);
    expect(out[199].slug).toBe('s199');
  });

  it('one malformed entry does not empty the menu', async () => {
    const out = await getMenuRecipes(['a', 1, '', 'x'.repeat(201), 'b'] as never);
    expect(out.map((r) => r.slug)).toEqual(['a', 'b']);
    expect(getRecipeBySlugMock).toHaveBeenCalledTimes(2);
  });
});
