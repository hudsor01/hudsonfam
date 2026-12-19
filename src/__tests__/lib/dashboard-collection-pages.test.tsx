// Replaces the prod-readiness Phase 39 page-identifier scans (QUAL-01, D-10):
// the Featured and album edit dashboard pages are rendered, and the props they
// hand to SortablePhotoGrid / PhotoLibraryPicker are asserted. T-48-25: a member
// on another user's album gets a read-only grid, no picker and no library read.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// ============================================================
// Mock setup (must be before imports of modules under test)
// ============================================================

vi.mock('next/server', () => ({ connection: async () => {} }));

const mockRequireRole = vi.fn();
vi.mock('@/lib/session', () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  getSession: vi.fn(),
  requireSession: vi.fn(),
}));

class NotFoundError extends Error {}
const mockNotFound = vi.fn(() => {
  throw new NotFoundError('NEXT_NOT_FOUND');
});
vi.mock('next/navigation', () => ({
  notFound: () => mockNotFound(),
  redirect: vi.fn(),
}));

const gridProps = vi.hoisted(() => [] as Array<Record<string, unknown>>);
const pickerProps = vi.hoisted(() => [] as Array<Record<string, unknown>>);

vi.mock('@/components/dashboard/sortable-photo-grid', () => ({
  SortablePhotoGrid: (props: Record<string, unknown>) => {
    gridProps.push(props);
    return <div data-testid="sortable-grid" />;
  },
}));

vi.mock('@/app/(dashboard)/dashboard/memorial/media/photo-library-picker', () => ({
  PhotoLibraryPicker: (props: Record<string, unknown>) => {
    pickerProps.push(props);
    return <div data-testid="library-picker" />;
  },
}));

vi.mock('@/components/public/photo-grid-preview', () => ({
  PhotoGridPreview: () => <div data-testid="grid-preview" />,
}));

vi.mock('@/app/(dashboard)/dashboard/photos/albums/collection-form', () => ({
  CollectionForm: () => <div data-testid="collection-form" />,
}));
vi.mock('@/app/(dashboard)/dashboard/photos/albums/[id]/delete-collection-button', () => ({
  DeleteCollectionButton: () => <div data-testid="delete-collection" />,
}));

const mockUpdateCollection = vi.fn();
vi.mock('@/lib/collection-actions', () => ({
  updateCollection: (...args: unknown[]) => mockUpdateCollection(...args),
}));

const mockGetUncollectedPhotos = vi.fn();
vi.mock('@/lib/photo-queries', () => ({
  getUncollectedPhotos: () => mockGetUncollectedPhotos(),
}));

import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

import FeaturedPhotosPage from '@/app/(dashboard)/dashboard/photos/featured/page';
import EditCollectionPage from '@/app/(dashboard)/dashboard/photos/albums/[id]/page';

// ============================================================
// Fixtures (synthetic)
// ============================================================

function member(photoId: string, sortOrder: number) {
  return {
    id: `cp-${photoId}`,
    photoId,
    sortOrder,
    caption: null,
    layout: 'standard',
    photo: { id: photoId, caption: `Caption ${photoId}`, altText: `Alt ${photoId}` },
  };
}

function sessionFor(role: 'owner' | 'admin' | 'member', id: string) {
  return { user: { id, role }, session: { id: 's-1' } };
}

beforeEach(() => {
  vi.clearAllMocks();
  gridProps.length = 0;
  pickerProps.length = 0;
});

// ============================================================
// Featured page
// ============================================================

describe('dashboard Featured page wiring', () => {
  it('requires the owner and hands the featured collection id and ordered items to the grid and picker', async () => {
    mockRequireRole.mockResolvedValue(sessionFor('owner', 'owner-1'));
    prismaMock.collection.findUnique.mockResolvedValue({
      id: 'col-featured',
      slug: 'featured',
      kind: 'surface',
      photos: [member('p-1', 0), member('p-2', 1)],
    });
    prismaMock.photo.findMany.mockResolvedValue([
      { id: 'p-1', title: 'One', caption: null },
      { id: 'p-2', title: 'Two', caption: null },
      { id: 'p-3', title: 'Three', caption: null },
    ]);

    render(await FeaturedPhotosPage());

    expect(mockRequireRole).toHaveBeenCalledWith(['owner']);
    expect(gridProps).toHaveLength(1);
    expect(gridProps[0].collectionId).toBe('col-featured');
    expect((gridProps[0].items as Array<{ photoId: string }>).map((i) => i.photoId)).toEqual(['p-1', 'p-2']);
    expect(pickerProps).toHaveLength(1);
    expect(pickerProps[0].collectionId).toBe('col-featured');
    expect(pickerProps[0].label).toBe('featured collection');
    // the library excludes photos that are already featured
    expect((pickerProps[0].photos as Array<{ id: string }>).map((p) => p.id)).toEqual(['p-3']);
    // IN-B04: thumbnails get the photo alt text
    expect((gridProps[0].items as Array<{ altText: string }>).map((i) => i.altText)).toEqual(['Alt p-1', 'Alt p-2']);
    expect(prismaMock.photo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ select: expect.objectContaining({ altText: true }) }),
    );
  });
});

// ============================================================
// Album edit page
// ============================================================

describe('dashboard album edit page wiring', () => {
  const params = Promise.resolve({ id: 'col-album' });

  function album(createdById: string | null) {
    return {
      id: 'col-album',
      title: 'Synthetic Album',
      description: null,
      kind: 'album',
      createdById,
      photos: [member('p-1', 0)],
    };
  }

  it('gives an owner a writable grid and the picker with the uncollected photos', async () => {
    mockRequireRole.mockResolvedValue(sessionFor('owner', 'owner-1'));
    prismaMock.collection.findUnique.mockResolvedValue(album('member-9'));
    mockGetUncollectedPhotos.mockResolvedValue([
      { id: 'u-1', title: 'Loose A', caption: null, altText: 'Alt u-1', uploadedById: 'member-9' },
      { id: 'u-2', title: 'Loose B', caption: null, altText: null, uploadedById: 'owner-1' },
    ]);

    render(await EditCollectionPage({ params }));

    expect((pickerProps[0].photos as Array<{ altText: string | null }>).map((p) => p.altText)).toEqual(['Alt u-1', null]);
    expect((gridProps[0].items as Array<{ altText: string }>)[0].altText).toBe('Alt p-1');
    expect(gridProps[0].collectionId).toBe('col-album');
    expect(gridProps[0].readOnly).toBe(false);
    expect(pickerProps).toHaveLength(1);
    expect((pickerProps[0].photos as Array<{ id: string }>).map((p) => p.id)).toEqual(['u-1', 'u-2']);
    expect(pickerProps[0].label).toBe('Synthetic Album');
  });

  it("gives a member on another user's album a read-only grid, no picker and no library read", async () => {
    mockRequireRole.mockResolvedValue(sessionFor('member', 'member-1'));
    prismaMock.collection.findUnique.mockResolvedValue(album('member-9'));

    render(await EditCollectionPage({ params }));

    expect(gridProps[0].readOnly).toBe(true);
    expect(pickerProps).toHaveLength(0);
    expect(screen.queryByTestId('library-picker')).toBeNull();
    expect(mockGetUncollectedPhotos).not.toHaveBeenCalled();
  });

  it('calls notFound for a missing collection', async () => {
    mockRequireRole.mockResolvedValue(sessionFor('owner', 'owner-1'));
    prismaMock.collection.findUnique.mockResolvedValue(null);

    await expect(EditCollectionPage({ params })).rejects.toBeInstanceOf(NotFoundError);
    expect(mockNotFound).toHaveBeenCalled();
    expect(gridProps).toHaveLength(0);
  });
});
