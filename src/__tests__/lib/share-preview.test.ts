// @vitest-environment node
// FIX-01: every public page's shared link has a picture, a title and a line of text.
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';

vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('@/lib/session', () => ({ getActiveSession: vi.fn(), getSession: vi.fn(), requireRole: vi.fn() }));
vi.mock('@/lib/family-tree/store', () => ({ getFamilyTree: vi.fn(), loadPeople: vi.fn(), recentChanges: vi.fn() }));

import { prismaMock } from '../mocks/prisma';
import { SITE_URL } from '@/lib/site';
import { metadata as home } from '@/app/layout';
import { metadata as recipes } from '@/app/(public)/recipes/page';
import { metadata as photos } from '@/app/(public)/photos/page';
import { metadata as share } from '@/app/(public)/share/page';
import { metadata as menu } from '@/app/(public)/my-menu/page';
import { metadata as tree } from '@/app/(public)/family-tree/page';
import { generateMetadata as recipe } from '@/app/(public)/recipes/[slug]/page';
import { generateMetadata as album } from '@/app/(public)/photos/[album]/page';

type Preview = { title: string; description: string; url: string; images: { url: string; alt: string }[] };
const og = (m: Metadata) => m.openGraph as unknown as Preview;
const PUBLIC = path.join(process.cwd(), 'public');

function albumRow(photoIds: string[]) {
  prismaMock.collection.findUnique.mockResolvedValue({
    title: 'Trip to Japan',
    description: null,
    kind: 'album',
    photos: photoIds.map((id) => ({ photo: { id, altText: 'A temple', people: [] } })),
  } as never);
}
const albumMeta = () => album({ params: Promise.resolve({ album: 'trip' }) });

describe('shared link previews', () => {
  it.each([
    ['home', home, ''],
    ['recipes', recipes, '/recipes'],
    ['photos', photos, '/photos'],
    ['family tree', tree, '/family-tree'],
    ['my menu', menu, '/my-menu'],
    ['share', share, '/share'],
  ])('%s has its own title, text, address and card', (_name, meta, page) => {
    const p = og(meta);
    expect(p.url).toBe(`${SITE_URL}${page}`);
    if (page) expect(p.title).toBe(meta.title);
    expect(p.description).toBe(meta.description);
    expect(p.images[0].alt).toBeTruthy();
    const file = p.images[0].url.replace(SITE_URL, '');
    expect(fs.existsSync(path.join(PUBLIC, file)), file).toBe(true);
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image', title: p.title, images: p.images });
  });

  it('a recipe shows its own name with the recipe card', async () => {
    const p = og(await recipe({ params: Promise.resolve({ slug: 'almond-cookies' }) }));
    expect(p).toMatchObject({ title: 'Almond Cookies', url: `${SITE_URL}/recipes/almond-cookies` });
    expect(p.images[0].url).toBe(`${SITE_URL}/share/recipes.png`);
  });

  it('an album shows its real title and first photo', async () => {
    albumRow(['a1', 'a2']);
    const p = og(await albumMeta());
    expect(p).toMatchObject({ title: 'Trip to Japan', description: '2 photos from the Hudson family.' });
    expect(p.images[0]).toEqual({ url: `${SITE_URL}/api/images/a1?size=medium`, alt: 'A temple' });
  });

  it('an empty album shows the photos card, and a missing one says so', async () => {
    albumRow([]);
    expect(og(await albumMeta()).images[0].url).toBe(`${SITE_URL}/share/photos.png`);
    prismaMock.collection.findUnique.mockResolvedValue(null);
    expect((await albumMeta()).title).toBe('Album Not Found');
  });
});
