// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from 'vitest';
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';
import { SITE_URL } from '@/lib/site';

vi.mock('@/lib/recipes', () => ({
  getPublishedRecipes: vi.fn().mockResolvedValue([
    { slug: 'apple-pie', frontmatter: { dateAdded: '2024-01-02' } },
    { slug: 'biscuits', frontmatter: { dateAdded: '2024-03-04' } },
  ]),
}));

import robots from '@/app/robots';
import sitemap from '@/app/sitemap';

// DATA-07 / D-01: everything the site emits about itself is on the www origin.
const WWW = 'https://www.thehudsonfam.com';

describe('robots', () => {
  it('allows /api/images/ and disallows private + placeholder paths (D-04)', () => {
    expect(robots()).toEqual({
      rules: [
        {
          userAgent: '*',
          allow: ['/', '/api/images/'],
          disallow: ['/dashboard', '/admin', '/api/', '/api/images/placeholder/'],
        },
      ],
      sitemap: `${WWW}/sitemap.xml`,
    });
  });
});

describe('sitemap', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('queries only albums with at least one published, non-trashed photo (D-02, D-06)', async () => {
    prismaMock.collection.findMany.mockResolvedValue([]);
    await sitemap();
    expect(prismaMock.collection.findMany).toHaveBeenCalledWith({
      where: {
        kind: 'album',
        photos: { some: { photo: { published: true, deletedAt: null } } },
      },
      select: { slug: true, createdAt: true },
    });
  });

  it('lists static pages, recipes and albums', async () => {
    prismaMock.collection.findMany.mockResolvedValue([
      { slug: 'japan', createdAt: new Date('2024-05-06') },
    ]);
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toEqual(
      expect.arrayContaining([
        SITE_URL,
        `${SITE_URL}/photos`,
        `${SITE_URL}/recipes`,
        `${SITE_URL}/family-tree`,
        `${SITE_URL}/richard-hudson-sr`,
        `${SITE_URL}/recipes/apple-pie`,
        `${SITE_URL}/recipes/biscuits`,
        `${SITE_URL}/photos/japan`,
      ]),
    );
    expect(SITE_URL).toBe(WWW);
    expect(urls.every((u) => u === WWW || u.startsWith(`${WWW}/`))).toBe(true);
  });

  it('gives the memorial page priority 0.95', async () => {
    prismaMock.collection.findMany.mockResolvedValue([]);
    const entry = (await sitemap()).find((e) => e.url === `${SITE_URL}/richard-hudson-sr`);
    expect(entry?.priority).toBe(0.95);
  });

  it('still returns static and recipe entries when the DB rejects', async () => {
    prismaMock.collection.findMany.mockRejectedValue(new Error('no db'));
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toContain(`${SITE_URL}/recipes/apple-pie`);
    expect(urls).toContain(`${SITE_URL}/photos`);
    expect(urls.some((u) => u.includes('/photos/'))).toBe(false);
  });
});
