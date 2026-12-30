// Homepage and /photos render behaviour. Replaces the prod-readiness Phase 38
// page-wiring source scans (QUAL-01, D-10); public-exposure.test.ts remains the
// SEC-03 guardrail for published-only readers.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const calls: string[] = [];

vi.mock('next/server', () => ({
  connection: async () => {
    calls.push('connection');
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

const mockFeatured = vi.fn();
const mockAlbums = vi.fn();
const mockUncollected = vi.fn();
vi.mock('@/lib/photo-queries', () => ({
  getFeaturedPhotos: () => {
    calls.push('getFeaturedPhotos');
    return mockFeatured();
  },
  getPublicAlbumCards: () => {
    calls.push('getPublicAlbumCards');
    return mockAlbums();
  },
  getPublicUncollectedPhotos: () => {
    calls.push('getPublicUncollectedPhotos');
    return mockUncollected();
  },
  getPublicMemories: async () => [],
}));

vi.mock('@/lib/recipes', () => ({
  getRecipeIndex: vi.fn().mockResolvedValue([]),
}));

import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

import HomePage from '@/app/(public)/page';
import PhotosPage from '@/app/(public)/photos/page';

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
});

describe('homepage', () => {
  it('renders exactly the featured photos returned by getFeaturedPhotos', async () => {
    mockFeatured.mockResolvedValue([{ id: 'f1' }, { id: 'f2' }]);
    render(await HomePage());

    const imgs = screen.getAllByRole('img').filter((i) =>
      (i.getAttribute('src') ?? '').includes('/api/images/'),
    );
    expect(imgs).toHaveLength(2);
    expect(imgs[0].getAttribute('src')).toContain('/api/images/f1');
    expect(imgs[1].getAttribute('src')).toContain('/api/images/f2');
    expect(mockFeatured).toHaveBeenCalledTimes(1);
    expect(calls.indexOf('connection')).toBe(0);
    expect(prismaMock.photo.findMany).not.toHaveBeenCalled();
  });

  it('shows the empty copy when there are no featured photos', async () => {
    mockFeatured.mockResolvedValue([]);
    render(await HomePage());

    expect(screen.getByText('No featured photos yet')).toBeTruthy();
    const imgs = screen
      .queryAllByRole('img')
      .filter((i) => (i.getAttribute('src') ?? '').includes('/api/images/'));
    expect(imgs).toHaveLength(0);
  });
});

describe('/photos', () => {
  it('renders album cards and uncollected photos from the published-only readers', async () => {
    mockAlbums.mockResolvedValue([
      {
        id: 'c1',
        slug: 'summer',
        title: 'Summer',
        description: null,
        date: null,
        coverPhotoId: 'p9',
        photoCount: 2,
      },
    ]);
    mockUncollected.mockResolvedValue([{ id: 'u1' }]);
    render(await PhotosPage());

    const link = screen.getByRole('link', { name: /Summer/ });
    expect(link.getAttribute('href')).toBe('/photos/summer');
    expect(link.textContent).toContain('2 photos');
    const cover = screen.getByAltText('Summer');
    expect(cover.getAttribute('src')).toContain('/api/images/p9');
    const loose = screen.getByAltText('The Hudson Family photo');
    expect(loose.getAttribute('src')).toContain('/api/images/u1');

    expect(mockAlbums).toHaveBeenCalledTimes(1);
    expect(mockUncollected).toHaveBeenCalledTimes(1);
    expect(prismaMock.photo.findMany).not.toHaveBeenCalled();
    expect(prismaMock.collection.findMany).not.toHaveBeenCalled();
  });

  it('shows the empty copy when there are no albums or photos', async () => {
    mockAlbums.mockResolvedValue([]);
    mockUncollected.mockResolvedValue([]);
    render(await PhotosPage());

    expect(screen.getByText('No photos yet. Check back soon.')).toBeTruthy();
  });
});
