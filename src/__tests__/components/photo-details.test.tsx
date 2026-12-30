// STORY-01, STORY-03: the owner's photo details window.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
const savePhotoDetails = vi.hoisted(() => vi.fn());
vi.mock('@/lib/photo-details-actions', () => ({ savePhotoDetails }));
const approvePhotos = vi.hoisted(() => vi.fn());
vi.mock('@/lib/shared-actions', () => ({ approvePhotos }));
vi.mock('@/lib/photo-alt-actions', () => ({ reviewAltText: vi.fn(), retryAltText: vi.fn() }));

import { PhotoDetails } from '@/app/(dashboard)/dashboard/photos/photo-details';

const EMPTY = { caption: '', date: '', place: '', people: [] };
const people = [
  { id: 'ann', name: 'Ann Hudson', dates: '1950–2010', names: 'Ann Hudson' },
  { id: 'bob', name: 'Bob Hudson', dates: '', names: 'Bob Hudson' },
];

function open(over: object = {}) {
  render(
    <PhotoDetails photoId="p1" photoName="Beach" initial={EMPTY} saved={false} suggestion={null} people={people} {...over} />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Add details for Beach' }));
}
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save details' }));

describe('PhotoDetails', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    savePhotoDetails.mockResolvedValue({ ok: true });
  });

  it('saves the words, someone from the tree and a typed name', async () => {
    open();
    type('Caption', 'Out fishing');
    type('When', 'about 1985');
    type('Where', 'Port Aransas');
    fireEvent.click(screen.getByRole('button', { name: 'Add someone' }));
    fireEvent.click(await screen.findByRole('option', { name: /Ann Hudson/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add someone' }));
    expect(screen.queryByRole('option', { name: /Ann Hudson/ })).toBeNull();
    fireEvent.change(screen.getByPlaceholderText(/Search the tree/), { target: { value: 'A friend' } });
    fireEvent.click(await screen.findByRole('option', { name: /Add “A friend”/ }));
    save();
    await waitFor(() =>
      expect(savePhotoDetails).toHaveBeenCalledWith('p1', {
        caption: 'Out fishing',
        date: 'about 1985',
        place: 'Port Aransas',
        people: [{ personId: 'ann', name: 'Ann Hudson' }, { personId: null, name: 'A friend' }],
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(refresh).toHaveBeenCalled();
  });

  it('says what is wrong with a date and saves nothing', async () => {
    open();
    type('When', 'last summer');
    save();
    await waitFor(() => expect(screen.getByLabelText('When').getAttribute('aria-invalid')).toBe('true'));
    expect(savePhotoDetails).not.toHaveBeenCalled();
  });

  it('removes someone, and fills in the suggested caption only when asked', async () => {
    open({ initial: { ...EMPTY, people: [{ personId: 'ann', name: 'Ann Hudson' }] }, suggestion: 'A day out' });
    expect(screen.getByLabelText<HTMLTextAreaElement>('Caption').value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Use this' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Ann Hudson' }));
    save();
    await waitFor(() => expect(savePhotoDetails).toHaveBeenCalledWith('p1', { ...EMPTY, caption: 'A day out' }));
  });

  it('keeps what was typed when the save fails', async () => {
    savePhotoDetails.mockResolvedValue({ ok: false, error: 'CONCURRENT_CHANGE' });
    open();
    type('Caption', 'Out fishing');
    save();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByLabelText<HTMLTextAreaElement>('Caption').value).toBe('Out fishing');
  });

  // INVITE-04
  it('tells the sender when the photo was approved meanwhile', async () => {
    savePhotoDetails.mockResolvedValue({ ok: false, error: 'PERMISSION_DENIED' });
    open({ mode: 'waiting' });
    save();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/on the site already/)));
    expect(refresh).toHaveBeenCalled();
  });

  it('approves with what the owner put right', async () => {
    approvePhotos.mockResolvedValue({ ok: true });
    render(
      <PhotoDetails mode="approve" photoId="p1" photoName="photo 1 from Ann" initial={{ ...EMPTY, caption: 'Teh lake' }} saved suggestion={null} people={people} albums={[]} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Review photo 1 from Ann' }));
    type('Caption', 'The lake');
    expect(screen.getByLabelText('Show it in')).toHaveTextContent('Photos page');
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(approvePhotos).toHaveBeenCalledWith([{ id: 'p1', details: { ...EMPTY, caption: 'The lake' } }], 'photos'));
    expect(savePhotoDetails).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
