// INVITE-01: the owner looks at the photos a signed-in relative sent.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
const approvePhotos = vi.hoisted(() => vi.fn());
vi.mock('@/lib/shared-actions', () => ({ approvePhotos }));
const deletePhoto = vi.hoisted(() => vi.fn());
vi.mock('@/lib/dashboard-actions', () => ({ deletePhoto }));
vi.mock('@/lib/photo-details-actions', () => ({ savePhotoDetails: vi.fn() }));
vi.mock('@/lib/photo-alt-actions', () => ({ reviewAltText: vi.fn(), retryAltText: vi.fn() }));

import { PhotosCard } from '@/app/(dashboard)/dashboard/shared/photos-card';

const NONE = { caption: '', date: '', place: '', people: [] };
const told = { ...NONE, caption: 'At the lake', people: [{ personId: 'ann', name: 'Ann Hudson' }] };
const photos = [
  { id: 'p1', details: told, initial: told, suggestion: null },
  // The camera knows the date, but the sender didn't write it.
  { id: 'p2', details: NONE, initial: { ...NONE, date: 'July 4, 2019' }, suggestion: null },
];
const show = (list = photos) =>
  render(<PhotosCard name="Ann" photos={list} albums={[{ id: 'c1', title: 'Lake' }]} people={[]} />);

beforeEach(() => {
  vi.clearAllMocks();
  approvePhotos.mockResolvedValue({ ok: true });
  deletePhoto.mockResolvedValue({ ok: true });
});

describe('PhotosCard', () => {
  it('shows what the sender wrote under each photo', () => {
    show();
    expect(screen.getByText('At the lake · Ann Hudson')).toBeInTheDocument();
    expect(screen.getByText('Nothing written about it')).toBeInTheDocument();
  });

  it('approves all of them only after asking, with exactly the words shown', async () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Approve all 2 from Ann' }));
    expect(approvePhotos).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Approve all' }));
    await waitFor(() =>
      expect(approvePhotos).toHaveBeenCalledWith([{ id: 'p1', details: told }, { id: 'p2', details: NONE }], 'photos'),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('declines one photo, and offers no "all" for a single one', async () => {
    show([photos[0]]);
    expect(screen.queryByRole('button', { name: /^Approve all/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Decline photo 1 from Ann' }));
    await waitFor(() => expect(deletePhoto).toHaveBeenCalledWith('p1'));
  });

  it('asks the owner to look again when something changed', async () => {
    approvePhotos.mockResolvedValue({ ok: false, error: 'CONCURRENT_CHANGE' });
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Approve all 2 from Ann' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Approve all' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Look at them again/)));
    expect(toast.success).not.toHaveBeenCalled();
  });
});
