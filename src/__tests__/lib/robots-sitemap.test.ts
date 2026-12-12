// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from 'vitest';
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

vi.mock('@/lib/recipes', () => ({
  getPublishedRecipes: vi.fn().mockResolvedValue([
    { slug: 'apple-pie', frontmatter: { dateAdded: '2024-01-02' } },
    { slug: 'biscuits', frontmatter: { dateAdded: '2024-03-04' } },
  ]),
}));

import robots from '@/app/robots';
import sitemap from '@/app/sitemap';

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
      sitemap: 'https://thehudsonfam.com/sitemap.xml',
    });
  });
});

describe('sitemap', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('queries only albums with at least one published photo (D-02)', async () => {
    prismaMock.collection.findMany.mockResolvedValue([]);
    await sitemap();
    expect(prismaMock.collection.findMany).toHaveBeenCalledWith({
      where: { kind: 'album', photos: { some: { photo: { published: true } } } },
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
        'https://thehudsonfam.com',
        'https://thehudsonfam.com/photos',
        'https://thehudsonfam.com/recipes',
        'https://thehudsonfam.com/richard-hudson-sr',
        'https://thehudsonfam.com/recipes/apple-pie',
        'https://thehudsonfam.com/recipes/biscuits',
        'https://thehudsonfam.com/photos/japan',
      ]),
    );
  });

  it('still returns static and recipe entries when the DB rejects', async () => {
    prismaMock.collection.findMany.mockRejectedValue(new Error('no db'));
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toContain('https://thehudsonfam.com/recipes/apple-pie');
    expect(urls).toContain('https://thehudsonfam.com/photos');
    expect(urls.some((u) => u.includes('/photos/'))).toBe(false);
  });
});
