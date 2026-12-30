// FIX-03: every photo that needs review, one after another, in one sitting.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
const actions = vi.hoisted(() => ({ reviewAltText: vi.fn(), retryAltText: vi.fn() }));
vi.mock('@/lib/photo-alt-actions', () => actions);

import { ReviewAllButton } from '@/app/(dashboard)/dashboard/photos/review-all-button';
import { ALT_COPY } from '@/lib/alt-text-config';

const items = ['One', 'Two', 'Three'].map((altText, i) => ({
  photoId: `p${i + 1}`,
  review: {
    altText,
    captionSuggestion: null,
    caption: null,
    state: 'review' as const,
    requested: false,
    lastAttemptFailed: false,
  },
}));
const text = () => screen.getByLabelText(ALT_COPY.altLabel) as HTMLTextAreaElement;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  vi.clearAllMocks();
  actions.reviewAltText.mockResolvedValue({ ok: true });
  render(<ReviewAllButton items={items} />);
  press(ALT_COPY.reviewAll);
});

describe('ReviewAllButton', () => {
  it('saves, corrects and skips in turn, then refreshes once', async () => {
    expect(screen.getByText('Photo 1 of 3')).toBeTruthy();
    press(ALT_COPY.accept);
    await screen.findByText('Photo 2 of 3');
    expect(text().value).toBe('Two');
    expect(router.refresh).not.toHaveBeenCalled();

    press(ALT_COPY.skip);
    expect(screen.getByText('Photo 3 of 3')).toBeTruthy();
    fireEvent.change(text(), { target: { value: 'Three, corrected' } });
    press(ALT_COPY.saveChanges);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(actions.reviewAltText.mock.calls.map(([a]) => [a.photoId, a.altText])).toEqual([
      ['p1', 'One'],
      ['p3', 'Three, corrected'],
    ]);
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith('2 descriptions saved.');
  });

  it('stays on the photo when saving fails', async () => {
    actions.reviewAltText.mockResolvedValue({ ok: false, error: 'SERVER' });
    press(ALT_COPY.accept);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByText('Photo 1 of 3')).toBeTruthy();
  });

  it('keeps what was saved when closed part way', async () => {
    press(ALT_COPY.accept);
    await screen.findByText('Photo 2 of 3');
    press('Close');
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
    expect(toast.success).toHaveBeenCalledWith('1 description saved.');
  });
});
