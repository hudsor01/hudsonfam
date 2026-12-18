import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

// ---- mocks (hoisted) --------------------------------------------------------

const collectionActions = vi.hoisted(() => ({
  addPhotoToCollection: vi.fn(),
  removePhotoFromCollection: vi.fn(),
}));
vi.mock('@/lib/collection-actions', () => collectionActions);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

import { buildPhotoMenu, type MenuCollection } from '@/app/(dashboard)/dashboard/photos/photo-menu';
import { PhotoActions } from '@/app/(dashboard)/dashboard/photos/photo-actions';
import { PERMISSION_DENIED_MESSAGE, ACTION_FALLBACK_MESSAGE } from '@/lib/action-result';

const memorial: MenuCollection = { id: 'c-memorial', title: 'Memorial', kind: 'surface' };
const featured: MenuCollection = { id: 'c-featured', title: 'Featured', kind: 'surface' };
const albumA: MenuCollection = { id: 'c-album-a', title: 'Album A', kind: 'album' };
const all = [memorial, featured, albumA];

// ---- pure menu model ----------------------------------------------------------

describe('buildPhotoMenu', () => {
  it('gives the owner surfaces first, then albums, with a separator and Delete', () => {
    const menu = buildPhotoMenu({ role: 'owner', isPhotoOwner: false, collections: all, canDelete: true });
    expect(menu.surfaceItems).toEqual([memorial, featured]);
    expect(menu.albumItems).toEqual([albumA]);
    expect(menu.showCollections).toBe(true);
    expect(menu.showSeparatorBetweenGroups).toBe(true);
    expect(menu.showDelete).toBe(true);
  });

  it('drops surfaces for an admin even when they are passed in', () => {
    const menu = buildPhotoMenu({ role: 'admin', isPhotoOwner: false, collections: all, canDelete: true });
    expect(menu.surfaceItems).toEqual([]);
    expect(menu.albumItems).toEqual([albumA]);
    expect(menu.showSeparatorBetweenGroups).toBe(false);
    expect(menu.showDelete).toBe(true);
  });

  it("leaves a member on someone else's photo with View Full Size only", () => {
    const menu = buildPhotoMenu({ role: 'member', isPhotoOwner: false, collections: all, canDelete: false });
    expect(menu.surfaceItems).toEqual([]);
    expect(menu.albumItems).toEqual([]);
    expect(menu.showCollections).toBe(false);
    expect(menu.showDelete).toBe(false);
  });

  it('offers a member their own albums for their own photo, never Delete', () => {
    const own: MenuCollection = { id: 'c-own', title: 'My Album', kind: 'album' };
    const menu = buildPhotoMenu({ role: 'member', isPhotoOwner: true, collections: [memorial, own], canDelete: false });
    expect(menu.surfaceItems).toEqual([]);
    expect(menu.albumItems).toEqual([own]);
    expect(menu.showCollections).toBe(true);
    expect(menu.showDelete).toBe(false);
  });

  it('hides the collection sub-menu when nothing is eligible', () => {
    const menu = buildPhotoMenu({ role: 'owner', isPhotoOwner: true, collections: [], canDelete: true });
    expect(menu.showCollections).toBe(false);
    expect(menu.showSeparatorBetweenGroups).toBe(false);
  });

  it('hides Delete whenever canDelete is false, regardless of role', () => {
    for (const role of ['owner', 'admin', 'member'] as const) {
      expect(buildPhotoMenu({ role, isPhotoOwner: true, collections: all, canDelete: false }).showDelete).toBe(false);
    }
    expect(buildPhotoMenu({ role: 'member', isPhotoOwner: true, collections: all, canDelete: true }).showDelete).toBe(false);
  });
});

// ---- rendered dropdown ----------------------------------------------------------

// Radix opens the root menu on a primary-button pointerdown; following it with
// Enter would toggle it closed again, so only pointerdown is fired. Sub-menus
// open on ArrowRight from the focused sub-trigger.
function openMenu(trigger: HTMLElement) {
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
}

async function openCollectionsSubMenu() {
  openMenu(screen.getByRole('button', { name: /^Actions for / }));
  const sub = await screen.findByText('Add to collection');
  fireEvent.keyDown(sub.closest('[role="menuitem"]') as HTMLElement, { key: 'ArrowRight' });
}

function renderOwner(deleteAction = vi.fn()) {
  render(
    <PhotoActions
      photoId="p-1"
      photoName="IMG_1.jpg"
      role="owner"
      isPhotoOwner={false}
      collections={all}
      memberCollectionIds={[]}
      deleteAction={deleteAction}
    />
  );
  return deleteAction;
}

describe('PhotoActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('labels surfaces by their own title for the owner, with no "(Memorial)" suffix', async () => {
    renderOwner();
    expect(document.body.textContent).not.toContain('(Memorial)');
    await openCollectionsSubMenu();
    const labels = (await screen.findAllByRole('menuitemcheckbox')).map((el) => el.textContent?.trim());
    expect(labels).toEqual(['Memorial', 'Featured', 'Album A']);
    expect(document.body.textContent).not.toContain('(Memorial)');
  });

  it('has no publish control in the owner menu (publish toggle removed)', async () => {
    renderOwner();
    await openCollectionsSubMenu();
    const items = await screen.findAllByRole('menuitemcheckbox');
    expect(items.length).toBeGreaterThan(0);
    // the only checkbox items are collection memberships, never a publish toggle
    expect(items.map((el) => el.textContent?.trim())).toEqual(['Memorial', 'Featured', 'Album A']);
    expect(document.body.textContent).not.toMatch(/publish/i);
  });

  it("shows only View Full Size to a member on someone else's photo", async () => {
    render(
      <PhotoActions
        photoId="p-1"
        photoName="IMG_1.jpg"
      photoName="IMG_1.jpg"
        role="member"
        isPhotoOwner={false}
        collections={[]}
        memberCollectionIds={[]}
      />
    );
    openMenu(screen.getByRole('button', { name: /^Actions for / }));
    expect(await screen.findByText('View Full Size')).toBeInTheDocument();
    expect(screen.queryByText('Add to collection')).not.toBeInTheDocument();
    expect(screen.queryByText('Move to Trash')).not.toBeInTheDocument();
    expect(screen.queryByRole('separator')).not.toBeInTheDocument();
  });

  it('toasts the Featured-full copy and no success when the add returns FEATURED_FULL', async () => {
    collectionActions.addPhotoToCollection.mockResolvedValue({ ok: false, error: 'FEATURED_FULL' });
    renderOwner();
    await openCollectionsSubMenu();
    fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Featured' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Featured is full (9 photos max).'));
    expect(collectionActions.addPhotoToCollection).toHaveBeenCalledWith('c-featured', 'p-1');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('toasts the permission copy when the add returns PERMISSION_DENIED', async () => {
    collectionActions.addPhotoToCollection.mockResolvedValue({ ok: false, error: 'PERMISSION_DENIED' });
    renderOwner();
    await openCollectionsSubMenu();
    fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Album A' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(PERMISSION_DENIED_MESSAGE));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('toasts fixed fallback copy (never the thrown message) when the add rejects', async () => {
    collectionActions.addPhotoToCollection.mockRejectedValue(new Error('secret server detail'));
    renderOwner();
    await openCollectionsSubMenu();
    fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Album A' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(ACTION_FALLBACK_MESSAGE));
    expect(toast.error).not.toHaveBeenCalledWith('secret server detail');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('toasts "Added to collection" when the add succeeds', async () => {
    collectionActions.addPhotoToCollection.mockResolvedValue({ ok: true });
    renderOwner();
    await openCollectionsSubMenu();
    fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Album A' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Added to collection'));
    expect(toast.error).not.toHaveBeenCalled();
  });

  // ---- Move to Trash (DATA-06, UI-SPEC Surface 2) ------------------------------

  const OWNER_BODY =
    "It disappears from the site and every album right away. You can restore it from Trash for 30 days, then it's deleted for good.";
  const ADMIN_BODY =
    "It disappears from the site and every album right away. The site owner can restore it from Trash for 30 days, then it's deleted for good.";

  function renderAdmin(deleteAction = vi.fn()) {
    render(
      <PhotoActions
        photoId="p-1"
        photoName="IMG_1.jpg"
      photoName="IMG_1.jpg"
        role="admin"
        isPhotoOwner={false}
        collections={[albumA]}
        memberCollectionIds={[]}
        deleteAction={deleteAction}
      />
    );
    return deleteAction;
  }

  async function openTrashDialog() {
    openMenu(screen.getByRole('button', { name: /^Actions for / }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Move to Trash' }));
    return screen.findByRole('alertdialog');
  }

  async function confirmDelete() {
    await openTrashDialog();
    fireEvent.click(await screen.findByRole('button', { name: 'Move to Trash' }));
  }

  it('shows the owner the Move to Trash dialog with the 30-day restore copy', async () => {
    renderOwner();
    const dialog = await openTrashDialog();
    expect(dialog).toHaveTextContent('Move this photo to Trash?');
    expect(dialog).toHaveTextContent(OWNER_BODY);
    expect(dialog).not.toHaveTextContent('The site owner can restore');
    expect(dialog).not.toHaveTextContent(/permanently delete/i);
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move to Trash' })).toBeInTheDocument();
  });

  it('shows an admin the copy that names the site owner', async () => {
    renderAdmin();
    const dialog = await openTrashDialog();
    expect(dialog).toHaveTextContent('Move this photo to Trash?');
    expect(dialog).toHaveTextContent(ADMIN_BODY);
    expect(dialog).not.toHaveTextContent('You can restore');
  });

  it('keeps the dialog open with "Moving..." while the action is pending, then closes', async () => {
    let settle!: (value: { ok: true }) => void;
    const pending = new Promise<{ ok: true }>((resolve) => {
      settle = resolve;
    });
    renderOwner(vi.fn().mockReturnValue(pending));
    await confirmDelete();

    const moving = await screen.findByRole('button', { name: 'Moving...' });
    expect(moving).toBeDisabled();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();

    settle({ ok: true });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith('Photo moved to Trash');
  });

  it('toasts the NOT_FOUND copy and no success when the move returns NOT_FOUND', async () => {
    const deleteAction = renderOwner(vi.fn().mockResolvedValue({ ok: false, error: 'NOT_FOUND' }));
    await confirmDelete();
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'That item no longer exists. Refresh the page and try again.',
      ),
    );
    expect(deleteAction).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('toasts fixed fallback copy (never the thrown message) when the move rejects', async () => {
    renderOwner(vi.fn().mockRejectedValue(new Error('secret server detail')));
    await confirmDelete();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(ACTION_FALLBACK_MESSAGE));
    expect(toast.error).not.toHaveBeenCalledWith('secret server detail');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('toasts "Photo moved to Trash" when the move succeeds', async () => {
    renderOwner(vi.fn().mockResolvedValue({ ok: true }));
    await confirmDelete();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Photo moved to Trash'));
    expect(toast.error).not.toHaveBeenCalled();
  });
});

// QUAL-06: the trigger is named per photo and keyboard-focusable.
describe('PhotoActions trigger naming and focus (QUAL-06)', () => {
  afterEach(() => {
    cleanup();
  });

  it('names the trigger per photo, gives it a stable id, and keeps it focusable', () => {
    render(
      <PhotoActions
        photoId="p1"
        photoName="IMG_1.jpg"
        role="member"
        isPhotoOwner={false}
        collections={[]}
        memberCollectionIds={[]}
      />
    );
    const trigger = screen.getByRole('button', { name: 'Actions for IMG_1.jpg' });
    expect(trigger).toHaveAttribute('id', 'photo-actions-p1');
    expect(trigger.getAttribute('tabindex')).not.toBe('-1');
    trigger.focus();
    expect(document.activeElement).toBe(trigger);
  });
});
