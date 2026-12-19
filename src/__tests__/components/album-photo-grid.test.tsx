// PHOTOS-03 / QUAL-09: public grid shows alt only, never titles or captions.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

// Record the props the grid hands the lightbox (the real dialog is covered in
// lightbox.test.tsx), so the close transition can be checked directly.
type LightboxProps = { index: number; open: boolean; onOpenChange: (open: boolean) => void };
const lightboxCalls = vi.hoisted(() => [] as LightboxProps[]);
vi.mock('@/components/public/lightbox', () => ({
  default: (props: LightboxProps) => {
    lightboxCalls.push(props);
    return props.open ? <div role="dialog" aria-label="Photo viewer" /> : null;
  },
}));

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
    // WR-B06: the name carries the image alt and the position.
    expect(screen.getByRole('button', { name: 'Photo 1 of 2: A dog on a porch' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Photo 2 of 2: The Hudson Family photo' })).toBeTruthy();
    for (const b of screen.getAllByRole('button')) expect(b.hasAttribute('aria-label')).toBe(false);
    const dog = screen.getByAltText('A dog on a porch');
    expect(dog.getAttribute('src')).toContain('/api/images/a?size=thumbnail');
    const generic = screen.getByAltText('The Hudson Family photo');
    expect(generic.getAttribute('src')).toContain('/api/images/b?size=thumbnail');
  });

  it('renders no dialog until a thumbnail is activated', () => {
    render(<AlbumPhotoGrid photos={photos} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the open photo while the lightbox closes, so photo 1 never flashes (WR-B04)', () => {
    lightboxCalls.length = 0;
    render(<AlbumPhotoGrid photos={photos} />);
    fireEvent.click(screen.getAllByRole('button')[1]);
    const opened = lightboxCalls.at(-1)!;
    expect(opened).toMatchObject({ open: true, index: 1 });

    act(() => opened.onOpenChange(false));
    const closing = lightboxCalls.at(-1)!;
    expect(closing.open).toBe(false);
    expect(closing.index).toBe(1);
  });
});
