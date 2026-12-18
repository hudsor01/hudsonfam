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
      alt: 'A man fishing at a lake',
    });

    const tw = md.twitter as { card: string; images: unknown[] };
    expect(tw.card).toBe('summary_large_image');
    expect(tw.images).toEqual([
      { url: `${SITE_URL}/api/images/m1?size=medium`, alt: 'A man fishing at a lake' },
    ]);

    expect(md.keywords).toEqual(
      expect.arrayContaining(['Richard Hudson', 'Richard Hudson Sr', 'Richard Hudson memorial']),
    );
    expect(md.robots).toMatchObject({ index: true, follow: true });
  });

  it('OG and twitter alt come from the photo alt, never the caption', async () => {
    readerMock.mockResolvedValue([
      { id: 'm1', alt: 'A man fishing at a lake', caption: 'At the lake' },
    ]);
    const md = await generateMetadata();
    const url = `${SITE_URL}/api/images/m1?size=medium`;
    const og = md.openGraph as { images: unknown[] };
    expect(og.images[0]).toEqual({ url, alt: 'A man fishing at a lake' });
    const tw = md.twitter as { images: unknown[] };
    expect(tw.images).toEqual([{ url, alt: 'A man fishing at a lake' }]);
  });

  it('falls back to the memorial default alt when the photo has no alt, even with a caption', async () => {
    readerMock.mockResolvedValue([{ id: 'm1', alt: null, caption: 'At the lake' }]);
    const md = await generateMetadata();
    const fallback = 'In loving memory of Richard Hudson Sr.';
    const og = md.openGraph as { images: { alt: string }[] };
    const tw = md.twitter as { images: { alt: string }[] };
    expect(og.images[0].alt).toBe(fallback);
    expect(tw.images[0].alt).toBe(fallback);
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
});
