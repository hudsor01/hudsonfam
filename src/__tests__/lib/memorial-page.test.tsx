// Memorial page behaviour: generateMetadata and the rendered page. Replaces the
// prod-readiness memorial source scans (QUAL-01, D-10).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const { readerMock, memoriesMock, calls } = vi.hoisted(() => ({
  readerMock: vi.fn(),
  memoriesMock: vi.fn(),
  calls: [] as string[],
}));

vi.mock('next/server', () => ({
  connection: async () => {
    calls.push('connection');
  },
}));

vi.mock('@/lib/photo-queries', () => ({
  getPublicMemorialPhotos: (...args: unknown[]) => {
    calls.push('reader');
    return readerMock(...args);
  },
  getPublicMemories: (about: string) => memoriesMock(about),
}));

import RichardHudsonSrMemorialPage, { generateMetadata } from '@/app/(public)/richard-hudson-sr/page';
import { PEOPLE } from '@/lib/family-tree/people';
import { MEMORIAL_ID } from '@/lib/family-tree/tree';
import { SITE_URL } from '@/lib/site';

const CANONICAL = `${SITE_URL}/richard-hudson-sr`;

beforeEach(() => {
  readerMock.mockReset();
  memoriesMock.mockReset().mockResolvedValue([]);
  calls.length = 0;
});

describe('memorial generateMetadata', () => {
  it('builds title, canonical, OG profile, twitter large card and robots from the first photo', async () => {
    readerMock.mockResolvedValue([{ id: 'm1', alt: 'A man fishing at a lake', caption: 'At the lake' }]);
    const md = await generateMetadata();

    expect(calls).toEqual(['connection', 'reader']);
    expect(md.title).toBe('Richard Hudson Sr. — In Loving Memory');
    expect(md.alternates?.canonical).toBe(CANONICAL);

    const og = md.openGraph as { type: string; url: string; images: unknown[] };
    expect(og.type).toBe('profile');
    expect(og.url).toBe(CANONICAL);
    expect(og.images[0]).toEqual({
      url: `${SITE_URL}/api/images/m1?size=medium`,
      alt: 'Richard Hudson Sr.',
    });

    const tw = md.twitter as { card: string; images: unknown[] };
    expect(tw.card).toBe('summary_large_image');
    expect(tw.images).toEqual([
      { url: `${SITE_URL}/api/images/m1?size=medium`, alt: 'Richard Hudson Sr.' },
    ]);

    expect(md.keywords).toEqual(
      expect.arrayContaining(['Richard Hudson', 'Richard Hudson Sr', 'Richard Hudson memorial']),
    );
    expect(md.robots).toMatchObject({ index: true, follow: true });
  });

  it('uses the site card when there are no photos', async () => {
    readerMock.mockResolvedValue([]);
    const md = await generateMetadata();
    const og = md.openGraph as { images: { url: string }[] };
    expect(og.images[0].url).toBe(`${SITE_URL}/share/home.png`);
  });
});

describe('memorial page render', () => {
  it('renders the DB hero photo, scripture and two JSON-LD scripts, with no stock image, video or form', async () => {
    readerMock.mockResolvedValue([{ id: 'm1', alt: null, caption: null }]);
    const { container } = render(await RichardHudsonSrMemorialPage());

    const hero = screen.getByAltText('Richard Hudson Sr.');
    expect(hero.getAttribute('src')).toContain('/api/images/m1');
    expect(screen.getByText('Revelation 21:4')).toBeTruthy();

    const scripts = Array.from(
      document.querySelectorAll('script[type="application/ld+json"]'),
    ).map((s) => JSON.parse(s.textContent ?? ''));
    expect(scripts).toHaveLength(2);
    expect(scripts.map((s) => s['@type'])).toEqual(['Person', 'WebPage']);
    expect(scripts[0]).toMatchObject({ name: 'Richard Hudson Sr.', url: CANONICAL });

    const srcs = Array.from(container.querySelectorAll('[src]')).map((e) => e.getAttribute('src'));
    expect(srcs.some((s) => s?.includes('unsplash'))).toBe(false);
    expect(container.querySelector('video')).toBeNull();
    expect(container.querySelector('form')).toBeNull();
  });

  it('renders no photo when the memorial collection is empty', async () => {
    readerMock.mockResolvedValue([]);
    const { container } = render(await RichardHudsonSrMemorialPage());
    const srcs = Array.from(container.querySelectorAll('[src]')).map((e) => e.getAttribute('src'));
    expect(srcs.some((s) => s?.includes('/api/images/'))).toBe(false);
  });

  it('shows no gallery when the portrait is the only photo', async () => {
    readerMock.mockResolvedValue([{ id: 'm1', alt: 'A man in an office', caption: null }]);
    render(await RichardHudsonSrMemorialPage());
    expect(screen.queryByRole('heading', { name: 'Photos' })).toBeNull();
    expect(screen.queryByAltText('A man in an office')).toBeNull();
  });

  it('shows the other photos below, in order, and opens every photo full size', async () => {
    readerMock.mockResolvedValue([
      { id: 'm1', alt: 'A man in an office', caption: null },
      { id: 'm2', alt: 'A man fishing at a lake', caption: null },
      { id: 'm3', alt: 'A man with a truck', caption: null },
    ]);
    render(await RichardHudsonSrMemorialPage());
    expect(screen.getByRole('heading', { name: 'Photos' })).toBeTruthy();
    const lake = screen.getByRole('button', { name: 'Photo 2 of 3: A man fishing at a lake' });
    const truck = screen.getByRole('button', { name: 'Photo 3 of 3: A man with a truck' });
    expect(lake.compareDocumentPosition(truck) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(truck);
    const viewer = await screen.findByRole('dialog', { name: 'Photo viewer' });
    expect(within(viewer).getByText('3 of 3')).toBeTruthy();
    expect(within(viewer).getByAltText('A man with a truck')).toBeTruthy();
    fireEvent.click(within(viewer).getByRole('button', { name: 'Close photo viewer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Open full size: Richard Hudson Sr.' }));
    const first = await screen.findByRole('dialog', { name: 'Photo viewer' });
    expect(within(first).getByText('1 of 3')).toBeTruthy();
    expect(within(first).getByAltText('Richard Hudson Sr.').getAttribute('src')).toContain('/m1?size=medium');
  });

  it('shows approved memories with who shared them, and starts a new one set to him', async () => {
    readerMock.mockResolvedValue([]);
    memoriesMock.mockResolvedValue([
      { name: 'Ann', memory: 'He taught me to fish.\nTwice.', date: 'about 1985', place: 'Port Aransas, Texas' },
      { name: 'Bob', memory: 'He never missed a game.', date: null, place: null },
    ]);
    render(await RichardHudsonSrMemorialPage());
    expect(memoriesMock).toHaveBeenCalledWith('memorial');
    const [first, second] = screen.getAllByRole('figure').map((f) => f.textContent);
    expect(first).toBe('He taught me to fish.\nTwice.Shared by Ann · about 1985 · Port Aransas, Texas');
    expect(second).toBe('He never missed a game.Shared by Bob');
    expect(screen.getByRole('link', { name: 'Share a photo or memory' }).getAttribute('href')).toBe(
      '/share?about=memorial',
    );
  });

  it('links to his entry in the family tree', async () => {
    readerMock.mockResolvedValue([]);
    render(await RichardHudsonSrMemorialPage());
    expect(MEMORIAL_ID in PEOPLE).toBe(true);
    expect(screen.getByRole('link', { name: /family tree/ }).getAttribute('href')).toBe(
      '/family-tree?person=richard-sr',
    );
  });
});
