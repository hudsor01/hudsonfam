// PHOTOS-03 / QUAL-09: public grid shows alt only, never titles or captions.
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';

import AlbumPhotoGrid from '@/components/public/album-photo-grid';
import type { PublicPhoto } from '@/lib/public-photo';

const photos: PublicPhoto[] = [
  { id: 'a', alt: 'A dog on a porch' },
  { id: 'b', alt: null },
];

describe('AlbumPhotoGrid', () => {
  it('renders named thumbnail buttons with real alt or the generic fallback', () => {
    render(<AlbumPhotoGrid photos={photos} />);

    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'View photo 1 of 2' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'View photo 2 of 2' })).toBeTruthy();
    const dog = screen.getByAltText('A dog on a porch');
    expect(dog.getAttribute('src')).toContain('/api/images/a?size=thumbnail');
    const generic = screen.getByAltText('The Hudson Family photo');
    expect(generic.getAttribute('src')).toContain('/api/images/b?size=thumbnail');
  });

  it('renders no dialog until a thumbnail is activated', () => {
    render(<AlbumPhotoGrid photos={photos} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
