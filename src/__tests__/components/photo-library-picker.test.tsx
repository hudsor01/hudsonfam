import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

const collectionActions = vi.hoisted(() => ({
  addPhotoToCollection: vi.fn(),
}));
vi.mock('@/lib/collection-actions', () => collectionActions);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

import { PhotoLibraryPicker } from '@/app/(dashboard)/dashboard/memorial/media/photo-library-picker';

const photos = [
  { id: 'p1', title: 'IMG_1.jpg', caption: null },
  { id: 'p2', title: null, caption: 'Second caption' },
  { id: 'p3', title: null, caption: null },
];

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

// QUAL-06: the Add control is visible on keyboard focus and touch, named per photo.
describe('PhotoLibraryPicker keyboard visibility (QUAL-06)', () => {
  it('names each Add button after its photo, starting with the visible text', () => {
    render(<PhotoLibraryPicker collectionId="c1" photos={photos} />);
    expect(screen.getByRole('button', { name: 'Add IMG_1.jpg' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Second caption' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add photo' })).toBeInTheDocument();
  });

  it('shows the label on keyboard focus and touch, not only hover', () => {
    render(<PhotoLibraryPicker collectionId="c1" photos={photos} />);
    const button = screen.getByRole('button', { name: 'Add IMG_1.jpg' });
    expect(button.className).toContain('focus-visible:bg-background/60');
    expect(button.className).toContain('focus-visible:ring-2');
    expect(button.className).toContain('focus-visible:ring-ring');
    expect(button.className).toContain('[@media(hover:none)]:bg-background/60');
    const span = button.querySelector('span') as HTMLElement;
    expect(span.className).toContain('group-hover:opacity-100');
    expect(span.className).toContain('group-focus-within:opacity-100');
    expect(span.className).toContain('[@media(hover:none)]:opacity-100');
  });

  it('still adds the photo on click', async () => {
    collectionActions.addPhotoToCollection.mockResolvedValue({ ok: true });
    render(<PhotoLibraryPicker collectionId="c1" photos={photos} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add IMG_1.jpg' }));
    await waitFor(() => expect(collectionActions.addPhotoToCollection).toHaveBeenCalledWith('c1', 'p1'));
  });

  it('leaves the accessible name to the visible text when the cap is reached', () => {
    render(<PhotoLibraryPicker collectionId="c1" photos={photos} disabled />);
    const buttons = screen.getAllByRole('button', { name: 'Cap reached' });
    expect(buttons).toHaveLength(3);
    for (const b of buttons) expect(b).toBeDisabled();
  });
});
