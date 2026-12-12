import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

// ---- mocks (hoisted) --------------------------------------------------------

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
const redirect = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => router, redirect }));

const collectionActions = vi.hoisted(() => ({ createCollection: vi.fn() }));
vi.mock('@/lib/collection-actions', () => collectionActions);

// The page now awaits connection() and its own requireRole (AUTHZ-07).
vi.mock('next/server', () => ({ connection: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/session', () => ({ requireRole: vi.fn().mockResolvedValue({}) }));

import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { CollectionForm } from '@/app/(dashboard)/dashboard/photos/albums/collection-form';
import NewCollectionPage from '@/app/(dashboard)/dashboard/photos/albums/new/page';
import { PERMISSION_DENIED_MESSAGE, ACTION_FALLBACK_MESSAGE } from '@/lib/action-result';

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

function submitWithTitle(title: string) {
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: title } });
  fireEvent.click(screen.getByRole('button', { name: /Collection$/ }));
}

describe('CollectionForm create', () => {
  it('toasts success and navigates to successHref when the action resolves ok', async () => {
    const action = vi.fn().mockResolvedValue({ ok: true });
    render(<CollectionForm action={action} successHref="/dashboard/photos/albums" />);
    submitWithTitle('Summer 2026');

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Collection created'));
    expect(action).toHaveBeenCalledWith({ title: 'Summer 2026', description: undefined });
    expect(router.push).toHaveBeenCalledWith('/dashboard/photos/albums');
    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.queryByText(ACTION_FALLBACK_MESSAGE)).toBeNull();
  });

  // UI-SPEC (44): collection action errors are reported once, via toast.error —
  // never also as an inline banner above the form.
  it('toasts mapped copy once, with no inline banner, no success toast and no navigation on an error code', async () => {
    const action = vi.fn().mockResolvedValue({ ok: false, error: 'PERMISSION_DENIED' });
    render(<CollectionForm action={action} successHref="/dashboard/photos/albums" />);
    submitWithTitle('Summer 2026');

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(PERMISSION_DENIED_MESSAGE));
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(PERMISSION_DENIED_MESSAGE)).toBeNull();
    expect(toast.success).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('toasts generic copy once, with no inline banner and no navigation when the action throws', async () => {
    const action = vi.fn().mockRejectedValue(new Error('boom'));
    render(<CollectionForm action={action} successHref="/dashboard/photos/albums" />);
    submitWithTitle('Summer 2026');

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(ACTION_FALLBACK_MESSAGE));
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(ACTION_FALLBACK_MESSAGE)).toBeNull();
    expect(toast.success).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('CollectionForm update', () => {
  it('toasts "Collection updated" and stays on the page without successHref', async () => {
    const action = vi.fn().mockResolvedValue({ ok: true });
    render(
      <CollectionForm action={action} initial={{ title: 'Old title', description: null }} />
    );
    submitWithTitle('New title');

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Collection updated'));
    expect(router.push).not.toHaveBeenCalled();
  });
});

type FormProps = Parameters<typeof CollectionForm>[0];

function findCollectionForm(node: ReactNode): ReactElement<FormProps> | null {
  if (!isValidElement(node)) return null;
  if (node.type === CollectionForm) return node as ReactElement<FormProps>;
  const children = (node.props as { children?: ReactNode }).children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = findCollectionForm(child);
    if (found) return found;
  }
  return null;
}

describe('NewCollectionPage create action', () => {
  // A server-action redirect() rejects the client's awaited promise, which the
  // form would report as "Something went wrong" after a successful create.
  it('returns the ok result instead of redirecting, and hands navigation to the form', async () => {
    collectionActions.createCollection.mockResolvedValue({ ok: true });
    const form = findCollectionForm(await NewCollectionPage());
    expect(form).not.toBeNull();
    expect(form!.props.successHref).toBe('/dashboard/photos/albums');

    const result = await form!.props.action({ title: 'Summer 2026' });
    expect(result).toEqual({ ok: true });
    expect(redirect).not.toHaveBeenCalled();
  });

  it('passes an error result through unchanged', async () => {
    collectionActions.createCollection.mockResolvedValue({ ok: false, error: 'TITLE_REQUIRED' });
    const form = findCollectionForm(await NewCollectionPage());
    const result = await form!.props.action({ title: ' ' });
    expect(result).toEqual({ ok: false, error: 'TITLE_REQUIRED' });
    expect(redirect).not.toHaveBeenCalled();
  });
});
