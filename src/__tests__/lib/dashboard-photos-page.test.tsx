// DATA-02 (audit BUG-02): the dashboard Photos page pages through the whole
// library at 48 per page via ?page=, with no 60-photo cap.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// ============================================================
// Mock setup (must be before imports of modules under test)
// ============================================================

const calls: string[] = [];

vi.mock('next/server', () => ({
  connection: async () => {
    calls.push('connection');
  },
}));

const mockRequireRole = vi.fn();
vi.mock('@/lib/session', () => ({
  requireRole: (...args: unknown[]) => {
    calls.push('requireRole');
    return mockRequireRole(...args);
  },
  getSession: vi.fn(),
  requireSession: vi.fn(),
}));

class RedirectError extends Error {
  constructor(public url: string) {
    super(`NEXT_REDIRECT ${url}`);
  }
}
const mockRedirect = vi.fn((url: string) => {
  throw new RedirectError(url);
});
vi.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
}));

vi.mock('@/lib/dashboard-actions', () => ({ deletePhoto: vi.fn() }));

vi.mock('@/app/(dashboard)/dashboard/photos/photo-actions', () => ({
  PhotoActions: () => null,
}));

import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

import PhotosPage from '@/app/(dashboard)/dashboard/photos/page';

function photos(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `p-${i}`,
    title: `Photo ${i}`,
    uploadedById: 'owner-1',
    collections: [],
  }));
}

function setup(total: number, pageRows = Math.min(total, 48)) {
  mockRequireRole.mockResolvedValue({ user: { id: 'owner-1', role: 'owner' }, session: { id: 's-1' } });
  prismaMock.photo.count.mockResolvedValue(total);
  prismaMock.photo.findMany.mockResolvedValue(photos(pageRows));
  prismaMock.collection.findMany.mockResolvedValue([]);
}

async function renderPage(page?: string | string[]) {
  const searchParams = Promise.resolve(page === undefined ? {} : { page });
  render(await PhotosPage({ searchParams }));
}

describe('dashboard Photos page pagination (DATA-02)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calls.length = 0;
  });

  it('awaits connection() before the role check, with the unchanged role list', async () => {
    setup(1);
    await renderPage();
    expect(calls.slice(0, 2)).toEqual(['connection', 'requireRole']);
    expect(mockRequireRole).toHaveBeenCalledWith(['owner', 'admin', 'member']);
  });

  it('page 2 of 100 photos skips 48 and takes 48, stable order, trashed excluded', async () => {
    setup(100);
    await renderPage('2');
    expect(prismaMock.photo.findMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.photo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { deletedAt: null },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: 48,
        take: 48,
      }),
    );
    expect(prismaMock.photo.count).toHaveBeenCalledWith({ where: { deletedAt: null } });
  });

  it('never uses the old 60-photo cap', async () => {
    setup(200);
    await renderPage();
    for (const [args] of prismaMock.photo.findMany.mock.calls) {
      expect(args.take).not.toBe(60);
    }
    expect(prismaMock.photo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 48 }),
    );
  });

  it.each([undefined, 'abc', '0', '-1', '2.5'])('falls back to page 1 for %j', async (raw) => {
    setup(100);
    await renderPage(raw);
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(prismaMock.photo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 48 }),
    );
  });

  it('redirects a page past the end to the last page, before fetching photos', async () => {
    setup(100);
    await expect(renderPage('9')).rejects.toBeInstanceOf(RedirectError);
    expect(mockRedirect).toHaveBeenCalledWith('/dashboard/photos?page=3');
    expect(prismaMock.photo.findMany).not.toHaveBeenCalled();
  });

  it('redirects to the bare path when the last page is page 1', async () => {
    setup(30);
    await expect(renderPage('9')).rejects.toBeInstanceOf(RedirectError);
    expect(mockRedirect).toHaveBeenCalledWith('/dashboard/photos');
  });

  it('never redirects an empty library', async () => {
    setup(0);
    await renderPage('9');
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(screen.getByText('No photos uploaded yet.')).toBeInTheDocument();
  });

  it('subtitle reads "1 photo" for a single photo, with no page suffix and no pagination bar', async () => {
    setup(1);
    await renderPage();
    expect(screen.getByText('1 photo')).toBeInTheDocument();
    expect(screen.queryByText(/photos total/)).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Photo pages' })).toBeNull();
  });

  it('subtitle reads "100 photos · Page 2 of 3" on page 2, with the pagination bar', async () => {
    setup(100);
    await renderPage('2');
    expect(screen.getByText('100 photos · Page 2 of 3')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Photo pages' });
    expect(nav.querySelector('[aria-current="page"]')).toHaveTextContent('2');
    expect(screen.getByLabelText('Go to previous page')).toHaveAttribute('href', '/dashboard/photos');
    expect(screen.getByLabelText('Go to next page')).toHaveAttribute('href', '/dashboard/photos?page=3');
  });
});

// DATA-06 / D-08 (UI-SPEC Surfaces 1 and 2): the owner-only way into the Trash.
describe('dashboard Photos page Trash entry point (DATA-06, D-08)', () => {
  const TRASHED_WHERE = { where: { deletedAt: { not: null } } };

  function setupRole(role: 'owner' | 'admin' | 'member', libraryTotal: number, trashCount: number) {
    mockRequireRole.mockResolvedValue({ user: { id: `${role}-1`, role }, session: { id: 's-1' } });
    prismaMock.photo.count.mockImplementation((async (args?: { where?: { deletedAt?: unknown } }) =>
      args?.where?.deletedAt === null ? libraryTotal : trashCount) as never);
    prismaMock.photo.findMany.mockResolvedValue(photos(Math.min(libraryTotal, 48)));
    prismaMock.collection.findMany.mockResolvedValue([]);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    calls.length = 0;
  });

  it('shows the owner a plain "Trash" link when the Trash is empty', async () => {
    setupRole('owner', 5, 0);
    await renderPage();
    expect(screen.getByRole('link', { name: 'Trash' })).toHaveAttribute('href', '/dashboard/photos/trash');
    expect(prismaMock.photo.count).toHaveBeenCalledWith(TRASHED_WHERE);
  });

  it('shows the owner "Trash (3)" with three trashed photos, after Manage Featured', async () => {
    setupRole('owner', 5, 3);
    await renderPage();
    const trash = screen.getByRole('link', { name: 'Trash (3)' });
    expect(trash).toHaveAttribute('href', '/dashboard/photos/trash');
    const featured = screen.getByRole('link', { name: 'Manage Featured' });
    expect(trash.className).toBe(featured.className);
    expect(featured.compareDocumentPosition(trash) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const upload = screen.getByRole('link', { name: 'Upload Photos' });
    expect(trash.compareDocumentPosition(upload) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each(['admin', 'member'] as const)('shows %s no Trash link and never counts the Trash', async (role) => {
    setupRole(role, 5, 3);
    await renderPage();
    expect(screen.queryByRole('link', { name: /^Trash/ })).toBeNull();
    expect(document.querySelector('a[href="/dashboard/photos/trash"]')).toBeNull();
    expect(prismaMock.photo.count).not.toHaveBeenCalledWith(TRASHED_WHERE);
    expect(prismaMock.photo.count).toHaveBeenCalledTimes(1);
  });

  it('tells the owner with an empty library how many photos are in Trash', async () => {
    setupRole('owner', 0, 2);
    await renderPage();
    expect(screen.getByText('No photos uploaded yet.')).toBeInTheDocument();
    expect(screen.getByText('2 photos in Trash.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Trash' })).toHaveAttribute('href', '/dashboard/photos/trash');
  });

  it('uses the singular for one trashed photo', async () => {
    setupRole('owner', 0, 1);
    await renderPage();
    expect(screen.getByText('1 photo in Trash.')).toBeInTheDocument();
  });

  it('adds no Trash hint to the empty state when the Trash is empty', async () => {
    setupRole('owner', 0, 0);
    await renderPage();
    expect(screen.queryByText(/in Trash\./)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Open Trash' })).toBeNull();
  });

  it('adds no Trash hint for an admin with an empty library', async () => {
    setupRole('admin', 0, 2);
    await renderPage();
    expect(screen.queryByText(/in Trash\./)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Open Trash' })).toBeNull();
  });

  it('adds no Trash hint while the library has photos', async () => {
    setupRole('owner', 5, 2);
    await renderPage();
    expect(screen.queryByText(/in Trash\./)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Open Trash' })).toBeNull();
  });
});

// Phase 39 replacement (QUAL-01, D-10): the Featured entry point and the image label.
describe('dashboard Photos page Featured link and photo labels', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calls.length = 0;
  });

  it('links Manage Featured to /dashboard/photos/featured', async () => {
    setup(1);
    await renderPage();
    expect(screen.getByRole('link', { name: 'Manage Featured' })).toHaveAttribute(
      'href',
      '/dashboard/photos/featured',
    );
  });

  it('labels an untitled photo "Photo" and never renders an "Untitled" label', async () => {
    mockRequireRole.mockResolvedValue({ user: { id: 'owner-1', role: 'owner' }, session: { id: 's-1' } });
    prismaMock.photo.count.mockResolvedValue(1);
    prismaMock.photo.findMany.mockResolvedValue([
      { id: 'p-0', title: null, uploadedById: 'owner-1', collections: [] },
    ]);
    prismaMock.collection.findMany.mockResolvedValue([]);
    await renderPage();
    expect(screen.getByRole('img', { name: 'Photo' })).toBeInTheDocument();
    expect(screen.queryByText(/Untitled/)).toBeNull();
    expect(document.body.innerHTML).not.toContain('Untitled');
  });
});

// QUAL-06: photo actions are visible on keyboard focus, never hover-only.
describe('dashboard Photos page actions wrapper keyboard visibility (QUAL-06)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calls.length = 0;
  });

  it('gives every card actions wrapper the focus, open-menu and touch visibility classes', async () => {
    setup(2);
    await renderPage();
    const wrappers = document.querySelectorAll('[data-slot="photo-actions"]');
    expect(wrappers).toHaveLength(2);
    for (const el of wrappers) {
      const cls = el.className;
      expect(cls).toContain('group-hover:opacity-100');
      expect(cls).toContain('group-focus-within:opacity-100');
      expect(cls).toContain('focus-within:opacity-100');
      expect(cls).toContain('has-[[data-state=open]]:opacity-100');
      expect(cls).toContain('[@media(hover:none)]:opacity-100');
    }
  });
});
