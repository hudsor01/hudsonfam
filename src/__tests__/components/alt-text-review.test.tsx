import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';

// ---- mocks (hoisted) --------------------------------------------------------

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const altActions = vi.hoisted(() => ({ reviewAltText: vi.fn(), retryAltText: vi.fn() }));
vi.mock('@/lib/photo-alt-actions', () => altActions);

vi.mock('next/image', () => ({
  default: (props: { src: string; alt: string; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={props.src} alt={props.alt} className={props.className} />
  ),
}));

import { AltTextReview } from '@/app/(dashboard)/dashboard/photos/alt-text-review';
import type { AltReviewPhoto } from '@/lib/alt-text-state';
import { ALT_COPY } from '@/lib/alt-text-config';
import { PERMISSION_DENIED_MESSAGE, ACTION_ERROR_COPY } from '@/lib/action-result';

const review = (over: Partial<AltReviewPhoto> = {}): AltReviewPhoto => ({
  altText: 'A dog on a beach',
  captionSuggestion: 'Beach day',
  caption: null,
  state: 'review',
  requested: false,
  lastAttemptFailed: false,
  ...over,
});

function renderReview(over: Partial<AltReviewPhoto> = {}) {
  return render(
    <div>
      <nav id="alt-filter-nav" tabIndex={-1} aria-label="filter" />
      <button id="photo-actions-p1" type="button">
        actions
      </button>
      <AltTextReview photoId="p1" photoName="Beach day" review={review(over)} />
    </div>,
  );
}

function openDialog(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
  return screen.findByRole('dialog');
}

const altField = () => screen.getByLabelText(ALT_COPY.altLabel) as HTMLTextAreaElement;
const captionField = () => screen.getByLabelText(ALT_COPY.captionLabel) as HTMLTextAreaElement;

beforeEach(() => {
  vi.clearAllMocks();
  altActions.reviewAltText.mockResolvedValue({ ok: true });
  altActions.retryAltText.mockResolvedValue({ ok: true });
});

afterEach(() => {
  cleanup();
});

describe('AltTextReview badge', () => {
  it('renders the review badge with the photo in its name', () => {
    renderReview();
    const badge = screen.getByRole('button', { name: ALT_COPY.reviewBadgeLabel('Beach day') });
    expect(badge.textContent).toBe(ALT_COPY.reviewBadge);
    for (const cls of ['bg-secondary', 'text-secondary-foreground', 'border', 'border-border', 'h-6', 'px-2']) {
      expect(badge.className).toContain(cls);
    }
  });

  it('renders the queued badge with a dashed border', () => {
    renderReview({ state: 'queued', requested: true, altText: null, captionSuggestion: null });
    const badge = screen.getByRole('button', { name: ALT_COPY.queuedBadgeLabel('Beach day') });
    expect(badge.textContent).toBe(ALT_COPY.queuedBadge);
    for (const cls of ['bg-card', 'text-muted-foreground', 'border-dashed', 'border-border']) {
      expect(badge.className).toContain(cls);
    }
  });

  it('renders the missing badge in the destructive style', () => {
    renderReview({ state: 'missing', altText: null, captionSuggestion: null });
    const badge = screen.getByRole('button', { name: ALT_COPY.missingBadgeLabel('Beach day') });
    expect(badge.textContent).toBe(ALT_COPY.missingBadge);
    expect(badge.className).toContain('text-destructive');
    expect(badge.className).toContain('bg-destructive/10');
  });

  it('renders a low-emphasis Edit alt text control for a reviewed photo (WR-B07)', () => {
    renderReview({ state: 'reviewed', captionSuggestion: null });
    const edit = screen.getByRole('button', { name: ALT_COPY.editAltLabel('Beach day') });
    expect(edit.textContent).toBe(ALT_COPY.editAlt);
    expect(edit.className).toContain('text-muted-foreground');
    expect(edit.className).toContain('h-6');
    expect(edit.className).not.toContain('bg-secondary');
    expect(edit.className).not.toContain('text-destructive');
    expect(screen.queryByRole('button', { name: ALT_COPY.reviewBadgeLabel('Beach day') })).toBeNull();
  });
});

describe('editing reviewed alt text (WR-B07)', () => {
  const reviewedPhoto = {
    state: 'reviewed' as const,
    altText: 'A brown dog asleep on a porch',
    caption: 'Rex on a Sunday',
    captionSuggestion: null,
    lastAttemptFailed: true,
  };

  it('opens the same dialog prefilled with the reviewed values, without Reject or Try again', async () => {
    renderReview(reviewedPhoto);
    const dialog = await openDialog(ALT_COPY.editAltLabel('Beach day'));
    expect(within(dialog).getByRole('heading', { name: ALT_COPY.titleEdit })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(altField()));
    expect(altField().value).toBe('A brown dog asleep on a porch');
    expect(captionField().value).toBe('Rex on a Sunday');
    expect(within(dialog).queryByRole('alert')).toBeNull();
    expect(within(dialog).getByRole('status').textContent).toBe('');
    const labels = within(dialog)
      .getAllByRole('button')
      .map((b) => b.textContent)
      .filter((t) => t !== 'Close');
    expect(labels).toEqual([ALT_COPY.cancel, ALT_COPY.saveChanges]);
  });

  it('saves the corrected text and returns focus to the Edit control', async () => {
    renderReview(reviewedPhoto);
    const name = ALT_COPY.editAltLabel('Beach day');
    await openDialog(name);
    fireEvent.change(altField(), { target: { value: 'A brown dog asleep on a red porch' } });
    fireEvent.click(screen.getByRole('button', { name: ALT_COPY.saveChanges }));
    await waitFor(() =>
      expect(altActions.reviewAltText).toHaveBeenCalledWith({
        photoId: 'p1',
        altText: 'A brown dog asleep on a red porch',
        caption: 'Rex on a Sunday',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name })));
    expect(altActions.retryAltText).not.toHaveBeenCalled();
  });
});

describe('AltTextReview dialog', () => {
  it('opens prefilled with focus on Alt text, counters and footer order', async () => {
    renderReview();
    const dialog = await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    expect(within(dialog).getByRole('heading', { name: ALT_COPY.titleReview })).toBeTruthy();
    expect(within(dialog).getByText(ALT_COPY.description)).toBeTruthy();
    const img = dialog.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('src')).toContain('/api/images/p1');
    expect(img.getAttribute('src')).toContain('size=medium');

    await waitFor(() => expect(document.activeElement).toBe(altField()));
    expect(altField().value).toBe('A dog on a beach');
    expect(captionField().value).toBe('Beach day');
    expect(within(dialog).getByText('16/300')).toBeTruthy();
    expect(within(dialog).getByText('9/1000')).toBeTruthy();
    expect(within(dialog).getByText(ALT_COPY.captionHelper)).toBeTruthy();

    const labels = within(dialog)
      .getAllByRole('button')
      .map((b) => b.textContent)
      .filter((t) => t !== 'Close');
    expect(labels).toEqual([ALT_COPY.reject, ALT_COPY.tryAgain, ALT_COPY.cancel, ALT_COPY.accept]);
  });

  it('shows the saved caption when there is no suggestion', async () => {
    renderReview({ captionSuggestion: null, caption: 'Saved caption' });
    const dialog = await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    expect(captionField().value).toBe('Saved caption');
    expect(within(dialog).queryByText(ALT_COPY.captionSuggestionLabel)).toBeNull();
  });

  describe('an owner-written caption (CR-B01)', () => {
    const owned = { caption: "Mom's 60th", captionSuggestion: 'A warm moment' };

    it('shows the existing caption and offers the suggestion separately', async () => {
      renderReview(owned);
      const dialog = await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
      expect(captionField().value).toBe("Mom's 60th");
      expect(within(dialog).getByText(ALT_COPY.captionSuggestionLabel)).toBeTruthy();
      expect(within(dialog).getByText('A warm moment')).toBeTruthy();
      const describedBy = captionField().getAttribute('aria-describedby') ?? '';
      expect(describedBy.split(' ')).toContain('alt-caption-p1-suggestion');
    });

    it('Accept keeps the existing caption', async () => {
      renderReview(owned);
      await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
      fireEvent.click(screen.getByRole('button', { name: ALT_COPY.accept }));
      await waitFor(() =>
        expect(altActions.reviewAltText).toHaveBeenCalledWith({
          photoId: 'p1',
          altText: 'A dog on a beach',
          caption: "Mom's 60th",
        }),
      );
    });

    it('Reject clears the alt text but keeps the existing caption', async () => {
      renderReview(owned);
      await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
      fireEvent.click(screen.getByRole('button', { name: ALT_COPY.reject }));
      expect(altField().value).toBe('');
      expect(captionField().value).toBe("Mom's 60th");

      fireEvent.change(altField(), { target: { value: 'A cake with candles' } });
      fireEvent.click(screen.getByRole('button', { name: ALT_COPY.saveChanges }));
      await waitFor(() =>
        expect(altActions.reviewAltText).toHaveBeenCalledWith({
          photoId: 'p1',
          altText: 'A cake with candles',
          caption: "Mom's 60th",
        }),
      );
    });

    it('Use suggestion puts the suggestion in the field only when asked', async () => {
      renderReview(owned);
      await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
      const use = screen.getByRole('button', { name: ALT_COPY.useSuggestion }) as HTMLButtonElement;
      fireEvent.click(use);
      expect(captionField().value).toBe('A warm moment');
      expect(document.activeElement).toBe(captionField());
      expect(use.disabled).toBe(true);
      fireEvent.click(screen.getByRole('button', { name: ALT_COPY.saveChanges }));
      await waitFor(() =>
        expect(altActions.reviewAltText).toHaveBeenCalledWith({
          photoId: 'p1',
          altText: 'A dog on a beach',
          caption: 'A warm moment',
        }),
      );
    });

    it('offers nothing when the suggestion equals the caption', async () => {
      renderReview({ caption: 'Beach day', captionSuggestion: 'Beach day' });
      const dialog = await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
      expect(within(dialog).queryByRole('button', { name: ALT_COPY.useSuggestion })).toBeNull();
    });
  });

  it('accepts the shown values, toasts, refreshes and closes', async () => {
    renderReview();
    await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    fireEvent.click(screen.getByRole('button', { name: ALT_COPY.accept }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(ALT_COPY.savedToast));
    expect(altActions.reviewAltText).toHaveBeenCalledTimes(1);
    expect(altActions.reviewAltText).toHaveBeenCalledWith({
      photoId: 'p1',
      altText: 'A dog on a beach',
      caption: 'Beach day',
    });
    expect(router.refresh).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('switches Accept to Save changes once a field is edited', async () => {
    renderReview();
    await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    fireEvent.change(altField(), { target: { value: 'A brown dog on a beach' } });
    fireEvent.click(screen.getByRole('button', { name: ALT_COPY.saveChanges }));
    await waitFor(() =>
      expect(altActions.reviewAltText).toHaveBeenCalledWith({
        photoId: 'p1',
        altText: 'A brown dog on a beach',
        caption: 'Beach day',
      }),
    );
  });

  it('Reject clears the AI alt text and caption, focuses Alt text, saves nothing, then requires alt text', async () => {
    renderReview();
    await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    fireEvent.click(screen.getByRole('button', { name: ALT_COPY.reject }));

    expect(altField().value).toBe('');
    expect(captionField().value).toBe('');
    await waitFor(() => expect(document.activeElement).toBe(altField()));
    expect(screen.getByText(ALT_COPY.rejectHelper)).toBeTruthy();
    expect(altActions.reviewAltText).not.toHaveBeenCalled();
    expect(altActions.retryAltText).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: ALT_COPY.saveChanges }));
    expect(await screen.findByText(ALT_COPY.altRequired)).toBeTruthy();
    expect(altField().getAttribute('aria-invalid')).toBe('true');
    expect(altActions.reviewAltText).not.toHaveBeenCalled();
  });

  it('Try again queues, keeps the dialog and the values, and shows the queued status', async () => {
    renderReview();
    await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    fireEvent.click(screen.getByRole('button', { name: ALT_COPY.tryAgain }));

    await waitFor(() => expect(altActions.retryAltText).toHaveBeenCalledWith('p1'));
    expect(await screen.findByRole('status')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(ALT_COPY.queuedStatus));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(altField().value).toBe('A dog on a beach');
  });

  it('disables Reject and Try again and shows Queuing... while pending', async () => {
    let resolve: (v: { ok: true }) => void = () => {};
    altActions.retryAltText.mockReturnValue(new Promise((r) => (resolve = r)));
    renderReview();
    await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    fireEvent.click(screen.getByRole('button', { name: ALT_COPY.tryAgain }));

    const pending = await screen.findByRole('button', { name: ALT_COPY.queuing });
    expect((pending as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: ALT_COPY.reject }) as HTMLButtonElement).disabled).toBe(true);
    resolve({ ok: true });
    await waitFor(() => expect(screen.getByRole('button', { name: ALT_COPY.tryAgain })).toBeTruthy());
  });

  it('toasts the mapped error when Try again fails and shows no queued status', async () => {
    altActions.retryAltText.mockResolvedValue({ ok: false, error: 'PERMISSION_DENIED' });
    renderReview();
    await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    fireEvent.click(screen.getByRole('button', { name: ALT_COPY.tryAgain }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(PERMISSION_DENIED_MESSAGE));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('shows the failure alert and Add alt text title for a missing photo whose last attempt failed', async () => {
    renderReview({
      state: 'missing',
      altText: null,
      captionSuggestion: null,
      lastAttemptFailed: true,
    });
    const dialog = await openDialog(ALT_COPY.missingBadgeLabel('Beach day'));
    expect(within(dialog).getByRole('heading', { name: ALT_COPY.titleAdd })).toBeTruthy();
    expect(within(dialog).getByRole('alert').textContent).toBe(ALT_COPY.failureAlert);
    expect(altField().value).toBe('');
    expect(captionField().value).toBe('');
  });

  it('shows the queued status on open for a queued photo', async () => {
    renderReview({ state: 'queued', requested: true, altText: null, captionSuggestion: null });
    const dialog = await openDialog(ALT_COPY.queuedBadgeLabel('Beach day'));
    expect(within(dialog).getByRole('heading', { name: ALT_COPY.titleAdd })).toBeTruthy();
    expect(within(dialog).getByRole('status').textContent).toBe(ALT_COPY.queuedStatus);
    expect(within(dialog).queryByRole('alert')).toBeNull();
  });

  it('a pending suggestion that was re-queued keeps the review badge and title, with the queued status (WR-B02)', async () => {
    renderReview({ state: 'review', requested: true });
    const dialog = await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    expect(within(dialog).getByRole('heading', { name: ALT_COPY.titleReview })).toBeTruthy();
    expect(within(dialog).getByRole('status').textContent).toBe(ALT_COPY.queuedStatus);
    expect(altField().value).toBe('A dog on a beach');
    expect(screen.getByRole('button', { name: ALT_COPY.accept })).toBeTruthy();
  });

  it('keeps the dialog open and toasts the mapped message on an error result', async () => {
    altActions.reviewAltText.mockResolvedValue({ ok: false, error: 'PERMISSION_DENIED' });
    renderReview();
    await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    fireEvent.click(screen.getByRole('button', { name: ALT_COPY.accept }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(PERMISSION_DENIED_MESSAGE));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('closes on NOT_FOUND after toasting the mapped message', async () => {
    altActions.reviewAltText.mockResolvedValue({ ok: false, error: 'NOT_FOUND' });
    renderReview();
    await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    fireEvent.click(screen.getByRole('button', { name: ALT_COPY.accept }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(ACTION_ERROR_COPY.NOT_FOUND));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('Cancel closes without saving and focus returns to the badge', async () => {
    renderReview();
    const name = ALT_COPY.reviewBadgeLabel('Beach day');
    await openDialog(name);
    fireEvent.click(screen.getByRole('button', { name: ALT_COPY.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(altActions.reviewAltText).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name })));
  });

  it('Escape closes and focus returns to the badge', async () => {
    renderReview();
    const name = ALT_COPY.reviewBadgeLabel('Beach day');
    await openDialog(name);
    fireEvent.keyDown(altField(), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name })));
  });

  it('moves focus to the photo actions trigger when the badge is gone after a save', async () => {
    renderReview();
    await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    fireEvent.click(screen.getByRole('button', { name: ALT_COPY.accept }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById('photo-actions-p1')));
  });

  it('falls back to the filter nav when the actions trigger is gone too', async () => {
    renderReview();
    document.getElementById('photo-actions-p1')?.remove();
    await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    fireEvent.click(screen.getByRole('button', { name: ALT_COPY.accept }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById('alt-filter-nav')));
  });

  it('ties each field to its helper and error ids as a plain id list (IN-B03)', async () => {
    renderReview();
    await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    expect(altField().getAttribute('aria-describedby')).toBe('alt-text-p1-helper');
    fireEvent.change(altField(), { target: { value: '' } });
    fireEvent.blur(altField());
    await screen.findByText(ALT_COPY.altRequired);
    expect(altField().getAttribute('aria-describedby')).toBe('alt-text-p1-helper alt-text-p1-error');
    expect(captionField().getAttribute('aria-describedby')).toBe('alt-caption-p1-helper');
  });

  it('shows the too-long message after blur at 301 characters', async () => {
    renderReview();
    await openDialog(ALT_COPY.reviewBadgeLabel('Beach day'));
    fireEvent.change(altField(), { target: { value: 'a'.repeat(301) } });
    fireEvent.blur(altField());
    expect(await screen.findByText(ALT_COPY.altTooLong)).toBeTruthy();
    expect(altField().getAttribute('aria-invalid')).toBe('true');
  });
});
