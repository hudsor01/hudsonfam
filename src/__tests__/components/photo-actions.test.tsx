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
  openMenu(screen.getByRole('button', { name: 'Photo actions' }));
  const sub = await screen.findByText('Add to collection');
  fireEvent.keyDown(sub.closest('[role="menuitem"]') as HTMLElement, { key: 'ArrowRight' });
}

function renderOwner(deleteAction = vi.fn()) {
  render(
    <PhotoActions
      photoId="p-1"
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

  it("shows only View Full Size to a member on someone else's photo", async () => {
    render(
      <PhotoActions
        photoId="p-1"
        role="member"
        isPhotoOwner={false}
        collections={[]}
        memberCollectionIds={[]}
      />
    );
    openMenu(screen.getByRole('button', { name: 'Photo actions' }));
    expect(await screen.findByText('View Full Size')).toBeInTheDocument();
    expect(screen.queryByText('Add to collection')).not.toBeInTheDocument();
    expect(screen.queryByText('Delete')).not.toBeInTheDocument();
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

  async function confirmDelete() {
    openMenu(screen.getByRole('button', { name: 'Photo actions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
  }

  it('toasts the NOT_FOUND copy and no success when delete returns NOT_FOUND', async () => {
    const deleteAction = renderOwner(vi.fn().mockResolvedValue({ ok: false, error: 'NOT_FOUND' }));
    await confirmDelete();
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'That item no longer exists. Refresh the page and try again.',
      ),
    );
    expect(deleteAction).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalledWith('Photo deleted');
  });

  it('toasts "Photo deleted" when delete succeeds', async () => {
    renderOwner(vi.fn().mockResolvedValue({ ok: true }));
    await confirmDelete();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Photo deleted'));
    expect(toast.error).not.toHaveBeenCalled();
  });
});
