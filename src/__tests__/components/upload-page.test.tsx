import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';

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

vi.mock('@/components/dashboard/breadcrumbs', () => ({
  DashboardBreadcrumbs: () => null,
}));

const uploadFormProps = vi.fn();
vi.mock('@/app/(dashboard)/dashboard/photos/upload/upload-form', () => ({
  UploadForm: (props: unknown) => {
    uploadFormProps(props);
    return null;
  },
}));

import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

import UploadPage from '@/app/(dashboard)/dashboard/photos/upload/page';

const collections = [
  { id: 'c-album-own', title: 'Beach', kind: 'album', createdById: 'member-1' },
  { id: 'c-album-other', title: 'Camping', kind: 'album', createdById: 'someone-else' },
  { id: 'c-memorial', title: 'In Memory', kind: 'surface', createdById: null },
];

function sessionFor(role: string) {
  return { user: { id: 'member-1', role }, session: { id: 's-1' } };
}

async function renderedCollections(role: string) {
  mockRequireRole.mockResolvedValue(sessionFor(role));
  prismaMock.collection.findMany.mockResolvedValue(collections);
  render(await UploadPage());
  expect(uploadFormProps).toHaveBeenCalledTimes(1);
  return (uploadFormProps.mock.calls[0][0] as { collections: unknown[] }).collections;
}

describe('UploadPage collection selector data', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('passes the owner every collection, as { id, title } only', async () => {
    expect(await renderedCollections('owner')).toEqual([
      { id: 'c-album-own', title: 'Beach' },
      { id: 'c-album-other', title: 'Camping' },
      { id: 'c-memorial', title: 'In Memory' },
    ]);
  });

  it('passes a member only their own albums, with no kind or createdById leaked to the client', async () => {
    const result = await renderedCollections('member');
    expect(result).toEqual([{ id: 'c-album-own', title: 'Beach' }]);
    for (const c of result) {
      expect(Object.keys(c as object).sort()).toEqual(['id', 'title']);
    }
  });
});
