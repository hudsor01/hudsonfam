import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

// ---- mocks (hoisted) --------------------------------------------------------

const collectionActions = vi.hoisted(() => ({
  reorderCollectionPhoto: vi.fn(),
  setPhotoLayout: vi.fn(),
  removePhotoFromCollection: vi.fn(),
}));
vi.mock('@/lib/collection-actions', () => collectionActions);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

import { SortablePhotoGrid } from '@/components/dashboard/sortable-photo-grid';
import { PERMISSION_DENIED_MESSAGE, ACTION_FALLBACK_MESSAGE } from '@/lib/action-result';

const items = [
  { photoId: 'p1', caption: 'First', altText: null, layout: 'auto' },
  { photoId: 'p2', caption: 'Second', altText: null, layout: 'wide' },
];

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('SortablePhotoGrid thumbnail alt (IN-B04)', () => {
  it('uses the alt text first, then the caption, and never an empty alt', () => {
    render(
      <SortablePhotoGrid
        collectionId="c1"
        items={[
          { photoId: 'p1', caption: 'Rex', altText: 'A dog on a porch', layout: 'auto' },
          { photoId: 'p2', caption: 'Lake day', altText: '', layout: 'auto' },
          { photoId: 'p3', caption: '', altText: null, layout: 'auto' },
        ]}
        readOnly
      />,
    );
    expect(screen.getAllByRole('img').map((img) => img.getAttribute('alt'))).toEqual([
      'A dog on a porch',
      'Lake day',
      'Photo',
    ]);
  });
});

describe('SortablePhotoGrid control names (IN-B05)', () => {
  it('names each remove button and drag handle after its photo, or its position when untitled', () => {
    render(
      <SortablePhotoGrid
        collectionId="c1"
        items={[
          { photoId: 'p1', caption: null, altText: 'A dog asleep on a porch in the afternoon sun', layout: 'auto' },
          { photoId: 'p2', caption: 'Lake day', altText: null, layout: 'auto' },
          { photoId: 'p3', caption: null, altText: null, layout: 'auto' },
          { photoId: 'p4', caption: '', altText: '  ', layout: 'auto' },
        ]}
      />,
    );
    const names = screen.getAllByRole('button', { name: /^Remove / }).map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual([
      'Remove A dog asleep on a porch in the afternoon…',
      'Remove Lake day',
      'Remove photo 3',
      'Remove photo 4',
    ]);
    expect(new Set(names).size).toBe(names.length);
    expect(screen.getByText('Drag photo 3 to reorder')).toBeDefined();
    expect(screen.getByText('Drag Lake day to reorder')).toBeDefined();
  });
});

describe('SortablePhotoGrid readOnly', () => {
  it('renders one thumbnail per item and no controls', () => {
    render(<SortablePhotoGrid collectionId="c1" items={items} readOnly />);
    expect(screen.getAllByRole('img')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull();
    expect(screen.queryByText(/to reorder$/)).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('renders the empty state with zero items', () => {
    render(<SortablePhotoGrid collectionId="c1" items={[]} readOnly />);
    expect(screen.getByText('No photos in this collection yet')).toBeDefined();
  });
});

describe('SortablePhotoGrid editable', () => {
  it('renders a Remove button per item by default', () => {
    render(<SortablePhotoGrid collectionId="c1" items={items} />);
    expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(2);
  });

  it('reverts and toasts permission copy when removal returns PERMISSION_DENIED', async () => {
    collectionActions.removePhotoFromCollection.mockResolvedValue({ ok: false, error: 'PERMISSION_DENIED' });
    render(<SortablePhotoGrid collectionId="c1" items={items} />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Remove / })[0]);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(PERMISSION_DENIED_MESSAGE));
    expect(toast.success).not.toHaveBeenCalledWith('Photo removed');
    expect(screen.getByAltText('First')).toBeDefined();
    expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(2);
  });

  it('toasts the NOT_FOUND copy when removal returns NOT_FOUND', async () => {
    collectionActions.removePhotoFromCollection.mockResolvedValue({ ok: false, error: 'NOT_FOUND' });
    render(<SortablePhotoGrid collectionId="c1" items={items} />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Remove / })[0]);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'That item no longer exists. Refresh the page and try again.',
      ),
    );
    expect(screen.getByAltText('First')).toBeDefined();
  });

  it('toasts the fallback (never the error message) when removal throws', async () => {
    collectionActions.removePhotoFromCollection.mockRejectedValue(new Error('secret server detail'));
    render(<SortablePhotoGrid collectionId="c1" items={items} />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Remove / })[0]);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(ACTION_FALLBACK_MESSAGE));
    expect(toast.error).not.toHaveBeenCalledWith('secret server detail');
    expect(screen.getByAltText('First')).toBeDefined();
  });

  it('toasts success and removes the photo when removal succeeds', async () => {
    collectionActions.removePhotoFromCollection.mockResolvedValue({ ok: true });
    render(<SortablePhotoGrid collectionId="c1" items={items} />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Remove / })[0]);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Photo removed'));
    expect(screen.queryByAltText('First')).toBeNull();
    expect(screen.getByAltText('Second')).toBeDefined();
    expect(collectionActions.removePhotoFromCollection).toHaveBeenCalledWith('c1', 'p1');
  });
});

describe('SortablePhotoGrid server re-sync (DATA-01, UI-SPEC Surface 4)', () => {
  const three = [
    { photoId: 'p1', caption: 'First', altText: null, layout: 'auto' },
    { photoId: 'p2', caption: 'Second', altText: null, layout: 'wide' },
    { photoId: 'p3', caption: 'Third', altText: null, layout: 'tall' },
  ];
  const altOrder = () => screen.getAllByRole('img').map((img) => img.getAttribute('alt'));
  const handleFor = (alt: string) =>
    screen.getByAltText(alt).closest('[data-slot="sortable-item"]')!.querySelector<HTMLButtonElement>(
      '[data-slot="sortable-item-handle"]',
    )!;

  it('renders the new server order when items change after a refresh', () => {
    const { rerender } = render(<SortablePhotoGrid collectionId="c1" items={three} />);
    expect(altOrder()).toEqual(['First', 'Second', 'Third']);

    rerender(<SortablePhotoGrid collectionId="c1" items={[three[2], three[0], three[1]]} />);
    expect(altOrder()).toEqual(['Third', 'First', 'Second']);
  });

  it('keeps local optimistic state when a refresh brings the same items in a new array', async () => {
    // A removal that has not settled yet: the item is gone locally only.
    collectionActions.removePhotoFromCollection.mockReturnValue(new Promise(() => {}));
    const { rerender } = render(<SortablePhotoGrid collectionId="c1" items={three} />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Remove / })[1]);
    await waitFor(() => expect(screen.queryByAltText('Second')).toBeNull());

    rerender(<SortablePhotoGrid collectionId="c1" items={three.map((i) => ({ ...i }))} />);
    expect(altOrder()).toEqual(['First', 'Third']);
  });

  it('keeps keyboard focus on the same drag handle when the server moves its item', () => {
    const { rerender } = render(<SortablePhotoGrid collectionId="c1" items={three} />);
    const handle = handleFor('First');
    handle.focus();
    expect(document.activeElement).toBe(handle);

    // p1 moves from first to last; a key remount would drop focus to <body>.
    rerender(<SortablePhotoGrid collectionId="c1" items={[three[1], three[2], three[0]]} />);
    expect(altOrder()).toEqual(['Second', 'Third', 'First']);
    expect(handleFor('First')).toBe(handle);
    expect(document.activeElement).toBe(handle);
  });

  it('syncs a changed caption or layout for an item', () => {
    const { rerender } = render(<SortablePhotoGrid collectionId="c1" items={three} />);

    rerender(
      <SortablePhotoGrid
        collectionId="c1"
        items={[{ ...three[0], caption: 'Renamed' }, three[1], three[2]]}
      />,
    );
    expect(altOrder()).toEqual(['Renamed', 'Second', 'Third']);

    rerender(
      <SortablePhotoGrid
        collectionId="c1"
        items={[{ ...three[0], caption: 'Renamed', layout: 'feature' }, three[1], three[2]]}
      />,
    );
    expect(screen.getAllByRole('combobox')[0].textContent).toBe('Feature');
  });
});

// QUAL-06: handle and remove controls are visible on keyboard focus and touch.
describe('SortablePhotoGrid control visibility (QUAL-06)', () => {
  it('shows the drag handle and remove button on group focus and touch, not only hover', () => {
    render(<SortablePhotoGrid collectionId="c1" items={items} />);
    const remove = screen.getAllByRole('button', { name: /^Remove / })[0];
    expect(remove.className).toContain('group-hover:opacity-100');
    expect(remove.className).toContain('group-focus-within:opacity-100');
    expect(remove.className).toContain('[@media(hover:none)]:opacity-100');
    const handle = screen.getAllByText(/to reorder$/)[0].parentElement as HTMLElement;
    expect(handle.className).toContain('group-hover:opacity-100');
    expect(handle.className).toContain('group-focus-within:opacity-100');
    expect(handle.className).toContain('[@media(hover:none)]:opacity-100');
  });
});
