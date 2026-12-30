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
  { id: 'c-album', title: 'Beach' },
  { id: 'c-memorial', title: 'In Memory' },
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

  it('passes the owner every collection, reading { id, title } only', async () => {
    expect(await renderedCollections('owner')).toEqual(collections);
    expect(prismaMock.collection.findMany.mock.calls[0][0].select).toEqual({ id: true, title: true });
  });

  it.each(['member', 'admin'])('offers a %s no collection, says the photos wait, and reads none', async (role) => {
    mockRequireRole.mockResolvedValue(sessionFor(role));
    render(await UploadPage());
    expect(uploadFormProps.mock.calls).toEqual([[{ waits: true }]]);
    expect(prismaMock.collection.findMany).not.toHaveBeenCalled();
    expect(screen.getByText(/Richard looks at them before they appear on the site/)).toBeInTheDocument();
  });
});
