// @vitest-environment node
// QUAL-01 / D-12: slug guard against real files on disk (no fs mock).
import { describe, it, expect } from 'vitest';
import { getRecipeBySlug } from '@/lib/recipes';

describe('getRecipeBySlug against real files', () => {
  it('loads an existing recipe', async () => {
    const recipe = await getRecipeBySlug('almond-cookies');
    expect(recipe).not.toBeNull();
    expect(recipe?.slug).toBe('almond-cookies');
  });

  it('rejects a traversal path that resolves to an existing file', async () => {
    expect(await getRecipeBySlug('../recipes/almond-cookies')).toBeNull();
  });

  it('rejects the _TEMPLATE file even though it exists', async () => {
    expect(await getRecipeBySlug('_TEMPLATE')).toBeNull();
  });

  it('returns null for a NUL byte slug', async () => {
    expect(await getRecipeBySlug('almond-cookies\0')).toBeNull();
  });
});
