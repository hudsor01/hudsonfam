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
  useRouter: () => ({ refresh: vi.fn() }),
  redirect: (url: string) => mockRedirect(url),
}));

vi.mock('@/lib/family-tree/store', () => ({ getFamilyTree: async () => ({ people: {} }) }));

vi.mock('@/app/(dashboard)/dashboard/photos/photo-details', () => ({
  PhotoDetails: () => <button type="button" data-testid="photo-details" />,
}));

vi.mock('@/lib/dashboard-actions', () => ({ deletePhoto: vi.fn() }));

vi.mock('@/app/(dashboard)/dashboard/photos/photo-actions', () => ({
  PhotoActions: () => null,
}));

vi.mock('@/app/(dashboard)/dashboard/photos/alt-text-review', () => ({
  AltTextReview: (props: { photoId: string; photoName: string; review: { state: string } }) => (
    <button
      type="button"
      data-testid="alt-review"
      data-photo-id={props.photoId}
      data-photo-name={props.photoName}
      data-state={props.review.state}
    />
  ),
}));

vi.mock('@/app/(dashboard)/dashboard/photos/queue-missing-button', () => ({
  QueueMissingButton: (props: { count: number }) => (
    <button type="button" data-testid="queue-missing" data-count={props.count}>
      Queue missing
    </button>
  ),
}));

import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

import PhotosPage from '@/app/(dashboard)/dashboard/photos/page';
import { DASHBOARD_PAGE_SIZE } from '@/lib/pagination';

function photos(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `p-${i}`,
    title: `Photo ${i}`,
    uploadedById: 'owner-1',
    collections: [],
    people: [],
  }));
}

function setup(total: number, pageRows = Math.min(total, 48)) {
  mockRequireRole.mockResolvedValue({ user: { id: 'owner-1', role: 'owner' }, session: { id: 's-1' } });
  prismaMock.photo.count.mockResolvedValue(total);
  prismaMock.photo.findMany.mockResolvedValue(photos(pageRows));
  prismaMock.collection.findMany.mockResolvedValue([]);
}

async function renderPage(page?: string | string[], alt?: string | string[]) {
  const searchParams = Promise.resolve({
    ...(page === undefined ? {} : { page }),
    ...(alt === undefined ? {} : { alt }),
  });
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

  it.each([['owner', 2], ['admin', 0], ['member', 0]] as const)(
    'lets only the owner write photo details: %s sees %i buttons',
    async (role, buttons) => {
      setupRole(role, 2, 0);
      await renderPage();
      expect(screen.queryAllByTestId('photo-details')).toHaveLength(buttons);
    },
  );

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
    // total + three alt-filter counts, and nothing else (no Trash count)
    expect(prismaMock.photo.count).toHaveBeenCalledTimes(4);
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
      { id: 'p-0', title: null, uploadedById: 'owner-1', collections: [], people: [] },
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

// QUAL-09 (D-04, D-07, UI-SPEC Surface 1): alt-text filter, badges, Queue missing.
describe('dashboard Photos page alt-text review surface (QUAL-09)', () => {
  type Role = 'owner' | 'admin' | 'member';

  // count mock keyed on the where clause so each pill gets its own number
  function setupAlt(role: Role, rows: Array<Record<string, unknown>>, total = rows.length) {
    mockRequireRole.mockResolvedValue({ user: { id: `${role}-1`, role }, session: { id: 's-1' } });
    prismaMock.photo.count.mockImplementation((async (args?: { where?: Record<string, unknown> }) => {
      const w = args?.where ?? {};
      if (w.deletedAt !== null) return 9;
      if (w.altRequestedAt) return 1; // queued
      if ('altText' in w && w.altText === null) return 3; // missing
      if ('altText' in w) return 2; // review
      return total;
    }) as never);
    prismaMock.photo.findMany.mockResolvedValue(rows as never);
    prismaMock.collection.findMany.mockResolvedValue([]);
  }

  const row = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    title: `Photo ${id}`,
    uploadedById: 'owner-1',
    collections: [],
    people: [],
    altText: null,
    altReviewedAt: null,
    altRequestedAt: null,
    ...over,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    calls.length = 0;
  });

  it('renders the filter nav with counts and links, the all pill current by default', async () => {
    setupAlt('owner', [row('a')]);
    await renderPage();
    const nav = screen.getByRole('navigation', { name: 'Filter photos by alt text' });
    expect(nav).toHaveAttribute('id', 'alt-filter-nav');
    expect(nav).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('link', { name: 'All photos' })).toHaveAttribute('href', '/dashboard/photos');
    expect(screen.getByRole('link', { name: 'Needs review (2)' })).toHaveAttribute('href', '/dashboard/photos?alt=review');
    expect(screen.getByRole('link', { name: 'Queued (1)' })).toHaveAttribute('href', '/dashboard/photos?alt=queued');
    expect(screen.getByRole('link', { name: 'No alt text (3)' })).toHaveAttribute('href', '/dashboard/photos?alt=missing');
    expect(screen.getByRole('link', { name: 'All photos' })).toHaveAttribute('aria-current', 'page');
    expect(nav.querySelectorAll('[aria-current]')).toHaveLength(1);
  });

  it('marks the active pill and gives it the active classes', async () => {
    setupAlt('owner', [row('a')]);
    await renderPage(undefined, 'review');
    const active = screen.getByRole('link', { name: 'Needs review (2)' });
    expect(active).toHaveAttribute('aria-current', 'page');
    expect(active.className).toContain('bg-secondary');
    expect(active.className).toContain('border-ring');
    expect(screen.getByRole('link', { name: 'All photos' })).not.toHaveAttribute('aria-current');
  });

  it('still renders a pill whose count is zero', async () => {
    mockRequireRole.mockResolvedValue({ user: { id: 'owner-1', role: 'owner' }, session: { id: 's-1' } });
    prismaMock.photo.count.mockResolvedValue(0);
    prismaMock.photo.findMany.mockResolvedValue([]);
    prismaMock.collection.findMany.mockResolvedValue([]);
    await renderPage();
    expect(screen.getByRole('link', { name: 'Needs review (0)' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Queued (0)' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'No alt text (0)' })).toBeInTheDocument();
  });

  it('filters the list and total by altFilterWhere for an owner, unscoped', async () => {
    setupAlt('owner', [row('a')]);
    await renderPage(undefined, 'review');
    const where = { deletedAt: null, altReviewedAt: null, altText: { not: null } };
    expect(prismaMock.photo.findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
    expect(prismaMock.photo.count).toHaveBeenCalledWith({ where });
  });

  it('offers the one-by-one review only among the photos that need it', async () => {
    setupAlt('owner', [row('a', { altText: 'A dog' })]);
    const { unmount } = render(await PhotosPage({ searchParams: Promise.resolve({ alt: 'review' }) }));
    expect(screen.getByRole('button', { name: 'Review one by one' })).toBeInTheDocument();
    unmount();
    await renderPage();
    expect(screen.queryByRole('button', { name: 'Review one by one' })).toBeNull();
  });

  it('scopes filtered views and counts to the member own uploads', async () => {
    setupAlt('member', [row('a', { uploadedById: 'member-1' })]);
    await renderPage(undefined, 'queued');
    const where = {
      deletedAt: null,
      uploadedById: 'member-1',
      altReviewedAt: null,
      altText: null,
      altRequestedAt: { not: null },
    };
    expect(prismaMock.photo.findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
    expect(prismaMock.photo.count).toHaveBeenCalledWith({ where });
    for (const f of [
      { altReviewedAt: null, altText: { not: null } },
      { altReviewedAt: null, altText: null, altRequestedAt: null },
    ]) {
      expect(prismaMock.photo.count).toHaveBeenCalledWith({
        where: { deletedAt: null, uploadedById: 'member-1', ...f },
      });
    }
  });

  it('does not scope the all view for a member', async () => {
    setupAlt('member', [row('a')]);
    await renderPage();
    expect(prismaMock.photo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deletedAt: null } }),
    );
  });

  it('treats an invalid ?alt as all', async () => {
    setupAlt('owner', [row('a')]);
    await renderPage(undefined, 'x');
    expect(prismaMock.photo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deletedAt: null } }),
    );
    expect(screen.getByRole('link', { name: 'All photos' })).toHaveAttribute('aria-current', 'page');
  });

  it('redirects an out-of-range page within the filter', async () => {
    setupAlt('owner', [], 100);
    prismaMock.photo.count.mockImplementation((async (args?: { where?: Record<string, unknown> }) =>
      args?.where?.altRequestedAt ? 100 : 0) as never);
    await expect(renderPage('9', 'queued')).rejects.toBeInstanceOf(RedirectError);
    expect(mockRedirect).toHaveBeenCalledWith('/dashboard/photos?alt=queued&page=3');
  });

  it('builds pagination links inside the filter', async () => {
    setupAlt('owner', [row('a')]);
    prismaMock.photo.count.mockImplementation((async (args?: { where?: Record<string, unknown> }) =>
      args?.where?.altRequestedAt ? 100 : 0) as never);
    await renderPage('2', 'queued');
    expect(screen.getByLabelText('Go to previous page')).toHaveAttribute('href', '/dashboard/photos?alt=queued');
    expect(screen.getByLabelText('Go to next page')).toHaveAttribute('href', '/dashboard/photos?alt=queued&page=3');
  });

  it.each(['owner', 'admin'] as const)('shows %s Queue missing with the missing count, between Trash and Upload', async (role) => {
    setupAlt(role, [row('a')]);
    await renderPage();
    const q = screen.getByTestId('queue-missing');
    expect(q).toHaveAttribute('data-count', '3');
    const upload = screen.getByRole('link', { name: 'Upload Photos' });
    expect(q.compareDocumentPosition(upload) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    if (role === 'owner') {
      const trash = screen.getByRole('link', { name: /^Trash/ });
      expect(trash.compareDocumentPosition(q) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('hides Queue missing from members', async () => {
    setupAlt('member', [row('a', { uploadedById: 'member-1' })]);
    await renderPage();
    expect(screen.queryByTestId('queue-missing')).toBeNull();
  });

  it('renders the review badge only on photos the actor can edit', async () => {
    setupAlt('member', [
      row('mine', { uploadedById: 'member-1', title: 'Mine' }),
      row('theirs', { uploadedById: 'someone-else', title: null }),
    ]);
    await renderPage();
    const badges = screen.getAllByTestId('alt-review');
    expect(badges).toHaveLength(1);
    expect(badges[0]).toHaveAttribute('data-photo-id', 'mine');
    expect(badges[0]).toHaveAttribute('data-photo-name', 'Mine');
  });

  it('lets an admin review any photo, naming untitled ones by alt text or position (IN-B05)', async () => {
    setupAlt('admin', [
      row('x', { uploadedById: 'someone-else', title: null }),
      row('y', { uploadedById: 'someone-else', title: '', altText: 'A dog on a porch' }),
      row('z', { uploadedById: 'someone-else', title: null }),
    ]);
    await renderPage();
    const names = screen.getAllByTestId('alt-review').map((b) => b.getAttribute('data-photo-name'));
    expect(names).toEqual(['photo 1', 'A dog on a porch', 'photo 3']);
  });

  it('counts the untitled position across pages (IN-B05)', async () => {
    setupAlt('admin', [row('x', { uploadedById: 'someone-else', title: null })], 100);
    await renderPage('2');
    expect(screen.getByTestId('alt-review')).toHaveAttribute('data-photo-name', `photo ${DASHBOARD_PAGE_SIZE + 1}`);
  });

  it.each([
    ['review', 'Nothing to review.', 'Every suggestion has been handled.'],
    ['queued', 'Nothing is queued.', 'No photos are waiting for the worker.'],
    ['missing', 'Every photo has alt text.', 'Nothing is missing right now.'],
  ])('shows the %s empty state with a Show all photos link', async (alt, heading, body) => {
    mockRequireRole.mockResolvedValue({ user: { id: 'owner-1', role: 'owner' }, session: { id: 's-1' } });
    prismaMock.photo.count.mockResolvedValue(0);
    prismaMock.photo.findMany.mockResolvedValue([]);
    prismaMock.collection.findMany.mockResolvedValue([]);
    await renderPage(undefined, alt);
    expect(screen.getByText(heading)).toBeInTheDocument();
    expect(screen.getByText(body)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Show all photos' })).toHaveAttribute('href', '/dashboard/photos');
    expect(screen.queryByText('No photos uploaded yet.')).toBeNull();
  });

  it('uses altText, then title, then "Photo" for the thumbnail alt', async () => {
    setupAlt('owner', [
      row('a', { altText: 'A dog on a beach', title: 'Beach' }),
      row('b', { title: 'Only title' }),
      row('c', { title: null }),
    ]);
    await renderPage();
    expect(screen.getByRole('img', { name: 'A dog on a beach' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Only title' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Photo' })).toBeInTheDocument();
  });
});
