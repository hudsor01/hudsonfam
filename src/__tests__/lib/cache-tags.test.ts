// @vitest-environment node
// DATA-08: static guard for the cached public photo readers and their
// invalidation. The readers in photo-queries.ts run under 'use cache: remote'
// with one coarse tag; every photo or collection mutation must expire it
// (server actions with updateTag, route handlers with revalidateTag(tag,
// { expire: 0 })). Adding a mutation without invalidation fails here.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { PUBLIC_PHOTOS_TAG } from '@/lib/cache-tags';

const root = process.cwd();
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

/** Index just past the bracket that closes the one opening at `open`. */
function matchClose(src: string, open: number): number {
  const pairs: Record<string, string> = { '(': ')', '{': '}', '[': ']' };
  const stack: string[] = [];
  for (let i = open; i < src.length; i++) {
    const ch = src[i];
    if (ch in pairs) stack.push(pairs[ch]);
    else if (ch === ')' || ch === '}' || ch === ']') {
      if (stack.pop() !== ch) throw new Error(`unbalanced ${ch} at ${i}`);
      if (stack.length === 0) return i + 1;
    }
  }
  throw new Error(`no close for ${open}`);
}

/** Body (between the braces) of `function name(...)`, return type braces skipped. */
function body(src: string, name: string): string {
  const at = src.indexOf(`function ${name}(`);
  if (at === -1) throw new Error(`function ${name} not found`);
  const paramsEnd = matchClose(src, src.indexOf('(', at));
  // The body brace is the first `{` that ends its line (return types such as
  // `Promise<ActionResult<{ purged: number }>>` open braces mid-line).
  const open = src.indexOf('{\n', paramsEnd);
  return src.slice(open + 1, matchClose(src, open) - 1);
}

/** Top-level comma-separated argument count of the call opening at `open`. */
function argCount(src: string, open: number): number {
  const inner = src.slice(open + 1, matchClose(src, open) - 1).trim();
  if (inner === '') return 0;
  let depth = 0;
  let count = 1;
  for (const ch of inner) {
    if ('({['.includes(ch)) depth++;
    else if (')}]'.includes(ch)) depth--;
    else if (ch === ',' && depth === 0) count++;
  }
  return count;
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : walk(full);
    return /\.(ts|tsx)$/.test(name) ? [relative(root, full)] : [];
  });
}

const SOURCES = walk(join(root, 'src')).map((rel) => ({ rel, src: read(rel) }));

const QUERIES = read('src/lib/photo-queries.ts');
const COLLECTION_ACTIONS = read('src/lib/collection-actions.ts');
const PHOTO_ALT_ACTIONS = read('src/lib/photo-alt-actions.ts');
const DASHBOARD_ACTIONS = read('src/lib/dashboard-actions.ts');
const TRASH_ACTIONS = read('src/lib/trash-actions.ts');
const UPLOAD_ROUTE = read('src/app/api/photos/route.ts');
const CRON_ROUTE = read('src/app/api/cron/purge-trash/route.ts');

const UPDATE_TAG = 'updateTag(PUBLIC_PHOTOS_TAG)';
const EXPIRE_NOW = 'revalidateTag(PUBLIC_PHOTOS_TAG, { expire: 0 })';

describe('public photo cache tag (DATA-08)', () => {
  it('is one coarse, stable tag', () => {
    expect(PUBLIC_PHOTOS_TAG).toBe('public-photos');
    expect(read('src/lib/cache-tags.ts')).not.toMatch(/["']use (server|client|cache)/);
  });
});

describe('cached public readers (DATA-08)', () => {
  // getPublicAlbumBySlug validates the slug, then calls the cached reader.
  const CACHED = [
    'getFeaturedPhotos',
    'getPublicUncollectedPhotos',
    'getPublicAlbumCards',
    'readPublicAlbumBySlug',
    'getPublicMemorialPhotos',
    'getPhotosByPerson',
    'getPublicMemories',
    'getNewest',
  ];

  it.each(CACHED)('%s opens with the remote cache directive, the tag and cacheLife("hours")', (name) => {
    const lines = body(QUERIES, name)
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    expect(lines.slice(0, 3)).toEqual([
      '"use cache: remote";',
      'cacheTag(PUBLIC_PHOTOS_TAG);',
      'cacheLife("hours");',
    ]);
  });

  it('caches nothing else in photo-queries.ts', () => {
    expect(QUERIES.match(/["']use cache/g)).toHaveLength(CACHED.length);
    expect(QUERIES.match(/cacheTag\(/g)).toHaveLength(CACHED.length);
  });

  it('never caches the dashboard picker reader (auth-gated, returns uploadedById)', () => {
    const picker = body(QUERIES, 'getUncollectedPhotos');
    expect(picker).not.toContain('use cache');
    expect(picker).not.toContain('cacheTag');
    expect(picker).not.toContain('cacheLife');
  });

  it('rejects malformed album slugs before the cached reader (T-47-44)', () => {
    const exported = body(QUERIES, 'getPublicAlbumBySlug');
    expect(exported).not.toContain('use cache');
    expect(QUERIES).toContain('const ALBUM_SLUG_RE = /^[a-z0-9-]{1,80}$/;');
    const guard = exported.indexOf('if (!ALBUM_SLUG_RE.test(slug)) return null;');
    expect(guard).toBeGreaterThanOrEqual(0);
    expect(guard).toBeLessThan(exported.indexOf('readPublicAlbumBySlug(slug)'));
  });

  it('keeps runtime request data out of cached scope', () => {
    for (const name of CACHED) {
      expect(body(QUERIES, name)).not.toMatch(/cookies\(|headers\(|getSession|requireRole|connection\(/);
    }
  });

  // The recipe text comes from files that change only with a deployment, so it
  // needs no tag. It must stay that way: no database reads in that route.
  it('shares the cache directive only with the family tree and the static recipe text', () => {
    const RECIPE_TEXT = 'src/app/api/recipes/search-text/route.ts';
    const withDirective = SOURCES.filter(({ src }) => /["']use cache/.test(src));
    expect(withDirective.map(({ rel }) => rel).sort()).toEqual([
      RECIPE_TEXT,
      'src/lib/family-tree/store.ts',
      'src/lib/photo-queries.ts',
    ]);
    const route = withDirective.find(({ rel }) => rel === RECIPE_TEXT)!.src;
    expect([...route.matchAll(/from "([^"]+)"/g)].map((m) => m[1])).toEqual([
      'next/cache',
      '@/lib/recipes',
    ]);
  });
});

describe('every photo and collection mutation invalidates the tag (DATA-08)', () => {
  // Server actions (updateTag). Collection actions invalidate through
  // revalidateSurfaces, which must itself call updateTag.
  const COLLECTION_MUTATIONS = [
    'addPhotoToCollection',
    'removePhotoFromCollection',
    'reorderCollectionPhoto',
    'setPhotoLayout',
    'createCollection',
    'updateCollection',
    'deleteCollection',
  ];

  it('collection-actions exports exactly the enumerated mutations', () => {
    const exported = [...COLLECTION_ACTIONS.matchAll(/^export async function (\w+)\(/gm)].map((m) => m[1]);
    expect(exported.sort()).toEqual([...COLLECTION_MUTATIONS].sort());
  });

  it('revalidateSurfaces calls updateTag with the tag', () => {
    expect(body(COLLECTION_ACTIONS, 'revalidateSurfaces')).toContain(UPDATE_TAG);
  });

  it.each(COLLECTION_MUTATIONS)('%s calls revalidateSurfaces', (name) => {
    expect(body(COLLECTION_ACTIONS, name)).toContain('await revalidateSurfaces();');
  });

  it.each([
    ['Move to Trash (deletePhoto)', DASHBOARD_ACTIONS, 'deletePhoto'],
    ['Restore (restorePhoto)', TRASH_ACTIONS, 'restorePhoto'],
    ['Delete permanently (purgePhoto)', TRASH_ACTIONS, 'purgePhoto'],
    ['Empty Trash (emptyTrash)', TRASH_ACTIONS, 'emptyTrash'],
  ])('%s calls updateTag with the tag', (_label, src, name) => {
    expect(body(src, name)).toContain(UPDATE_TAG);
  });

  it.each([
    ['photo details', 'src/lib/photo-details-actions.ts', 'savePhotoDetails'],
    ['every family tree edit', 'src/lib/family-tree/actions.ts', 'commit'],
    ['approving, taking down and erasing shared items', 'src/lib/shared-actions.ts', 'refresh'],
  ])('%s calls updateTag with the tag', (_label, file, name) => {
    expect(body(read(file), name)).toContain(UPDATE_TAG);
  });

  it('trash-actions exports exactly restorePhoto, purgePhoto and emptyTrash', () => {
    const exported = [...TRASH_ACTIONS.matchAll(/^export async function (\w+)\(/gm)].map((m) => m[1]);
    expect(exported.sort()).toEqual(['emptyTrash', 'purgePhoto', 'restorePhoto']);
  });

  it('the upload route expires the tag after the photo row is created', () => {
    const post = body(UPLOAD_ROUTE, 'POST');
    expect(post).toContain(EXPIRE_NOW);
    expect(post.indexOf('tx.photo.create(')).toBeLessThan(post.indexOf(EXPIRE_NOW));
  });

  // 50 IN-08: also after a failed purge, since rows may already be gone.
  it('the cron purge expires the tag when photos were purged or the purge failed', () => {
    expect(body(CRON_ROUTE, 'GET')).toContain(`if (purge === null || purge.purged > 0) ${EXPIRE_NOW};`);
  });

  it('the action modules and both routes reference the shared constant', () => {
    for (const src of [COLLECTION_ACTIONS, DASHBOARD_ACTIONS, TRASH_ACTIONS, PHOTO_ALT_ACTIONS, UPLOAD_ROUTE, CRON_ROUTE]) {
      expect(src).toContain('import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";');
      expect(src).not.toContain('"public-photos"');
    }
  });

  it('every module that writes Photo, Collection, CollectionPhoto or PhotoPerson rows is covered', () => {
    const WRITE = /\b(?:prisma|tx)\.(?:photo|collection|collectionPhoto|photoPerson)\.(?:create|createMany|update|updateMany|upsert|delete|deleteMany)\(/;
    const writers = SOURCES.filter(({ src }) => WRITE.test(src)).map(({ rel }) => rel).sort();
    expect(writers).toEqual([
      'src/app/api/photos/route.ts',
      'src/lib/collection-actions.ts',
      'src/lib/dashboard-actions.ts',
      'src/lib/family-tree/actions.ts',
      'src/lib/photo-alt-actions.ts',
      // Called inside savePhotoDetails and approvePhotos, which both invalidate.
      'src/lib/photo-details-write.ts',
      'src/lib/shared-actions.ts',
      'src/lib/trash-actions.ts',
      // The purge helper: invalidated by its only callers (below).
      'src/lib/trash.ts',
    ]);
  });

  it('the purge helper is only reached through callers that invalidate', () => {
    const callers = SOURCES.filter(
      ({ rel, src }) => rel !== 'src/lib/trash.ts' && /\b(?:purgePhotos|purgeExpiredTrash)\(/.test(src),
    ).map(({ rel }) => rel);
    expect(callers.sort()).toEqual(['src/app/api/cron/purge-trash/route.ts', 'src/lib/trash-actions.ts']);
  });
});

describe('invalidation API rules (DATA-08, T-47-45)', () => {
  it('every revalidateTag call in src passes two arguments (no deprecated single-arg form)', () => {
    const calls: string[] = [];
    for (const { rel, src } of SOURCES) {
      for (const m of src.matchAll(/\brevalidateTag\(/g)) {
        const open = m.index + m[0].length - 1;
        calls.push(`${rel}:${argCount(src, open)}`);
      }
    }
    expect(calls.length).toBeGreaterThanOrEqual(2);
    for (const call of calls) expect(call).toMatch(/:2$/);
  });

  it('updateTag is only called from "use server" modules (it throws elsewhere)', () => {
    const users = SOURCES.filter(({ src }) => /\bupdateTag\(/.test(src));
    expect(users.length).toBeGreaterThanOrEqual(3);
    for (const { rel, src } of users) {
      expect([rel, src.split('\n')[0]]).toEqual([rel, '"use server";']);
    }
  });

  it('route handlers never call updateTag', () => {
    for (const { rel, src } of SOURCES) {
      if (rel.startsWith('src/app/') && rel.endsWith('/route.ts')) {
        expect([rel, /\bupdateTag\(/.test(src)]).toEqual([rel, false]);
      }
    }
  });
});
