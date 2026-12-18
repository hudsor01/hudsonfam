// Memorial page behaviour: generateMetadata and the rendered page. Replaces the
// prod-readiness memorial source scans (QUAL-01, D-10).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const { readerMock, calls } = vi.hoisted(() => ({
  readerMock: vi.fn(),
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
}));

import RichardHudsonSrMemorialPage, { generateMetadata } from '@/app/(public)/richard-hudson-sr/page';
import { SITE_URL } from '@/lib/site';

const CANONICAL = `${SITE_URL}/richard-hudson-sr`;

beforeEach(() => {
  readerMock.mockReset();
  calls.length = 0;
});

describe('memorial generateMetadata', () => {
  it('builds title, canonical, OG profile, twitter large card and robots from the first photo', async () => {
    readerMock.mockResolvedValue([{ id: 'm1', caption: 'At the lake' }]);
    const md = await generateMetadata();

    expect(calls).toEqual(['connection', 'reader']);
    expect(md.title).toBe('Richard Hudson Sr. — In Loving Memory');
    expect(md.alternates?.canonical).toBe(CANONICAL);

    const og = md.openGraph as { type: string; url: string; images: unknown[] };
    expect(og.type).toBe('profile');
    expect(og.url).toBe(CANONICAL);
    expect(og.images[0]).toEqual({
      url: `${SITE_URL}/api/images/m1?size=medium`,
      alt: 'At the lake',
    });

    const tw = md.twitter as { card: string; images: string[] };
    expect(tw.card).toBe('summary_large_image');
    expect(tw.images).toEqual([`${SITE_URL}/api/images/m1?size=medium`]);

    expect(md.keywords).toEqual(
      expect.arrayContaining(['Richard Hudson', 'Richard Hudson Sr', 'Richard Hudson memorial']),
    );
    expect(md.robots).toMatchObject({ index: true, follow: true });
  });

  it('falls back to a default alt when the photo has no caption', async () => {
    readerMock.mockResolvedValue([{ id: 'm1', caption: null }]);
    const md = await generateMetadata();
    const og = md.openGraph as { images: { alt: string }[] };
    expect(og.images[0].alt).toBe('In loving memory of Richard Hudson Sr.');
  });

  it('uses a summary card and no images when there are no photos', async () => {
    readerMock.mockResolvedValue([]);
    const md = await generateMetadata();
    const tw = md.twitter as { card: string; images?: unknown };
    expect(tw.card).toBe('summary');
    expect(tw.images).toBeUndefined();
    expect((md.openGraph as { images?: unknown }).images).toBeUndefined();
  });
});

describe('memorial page render', () => {
  it('renders the DB hero photo, scripture and two JSON-LD scripts, with no stock image, video or form', async () => {
    readerMock.mockResolvedValue([{ id: 'm1', caption: null }]);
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
});
