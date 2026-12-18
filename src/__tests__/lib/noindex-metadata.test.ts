// @vitest-environment node
//
// D-05: auth, dashboard and utility pages are noindex, nofollow.
// D-01/D-03: public photo and recipe pages stay indexable (the memorial page
// sets robots index true and is covered by memorial-page.test.tsx).
// Behavioural since Phase 48 (D-10): the metadata Next receives is evaluated,
// not regex-scanned from source. The structural "use client" check stays
// (D-11): a client layout cannot export metadata.
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('@/lib/session', () => ({
  requireRole: vi.fn(),
  getSession: vi.fn(),
  requireSession: vi.fn(),
}));

import '../mocks/prisma';
import { metadata as authMetadata } from '@/app/(auth)/layout';
import { metadata as dashboardMetadata } from '@/app/(dashboard)/layout';
import { metadata as myMenuMetadata } from '@/app/(public)/my-menu/page';
import { metadata as rootMetadata } from '@/app/layout';
import { metadata as photosMetadata } from '@/app/(public)/photos/page';
import { metadata as recipesMetadata } from '@/app/(public)/recipes/page';
import { generateMetadata as albumMetadata } from '@/app/(public)/photos/[album]/page';
import { generateMetadata as recipeMetadata } from '@/app/(public)/recipes/[slug]/page';
import * as homePage from '@/app/(public)/page';

const APP_DIR = path.resolve(process.cwd(), 'src/app');

function isIndexable(robots: unknown): boolean {
  if (robots === undefined || robots === null) return true;
  if (typeof robots === 'string') return !/noindex/i.test(robots);
  return (robots as { index?: boolean }).index !== false;
}

describe('noindex metadata (D-05)', () => {
  it.each([
    ['(auth)/layout', authMetadata],
    ['(dashboard)/layout', dashboardMetadata],
    ['(public)/my-menu/page', myMenuMetadata],
  ])('%s exports robots noindex, nofollow', (_name, metadata) => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it('(auth)/layout.tsx is a server component', () => {
    const src = fs.readFileSync(path.join(APP_DIR, '(auth)/layout.tsx'), 'utf8');
    expect(src).not.toMatch(/['"]use client['"]/);
  });

  it.each([
    ['root layout', rootMetadata],
    ['photos page', photosMetadata],
    ['recipes page', recipesMetadata],
  ])('%s static metadata is not noindexed (D-01, D-03)', (_name, metadata) => {
    expect(isIndexable(metadata.robots)).toBe(true);
  });

  it('album generateMetadata is not noindexed', async () => {
    const meta = await albumMetadata({ params: Promise.resolve({ album: 'dads-trips-to-japan' }) });
    expect(isIndexable(meta.robots)).toBe(true);
  });

  it('recipe generateMetadata is not noindexed', async () => {
    const meta = await recipeMetadata({ params: Promise.resolve({ slug: 'almond-cookies' }) });
    expect(meta.title).toBe('Almond Cookies');
    expect(isIndexable(meta.robots)).toBe(true);
  });

  it('the homepage exports no metadata of its own and inherits the indexable root', () => {
    expect('metadata' in homePage).toBe(false);
    expect('generateMetadata' in homePage).toBe(false);
    expect(isIndexable(rootMetadata.robots)).toBe(true);
  });
});
