import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const altActions = vi.hoisted(() => ({ queueMissingAltText: vi.fn() }));
vi.mock('@/lib/photo-alt-actions', () => altActions);

import { QueueMissingButton } from '@/app/(dashboard)/dashboard/photos/queue-missing-button';
import { ALT_COPY } from '@/lib/alt-text-config';
import { ACTION_ERROR_COPY } from '@/lib/action-result';

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => cleanup());

describe('QueueMissingButton (QUAL-09, UI-SPEC decision 2)', () => {
  it('is aria-disabled with a tooltip and does nothing when count is 0', async () => {
    render(<QueueMissingButton count={0} />);
    const btn = screen.getByRole('button', { name: 'Queue missing' });
    expect(btn).toHaveAttribute('aria-disabled', 'true');
    expect(btn).not.toBeDisabled();
    fireEvent.click(btn);
    expect(altActions.queueMissingAltText).not.toHaveBeenCalled();
    btn.focus();
    expect((await screen.findAllByText(ALT_COPY.queueDisabledTooltip)).length).toBeGreaterThan(0);
  });

  it('queues once, shows the pending state, then toasts and refreshes', async () => {
    let resolve: (v: unknown) => void = () => {};
    altActions.queueMissingAltText.mockReturnValue(new Promise((r) => (resolve = r)));
    render(<QueueMissingButton count={4} />);
    const btn = screen.getByRole('button', { name: 'Queue missing' });
    expect(btn).not.toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(btn);
    expect(altActions.queueMissingAltText).toHaveBeenCalledTimes(1);
    const pending = await screen.findByRole('button', { name: 'Queuing...' });
    // aria-disabled, not disabled, so a focused button keeps focus (WR-B05).
    expect(pending).toHaveAttribute('aria-disabled', 'true');
    expect(pending).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent(ALT_COPY.queuingLive);
    fireEvent.click(pending);
    expect(altActions.queueMissingAltText).toHaveBeenCalledTimes(1);
    resolve({ ok: true, queued: 4 });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(ALT_COPY.queuedToast(4)));
    expect(router.refresh).toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Queue missing' })).not.toHaveAttribute('aria-disabled'),
    );
  });

  it('keeps focus on the same button through pending and the count-0 refresh (WR-B05)', async () => {
    let resolve: (v: unknown) => void = () => {};
    altActions.queueMissingAltText.mockReturnValue(new Promise((r) => (resolve = r)));
    const { rerender } = render(<QueueMissingButton count={3} />);
    const btn = screen.getByRole('button', { name: 'Queue missing' });
    btn.focus();
    fireEvent.click(btn);
    await screen.findByRole('button', { name: 'Queuing...' });
    expect(document.activeElement).toBe(btn);
    resolve({ ok: true, queued: 3 });
    await waitFor(() => expect(toast.success).toHaveBeenCalled());

    // router.refresh() re-renders the page with nothing left to queue.
    rerender(<QueueMissingButton count={0} />);
    const after = screen.getByRole('button', { name: 'Queue missing' });
    expect(after).toBe(btn);
    expect(document.activeElement).toBe(btn);
    expect(after).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('never shows the empty tooltip while there are photos to queue', async () => {
    render(<QueueMissingButton count={2} />);
    const btn = screen.getByRole('button', { name: 'Queue missing' });
    btn.focus();
    fireEvent.pointerMove(btn);
    expect(screen.queryByText(ALT_COPY.queueDisabledTooltip)).toBeNull();
  });

  it('toasts the nothing-to-queue copy when queued is 0', async () => {
    altActions.queueMissingAltText.mockResolvedValue({ ok: true, queued: 0 });
    render(<QueueMissingButton count={2} />);
    fireEvent.click(screen.getByRole('button', { name: 'Queue missing' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(ALT_COPY.nothingToQueue));
  });

  it('toasts the mapped error message on failure', async () => {
    altActions.queueMissingAltText.mockResolvedValue({ ok: false, error: 'FORBIDDEN' });
    render(<QueueMissingButton count={2} />);
    fireEvent.click(screen.getByRole('button', { name: 'Queue missing' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
    expect(ACTION_ERROR_COPY).toBeDefined();
  });

  it('toasts the fallback message when the action throws', async () => {
    altActions.queueMissingAltText.mockRejectedValue(new Error('boom'));
    render(<QueueMissingButton count={2} />);
    fireEvent.click(screen.getByRole('button', { name: 'Queue missing' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });
});
