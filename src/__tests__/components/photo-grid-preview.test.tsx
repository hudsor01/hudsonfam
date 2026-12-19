// WR-B08 (WCAG 2.4.4): the homepage preview grid is one link whose name says
// where it goes; the photo alts stay on the images inside it.
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';

import { PhotoGridPreview } from '@/components/public/photo-grid-preview';
import type { PublicPhoto } from '@/lib/public-photo';

const photos: PublicPhoto[] = [
  { id: 'a', alt: 'A dog on a porch' },
  { id: 'b', alt: 'Two kids at the lake' },
  { id: 'c', alt: null },
];

describe('PhotoGridPreview', () => {
  it('names the link by its destination, not by the photo alts', () => {
    render(<PhotoGridPreview photos={photos} />);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    const link = screen.getByRole('link', { name: 'View all photos' });
    expect(link.getAttribute('href')).toBe('/photos');
  });

  it('keeps each photo alt, or the generic fallback, on the images', () => {
    const { container } = render(<PhotoGridPreview photos={photos} />);
    const alts = Array.from(container.querySelectorAll('img')).map((img) => img.getAttribute('alt'));
    expect(alts).toEqual(['A dog on a porch', 'Two kids at the lake', 'The Hudson Family photo']);
  });
});
