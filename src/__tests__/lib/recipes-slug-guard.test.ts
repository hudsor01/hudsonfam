// @vitest-environment node
// QUAL-01 / D-12: recipe slug traversal guard (getRecipeBySlug).
// The second `startsWith(resolve(RECIPES_DIR) + sep)` check is defence in depth
// and unreachable once the first guard passes, so it is intentionally not
// contorted into a test.
import path from 'path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { readFile, readdir } = vi.hoisted(() => ({
  readFile: vi.fn(),
  readdir: vi.fn(async () => []),
}));

vi.mock('fs/promises', () => ({ default: { readFile, readdir } }));

import { getRecipeBySlug } from '@/lib/recipes';

const PUBLISHED =
  '---\ntitle: Apple Pie\ncategory: Pies\nstatus: published\norder: 1\n---\nBody';
const DRAFT =
  '---\ntitle: Apple Pie\ncategory: Pies\nstatus: draft\norder: 1\n---\nBody';
const RECIPES_DIR = path.join(process.cwd(), 'content', 'recipes');

describe('getRecipeBySlug traversal guard', () => {
  beforeEach(() => {
    readFile.mockReset();
    readFile.mockResolvedValue(PUBLISHED);
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    [''],
    ['../etc/passwd'],
    ['..'],
    ['a/b'],
    ['a\\b'],
    ['/etc/passwd'],
    ['a..b'],
    ['..%2f..'],
    ['_TEMPLATE'],
    ['_PROGRESS'],
  ])('rejects %j without reading any file', async (slug) => {
    expect(await getRecipeBySlug(slug)).toBeNull();
    expect(readFile).not.toHaveBeenCalled();
  });

  it('reads an accepted slug from inside content/recipes', async () => {
    const recipe = await getRecipeBySlug('apple-pie');
    expect(readFile).toHaveBeenCalledTimes(1);
    expect(readFile).toHaveBeenCalledWith(path.join(RECIPES_DIR, 'apple-pie.mdx'), 'utf-8');
    expect(recipe?.slug).toBe('apple-pie');
    expect(recipe?.frontmatter.title).toBe('Apple Pie');
  });

  it('does not decode an encoded slash; the read stays inside content/recipes', async () => {
    await getRecipeBySlug('a%2Fb');
    expect(readFile).toHaveBeenCalledTimes(1);
    const [filePath] = readFile.mock.calls[0] as [string];
    expect(path.dirname(filePath)).toBe(RECIPES_DIR);
  });

  it('hides drafts in production', async () => {
    readFile.mockResolvedValue(DRAFT);
    vi.stubEnv('NODE_ENV', 'production');
    expect(await getRecipeBySlug('apple-pie')).toBeNull();
  });

  it('shows drafts outside production', async () => {
    readFile.mockResolvedValue(DRAFT);
    vi.stubEnv('NODE_ENV', 'test');
    expect((await getRecipeBySlug('apple-pie'))?.slug).toBe('apple-pie');
  });

  it('returns null when the file read rejects', async () => {
    readFile.mockRejectedValue(Object.assign(new Error('nope'), { code: 'ENOENT' }));
    expect(await getRecipeBySlug('missing')).toBeNull();
  });
});
