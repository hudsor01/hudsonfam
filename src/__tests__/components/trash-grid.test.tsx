// DATA-06 / D-08, D-09 (UI-SPEC Surface 1): the owner's Trash grid. Restore,
// Delete permanently and Empty Trash with pending labels, fixed toasts,
// router.refresh() (no optimistic removal) and focus moves after a card leaves.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';

// ---- mocks (hoisted) --------------------------------------------------------

const trashActions = vi.hoisted(() => ({
  restorePhoto: vi.fn(),
  purgePhoto: vi.fn(),
  emptyTrash: vi.fn(),
}));
vi.mock('@/lib/trash-actions', () => trashActions);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

import { TooltipProvider } from '@/components/ui/tooltip';
import { TrashGrid, type TrashItem } from '@/app/(dashboard)/dashboard/photos/trash/trash-grid';
import { ACTION_FALLBACK_MESSAGE, PERMISSION_DENIED_MESSAGE } from '@/lib/action-result';
import { deletePermanentlyBody, emptyTrashBody, emptyTrashPartialMessage } from '@/lib/trash-copy';

const NOT_FOUND_COPY = 'That item no longer exists. Refresh the page and try again.';

function item(id: string, name: string, daysLeft: number): TrashItem {
  return {
    id,
    name,
    alt: name === 'photo' ? 'Deleted photo' : name,
    deletedAtIso: '2026-12-10T15:00:00.000Z',
    deletedLabel: 'Deleted Dec 10, 2026',
    daysLeft,
  };
}

const beach = item('p-1', 'Beach day', 26);
const lake = item('p-2', 'Lake trip', 3);
const untitled = item('p-3', 'photo', 0);
const three = [beach, lake, untitled];

function withProvider(ui: ReactElement) {
  return <TooltipProvider>{ui}</TooltipProvider>;
}

function renderGrid(items: TrashItem[] = three, total = items.length) {
  const view = render(withProvider(<TrashGrid items={items} total={total} />));
  return {
    ...view,
    rerenderGrid: (next: TrashItem[], nextTotal = next.length) =>
      view.rerender(withProvider(<TrashGrid items={next} total={nextTotal} />)),
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('TrashGrid', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ---- layout ---------------------------------------------------------------

  it('lists each photo with its deletion date and days-left badge', () => {
    renderGrid();
    const list = screen.getByRole('list', { name: 'Photos in Trash' });
    const cards = within(list).getAllByRole('listitem');
    expect(cards).toHaveLength(3);

    const time = cards[0].querySelector('time');
    expect(time).toHaveAttribute('dateTime', '2026-12-10T15:00:00.000Z');
    expect(time).toHaveTextContent('Deleted Dec 10, 2026');

    expect(within(cards[0]).getByText('26 days left').className).not.toContain('destructive');
    expect(within(cards[1]).getByText('3 days left').className).toContain('bg-destructive/10');
    expect(within(cards[2]).getByText('Deletes today').className).toContain('text-destructive');
  });

  it('shows thumbnails through the image proxy at full opacity, with alt text', () => {
    renderGrid();
    const img = screen.getByAltText('Beach day');
    expect(img.getAttribute('src')).toContain('/api/images/p-1?size=thumbnail');
    expect(screen.getByAltText('Deleted photo')).toBeInTheDocument();
    expect(img.className).not.toMatch(/opacity|grayscale/);
  });

  it('names each card button after its photo', () => {
    renderGrid();
    expect(screen.getByRole('button', { name: 'Restore Beach day' })).toHaveTextContent('Restore');
    expect(screen.getByRole('button', { name: 'Restore photo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete Lake trip permanently' })).toBeInTheDocument();
  });

  it('shows the Empty Trash button when the Trash holds photos', () => {
    renderGrid();
    expect(screen.getByRole('button', { name: 'Empty Trash' })).toBeInTheDocument();
  });

  it('renders the empty state with Back to Photos and no Empty Trash button', () => {
    renderGrid([], 0);
    expect(screen.getByText('Trash is empty.')).toBeInTheDocument();
    expect(
      screen.getByText("Deleted photos stay here for 30 days, then they're removed for good."),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Photos' })).toHaveAttribute('href', '/dashboard/photos');
    expect(screen.queryByRole('button', { name: 'Empty Trash' })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Photos in Trash' })).toBeNull();
  });

  // ---- Restore --------------------------------------------------------------

  it('marks the card pending while Restore runs, then toasts and refreshes', async () => {
    const pending = deferred<{ ok: true }>();
    trashActions.restorePhoto.mockReturnValue(pending.promise);
    renderGrid();

    fireEvent.click(screen.getByRole('button', { name: 'Restore Beach day' }));

    const restoring = await screen.findByRole('button', { name: 'Restoring Beach day' });
    expect(restoring).toHaveTextContent('Restoring...');
    expect(restoring).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete Beach day permanently' })).toBeDisabled();
    expect(restoring.closest('li')).toHaveAttribute('aria-busy', 'true');
    expect(trashActions.restorePhoto).toHaveBeenCalledWith('p-1');
    expect(toast.success).not.toHaveBeenCalled();

    pending.resolve({ ok: true });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Photo restored'));
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
    expect(toast.error).not.toHaveBeenCalled();
    // No optimistic removal: the card is still there until the refreshed list arrives.
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('maps a failed Restore to fixed copy and returns the card to idle', async () => {
    trashActions.restorePhoto.mockResolvedValue({ ok: false, error: 'NOT_FOUND' });
    renderGrid();

    fireEvent.click(screen.getByRole('button', { name: 'Restore Beach day' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(NOT_FOUND_COPY));
    const restore = await screen.findByRole('button', { name: 'Restore Beach day' });
    await waitFor(() => expect(restore).toBeEnabled());
    expect(restore.closest('li')).not.toHaveAttribute('aria-busy');
    expect(toast.success).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it('shows fixed fallback copy (never the thrown message) when Restore rejects', async () => {
    trashActions.restorePhoto.mockRejectedValue(new Error('secret server detail'));
    renderGrid();

    fireEvent.click(screen.getByRole('button', { name: 'Restore Beach day' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(ACTION_FALLBACK_MESSAGE));
    expect(toast.error).not.toHaveBeenCalledWith('secret server detail');
    expect(router.refresh).not.toHaveBeenCalled();
  });

  // ---- Delete permanently ----------------------------------------------------

  it('confirms Delete permanently with the days-left body', async () => {
    renderGrid();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Lake trip permanently' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete this photo permanently?');
    expect(dialog).toHaveTextContent(deletePermanentlyBody(3));
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Delete permanently' })).toBeInTheDocument();
    expect(trashActions.purgePhoto).not.toHaveBeenCalled();
  });

  it('keeps the dialog open with "Deleting..." until the purge settles', async () => {
    const pending = deferred<{ ok: true }>();
    trashActions.purgePhoto.mockReturnValue(pending.promise);
    renderGrid();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Lake trip permanently' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete permanently' }));

    const deleting = await within(dialog).findByRole('button', { name: 'Deleting...' });
    expect(deleting).toBeDisabled();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(trashActions.purgePhoto).toHaveBeenCalledWith('p-2');

    pending.resolve({ ok: true });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith('Photo deleted permanently');
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
  });

  it('closes the dialog and toasts mapped copy when the purge fails', async () => {
    trashActions.purgePhoto.mockResolvedValue({ ok: false, error: 'NOT_FOUND' });
    renderGrid();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Lake trip permanently' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete permanently' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(toast.error).toHaveBeenCalledWith(NOT_FOUND_COPY);
    expect(toast.success).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  // ---- Empty Trash -----------------------------------------------------------

  it('confirms Empty Trash with the whole-Trash count', async () => {
    renderGrid(three, 60);
    fireEvent.click(screen.getByRole('button', { name: 'Empty Trash' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Empty Trash?');
    expect(dialog).toHaveTextContent(emptyTrashBody(60));
    expect(trashActions.emptyTrash).not.toHaveBeenCalled();
  });

  it('uses the single-photo body for one photo', async () => {
    renderGrid([beach], 1);
    fireEvent.click(screen.getByRole('button', { name: 'Empty Trash' }));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      "The photo in Trash will be deleted permanently. You won't be able to restore it.",
    );
  });

  it('shows "Emptying..." while pending, then toasts "Trash emptied" and refreshes', async () => {
    const pending = deferred<{ ok: true; purged: number; remaining: number }>();
    trashActions.emptyTrash.mockReturnValue(pending.promise);
    renderGrid();
    fireEvent.click(screen.getByRole('button', { name: 'Empty Trash' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Empty Trash' }));

    const emptying = await within(dialog).findByRole('button', { name: 'Emptying...' });
    expect(emptying).toBeDisabled();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    pending.resolve({ ok: true, purged: 3, remaining: 0 });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith('Trash emptied');
    expect(toast.error).not.toHaveBeenCalled();
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
  });

  it('reports a partial Empty Trash as an error with the run-again copy', async () => {
    trashActions.emptyTrash.mockResolvedValue({ ok: true, purged: 100, remaining: 1 });
    renderGrid(three, 101);
    fireEvent.click(screen.getByRole('button', { name: 'Empty Trash' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Empty Trash' }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Deleted 100 photos. 1 photo is still in Trash. Choose Empty Trash again to finish.',
      ),
    );
    expect(toast.error).toHaveBeenCalledWith(emptyTrashPartialMessage(100, 1));
    expect(toast.success).not.toHaveBeenCalled();
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
  });

  it('maps a failed Empty Trash to fixed copy', async () => {
    trashActions.emptyTrash.mockResolvedValue({ ok: false, error: 'PERMISSION_DENIED' });
    renderGrid();
    fireEvent.click(screen.getByRole('button', { name: 'Empty Trash' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Empty Trash' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(toast.error).toHaveBeenCalledWith(PERMISSION_DENIED_MESSAGE);
    expect(router.refresh).not.toHaveBeenCalled();
  });

  // ---- focus after a card leaves ------------------------------------------------

  it('moves focus to the Restore button now at the same index after a restore', async () => {
    trashActions.restorePhoto.mockResolvedValue({ ok: true });
    const { rerenderGrid } = renderGrid();

    fireEvent.click(screen.getByRole('button', { name: 'Restore Lake trip' }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());

    rerenderGrid([beach, untitled]);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Restore photo' })).toHaveFocus(),
    );
  });

  it('moves focus to the previous card when the last card leaves', async () => {
    trashActions.purgePhoto.mockResolvedValue({ ok: true });
    const { rerenderGrid } = renderGrid([beach, lake]);

    fireEvent.click(screen.getByRole('button', { name: 'Delete Lake trip permanently' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete permanently' }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());

    rerenderGrid([beach]);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Restore Beach day' })).toHaveFocus(),
    );
  });

  it('moves focus to Back to Photos when the Trash becomes empty', async () => {
    trashActions.restorePhoto.mockResolvedValue({ ok: true });
    const { rerenderGrid } = renderGrid([beach]);

    fireEvent.click(screen.getByRole('button', { name: 'Restore Beach day' }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());

    rerenderGrid([], 0);
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Back to Photos' })).toHaveFocus(),
    );
  });

  it('moves focus to Back to Photos after Empty Trash clears everything', async () => {
    trashActions.emptyTrash.mockResolvedValue({ ok: true, purged: 3, remaining: 0 });
    const { rerenderGrid } = renderGrid();

    fireEvent.click(screen.getByRole('button', { name: 'Empty Trash' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Empty Trash' }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());

    rerenderGrid([], 0);
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Back to Photos' })).toHaveFocus(),
    );
  });

  it('does not move focus on a refresh that follows a failed action', async () => {
    trashActions.restorePhoto.mockResolvedValue({ ok: false, error: 'NOT_FOUND' });
    const { rerenderGrid } = renderGrid();

    fireEvent.click(screen.getByRole('button', { name: 'Restore Lake trip' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());

    rerenderGrid([beach, untitled]);
    expect(screen.getByRole('button', { name: 'Restore photo' })).not.toHaveFocus();
  });
});
