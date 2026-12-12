// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getRecipeBySlugMock } = vi.hoisted(() => ({ getRecipeBySlugMock: vi.fn() }));

vi.mock('@/lib/recipes', () => ({ getRecipeBySlug: getRecipeBySlugMock }));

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
    ['a non-string element', [1] as never],
    ['501 slugs', Array.from({ length: 501 }, (_, i) => `s${i}`)],
    ['a 201-char slug', ['a'.repeat(201)]],
  ])('resolves [] for %s without loading recipes', async (_n, input) => {
    expect(await getMenuRecipes(input)).toEqual([]);
    expect(getRecipeBySlugMock).not.toHaveBeenCalled();
  });

  it('keeps order and dedupes valid slugs', async () => {
    const out = await getMenuRecipes(['b', 'a', 'b']);
    expect(out.map((r) => r.slug)).toEqual(['b', 'a']);
    expect(getRecipeBySlugMock).toHaveBeenCalledTimes(2);
  });

  it('caps at 200 unique slugs', async () => {
    const slugs = Array.from({ length: 300 }, (_, i) => `s${i}`);
    const out = await getMenuRecipes(slugs);
    expect(out).toHaveLength(200);
  });
});
