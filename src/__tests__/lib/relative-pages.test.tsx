// INVITE-01, INVITE-03, INVITE-04: what a signed-in relative sees.
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';

vi.mock('next/server', () => ({ connection: async () => {} }));
const requireRole = vi.fn();
vi.mock('@/lib/session', () => ({ requireRole: (r: string[]) => requireRole(r) }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  redirect: (url: string) => { throw new Error(`redirect ${url}`); },
}));
vi.mock('@/lib/family-tree/store', () => ({ getFamilyTree: async () => ({ people: {} }) }));
vi.mock('@/lib/dashboard-actions', () => ({ deletePhoto: vi.fn() }));
vi.mock('@/lib/shared-actions', () => ({ approvePhotos: vi.fn() }));
vi.mock('@/lib/photo-details-actions', () => ({ savePhotoDetails: vi.fn() }));
vi.mock('@/lib/photo-alt-actions', () => ({ reviewAltText: vi.fn(), retryAltText: vi.fn(), queueMissingAltText: vi.fn() }));
vi.mock('@/lib/collection-actions', () => ({ addPhotoToCollection: vi.fn(), removePhotoFromCollection: vi.fn() }));

import { prismaMock } from '../mocks/prisma';
import DashboardPage from '@/app/(dashboard)/dashboard/page';
import PhotosPage from '@/app/(dashboard)/dashboard/photos/page';
import { MyWaitingPhotos } from '@/app/(dashboard)/dashboard/photos/my-photos';

const row = (id: string, over: object = {}) => ({
  id, published: false, storyCaption: null, storyDate: null, storyPlace: null, takenAt: null,
  caption: null, captionSuggestion: null, people: [], ...over,
});
const photosPage = async (page?: string) => render(await settle(await PhotosPage({ searchParams: Promise.resolve({ page }) })));

/** Runs the server components inside a page, which the test renderer can't wait for. */
async function settle(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(settle));
  if (!isValidElement(node)) return node;
  const { type, props } = node as ReactElement<{ children?: ReactNode }>;
  if (typeof type === 'function' && type.constructor.name === 'AsyncFunction') {
    return settle(await (type as (p: object) => Promise<ReactNode>)(props));
  }
  if (props.children === undefined) return node;
  return cloneElement(node, {}, ...Children.toArray(await settle(Children.toArray(props.children))));
}

/** How many photos they sent, and how many of those wait. */
function counts(total: number, waiting: number) {
  prismaMock.photo.count.mockImplementation((async ({ where }: { where: { published?: boolean } }) =>
    where.published === false ? waiting : total) as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  requireRole.mockResolvedValue({ user: { id: 'ann', name: 'Ann Lee Hudson', role: 'member' } });
});

describe('the page a relative lands on', () => {
  it('greets them and says what they can do, with nothing to manage', async () => {
    counts(0, 0);
    render(await settle(await DashboardPage()));
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome, Ann' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Add photos/ })).toHaveAttribute('href', '/dashboard/photos/upload');
    expect(screen.getByRole('link', { name: /^Share a memory/ })).toHaveAttribute('href', '/share');
    expect(screen.queryByRole('link', { name: /^See your photos/ })).toBeNull();
    expect(screen.queryByText(/collection|manage|quick actions/i)).toBeNull();
    for (const [{ where }] of prismaMock.photo.count.mock.calls) expect(where.uploadedById).toBe('ann');
    expect(prismaMock.photo.findMany).not.toHaveBeenCalled();
  });

  it('says how many of their photos wait', async () => {
    counts(3, 2);
    render(await settle(await DashboardPage()));
    expect(screen.getByText(/2 photos waiting for approval/)).toBeInTheDocument();
  });
});

describe('the photos page of a relative', () => {
  it('reads only their own photos, waiting ones first', async () => {
    counts(2, 1);
    prismaMock.photo.findMany.mockResolvedValue([row('p1'), row('p2', { published: true, storyCaption: 'At the lake' })]);
    await photosPage();
    expect(prismaMock.photo.findMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.photo.findMany.mock.calls[0][0]).toMatchObject({
      where: { uploadedById: 'ann', deletedAt: null },
      orderBy: [{ published: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
    });
    const [waiting, live] = screen.getAllByRole('listitem');
    expect(within(waiting).getByText('Waiting for approval')).toBeInTheDocument();
    expect(within(waiting).getByRole('button', { name: 'Add details for photo 1' })).toBeInTheDocument();
    expect(within(live).getByText('On the site')).toBeInTheDocument();
    expect(within(live).getByText('At the lake')).toBeInTheDocument();
    expect(within(live).queryByRole('button')).toBeNull();
  });

  it('shows no control they can\'t use', async () => {
    counts(1, 1);
    prismaMock.photo.findMany.mockResolvedValue([row('p1')]);
    await photosPage();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByText(/collections|featured|trash|alt text/i)).toBeNull();
  });

  it('starts them off when there is nothing yet, and never goes past the last page', async () => {
    counts(0, 0);
    await photosPage('4');
    expect(screen.getByRole('link', { name: 'Add your first photo' })).toBeInTheDocument();
    counts(50, 50);
    await expect(photosPage('4')).rejects.toThrow('redirect /dashboard/photos?page=2');
  });
});

it('an admin sees their own waiting photos, and only when there are any', async () => {
  counts(5, 0);
  expect(await MyWaitingPhotos({ userId: 'bo' })).toBeNull();
  expect(prismaMock.photo.count).toHaveBeenCalledWith({ where: { uploadedById: 'bo', published: false, deletedAt: null } });
});
