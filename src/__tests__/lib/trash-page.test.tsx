// DATA-06 / D-08 (UI-SPEC Surface 1): the owner-only Trash page. The owner gate
// runs before any query, trashed photos are listed newest deletion first at 48
// per page, and the grid gets server-computed dates and days left.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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

const gridProps = vi.hoisted(() => [] as Array<{ items: unknown[]; total: number }>);
vi.mock('@/app/(dashboard)/dashboard/photos/trash/trash-grid', () => ({
  TrashGrid: (props: { items: unknown[]; total: number }) => {
    gridProps.push(props);
    return <div data-testid="trash-grid" />;
  },
}));

import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

import TrashPage from '@/app/(dashboard)/dashboard/photos/trash/page';

const NOW = new Date('2026-12-14T18:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

function trashed(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `t-${i}`,
    title: i === 0 ? 'IMG_0001' : null,
    caption: i === 1 ? 'Beach day' : null,
    deletedAt: new Date(NOW.getTime() - (i + 1) * DAY),
  }));
}

function setup(total: number, pageRows = Math.min(total, 48)) {
  mockRequireRole.mockImplementation(async () => {
    calls.push('requireRole:resolved');
    return { user: { id: 'owner-1', role: 'owner' }, session: { id: 's-1' } };
  });
  prismaMock.photo.count.mockImplementation((async () => {
    calls.push('prisma.count');
    return total;
  }) as never);
  prismaMock.photo.findMany.mockImplementation((async () => {
    calls.push('prisma.findMany');
    return trashed(pageRows);
  }) as never);
}

async function renderPage(page?: string | string[]) {
  const searchParams = Promise.resolve(page === undefined ? {} : { page });
  render(await TrashPage({ searchParams }));
}

describe('Trash page (DATA-06, D-08)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    calls.length = 0;
    gridProps.length = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('awaits connection(), then the owner-only role check, before any query', async () => {
    setup(2);
    await renderPage();
    expect(calls.slice(0, 3)).toEqual(['connection', 'requireRole', 'requireRole:resolved']);
    expect(mockRequireRole).toHaveBeenCalledWith(['owner']);
    expect(calls.indexOf('prisma.count')).toBeGreaterThan(calls.indexOf('requireRole:resolved'));
  });

  it('queries no photos when the role check redirects a non-owner', async () => {
    mockRequireRole.mockImplementation(async () => {
      throw new RedirectError('/');
    });
    await expect(renderPage()).rejects.toBeInstanceOf(RedirectError);
    expect(prismaMock.photo.count).not.toHaveBeenCalled();
    expect(prismaMock.photo.findMany).not.toHaveBeenCalled();
  });

  it('lists trashed photos newest deletion first, 48 per page', async () => {
    setup(100);
    await renderPage('2');
    expect(prismaMock.photo.count).toHaveBeenCalledWith({ where: { deletedAt: { not: null } } });
    expect(prismaMock.photo.findMany).toHaveBeenCalledWith({
      where: { deletedAt: { not: null } },
      orderBy: [{ deletedAt: 'desc' }, { id: 'desc' }],
      skip: 48,
      take: 48,
      select: { id: true, title: true, caption: true, deletedAt: true },
    });
  });

  it('redirects a page past the end to the last page, before listing', async () => {
    setup(100);
    await expect(renderPage('9')).rejects.toBeInstanceOf(RedirectError);
    expect(mockRedirect).toHaveBeenCalledWith('/dashboard/photos/trash?page=3');
    expect(prismaMock.photo.findMany).not.toHaveBeenCalled();
  });

  it('never redirects an empty Trash', async () => {
    setup(0);
    await renderPage('4');
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('reads "2 photos · ..." in the subtitle, with breadcrumbs and no header action', async () => {
    setup(2);
    await renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Trash' })).toBeInTheDocument();
    expect(
      screen.getByText('2 photos · Photos here are deleted for good after 30 days.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Photos' })).toHaveAttribute('href', '/dashboard/photos');
    expect(document.querySelector('[aria-current="page"]')).toHaveTextContent('Trash');
    // Only the breadcrumb links navigate: SectionHeader renders no action link.
    const hrefs = screen
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'))
      .filter(Boolean);
    expect(hrefs.sort()).toEqual(['/dashboard', '/dashboard/photos']);
  });

  it('reads the retention note alone when the Trash is empty', async () => {
    setup(0);
    await renderPage();
    expect(screen.getByText('Photos here are deleted for good after 30 days.')).toBeInTheDocument();
    expect(screen.queryByText(/0 photos/)).toBeNull();
    expect(gridProps[0]).toEqual({ items: [], total: 0 });
  });

  it('passes the grid server-computed names, dates and days left', async () => {
    setup(3);
    await renderPage();
    expect(gridProps).toHaveLength(1);
    const { items, total } = gridProps[0];
    expect(total).toBe(3);
    expect(items).toEqual([
      {
        id: 't-0',
        name: 'IMG_0001',
        alt: 'IMG_0001',
        deletedAtIso: '2026-12-13T18:00:00.000Z',
        deletedLabel: 'Deleted Dec 13, 2026',
        daysLeft: 29,
      },
      {
        id: 't-1',
        name: 'Beach day',
        alt: 'Beach day',
        deletedAtIso: '2026-12-12T18:00:00.000Z',
        deletedLabel: 'Deleted Dec 12, 2026',
        daysLeft: 28,
      },
      {
        id: 't-2',
        name: 'photo',
        alt: 'Deleted photo',
        deletedAtIso: '2026-12-11T18:00:00.000Z',
        deletedLabel: 'Deleted Dec 11, 2026',
        daysLeft: 27,
      },
    ]);
  });

  it('pages through /dashboard/photos/trash', async () => {
    setup(100);
    await renderPage('2');
    expect(screen.getByLabelText('Go to previous page')).toHaveAttribute('href', '/dashboard/photos/trash');
    expect(screen.getByLabelText('Go to next page')).toHaveAttribute(
      'href',
      '/dashboard/photos/trash?page=3',
    );
  });

  it('shows no pagination bar for one page', async () => {
    setup(2);
    await renderPage();
    expect(screen.queryByRole('navigation', { name: 'Photo pages' })).toBeNull();
  });
});
