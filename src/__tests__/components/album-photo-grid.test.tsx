// PHOTOS-03: no filenames or captions on public surfaces. Replaces the
// prod-readiness lightbox/grid source scans (QUAL-01, D-10).
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import AlbumPhotoGrid from '@/components/public/album-photo-grid';
import type { PublicPhoto } from '@/lib/public-photo';

// Extra fields simulate a caller leaking private data into the public type.
const photos = [
  { id: 'a', title: 'IMG_1234.jpg', caption: 'Private note' },
  { id: 'b' },
] as unknown as PublicPhoto[];

function expectNoLeak() {
  expect(document.body.textContent).not.toContain('IMG_1234.jpg');
  expect(document.body.textContent).not.toContain('Private note');
}

describe('AlbumPhotoGrid', () => {
  it('renders thumbnails with generic alt text and no title or caption', () => {
    render(<AlbumPhotoGrid photos={photos} />);

    expect(screen.getAllByRole('button')).toHaveLength(2);
    const imgs = screen.getAllByAltText('The Hudson Family photo');
    expect(imgs).toHaveLength(2);
    expect(imgs[0].getAttribute('src')).toContain('/api/images/a?size=thumbnail');
    expect(imgs[1].getAttribute('src')).toContain('/api/images/b?size=thumbnail');
    expectNoLeak();
  });

  it('opens the lightbox with a counter and still leaks nothing', () => {
    render(<AlbumPhotoGrid photos={photos} />);
    fireEvent.click(screen.getAllByRole('button')[0]);

    expect(screen.getByText('1 / 2')).toBeTruthy();
    const big = screen
      .getAllByAltText('The Hudson Family photo')
      .find((i) => (i.getAttribute('src') ?? '').includes('size=medium'));
    expect(big).toBeTruthy();
    expectNoLeak();
  });

  it('navigates with ArrowRight and closes with Escape', () => {
    render(<AlbumPhotoGrid photos={photos} />);
    fireEvent.click(screen.getAllByRole('button')[0]);

    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(screen.getByText('2 / 2')).toBeTruthy();
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText('2 / 2')).toBeNull();
    expect(document.body.style.overflow).toBe('');
  });
});
