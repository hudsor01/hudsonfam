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
import {
  PERMISSION_DENIED_MESSAGE,
  ACTION_FALLBACK_MESSAGE,
  ACTION_ERROR_COPY,
  FIELD_TOO_LONG_MESSAGE,
} from '@/lib/action-result';
import { fieldErrorMessage } from '@/lib/form-utils';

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

  // Review WR-01: an emptied description must reach the server as "" (stored as
  // null); undefined would leave the old text in place.
  it('sends an emptied description as "" so the server clears it', async () => {
    const action = vi.fn().mockResolvedValue({ ok: true });
    render(<CollectionForm action={action} initial={{ title: 'Trip', description: 'Old text' }} />);
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Collection$/ }));

    await waitFor(() => expect(action).toHaveBeenCalledWith({ title: 'Trip', description: '' }));
  });
});

// ---- DATA-03: readable errors, canSubmit gating, inline server field errors --

const SLUG_RESERVED_COPY = 'That title is reserved for a site page. Choose a different title.';
const submitButton = () => screen.getByRole('button', { name: /Collection$|\.\.\.$/ });

describe('fieldErrorMessage', () => {
  it('maps strings and issue objects, drops empties and dedupes', () => {
    expect(fieldErrorMessage(['a', { message: 'a' }, { message: 'b' }, null])).toBe('a, b');
  });

  it('returns undefined when nothing usable remains', () => {
    expect(fieldErrorMessage([])).toBeUndefined();
    expect(fieldErrorMessage([null, undefined, '', { message: '' }, { path: ['x'] }])).toBeUndefined();
  });
});

describe('CollectionForm validation (DATA-03)', () => {
  it('a pristine empty submit shows "Title is required", focuses Title, disables submit and never calls the action', async () => {
    const action = vi.fn().mockResolvedValue({ ok: true });
    render(<CollectionForm action={action} />);
    const button = submitButton();
    expect(button).toBeEnabled();

    fireEvent.click(button);

    expect(await screen.findByText('Title is required')).toBeInTheDocument();
    const title = screen.getByLabelText('Title');
    await waitFor(() => expect(title).toHaveFocus());
    await waitFor(() => expect(submitButton()).toBeDisabled());
    expect(action).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain('[object Object]');
  });

  it('ties the title error to the input with aria-invalid and aria-describedby', async () => {
    render(<CollectionForm action={vi.fn()} />);
    fireEvent.click(submitButton());

    const message = await screen.findByText('Title is required');
    const title = screen.getByLabelText('Title');
    expect(title).toHaveAttribute('aria-invalid', 'true');
    expect(message.id).toBeTruthy();
    expect(title.getAttribute('aria-describedby')).toContain(message.id);
  });

  it('re-enables submit once the title is valid', async () => {
    const action = vi.fn().mockResolvedValue({ ok: true });
    render(<CollectionForm action={action} />);
    fireEvent.click(submitButton());
    await waitFor(() => expect(submitButton()).toBeDisabled());

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Summer' } });

    await waitFor(() => expect(submitButton()).toBeEnabled());
    expect(screen.queryByText('Title is required')).toBeNull();
  });

  it('shows no error while typing into a fresh field before the first blur', async () => {
    render(<CollectionForm action={vi.fn()} />);
    const title = screen.getByLabelText('Title');

    fireEvent.change(title, { target: { value: 'a'.repeat(300) } });
    await waitFor(() => expect(submitButton()).toBeDisabled());
    expect(screen.queryByText(FIELD_TOO_LONG_MESSAGE)).toBeNull();
    expect(title).not.toHaveAttribute('aria-invalid');

    fireEvent.blur(title);
    expect(await screen.findByText(FIELD_TOO_LONG_MESSAGE)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('[object Object]');
  });

  it('renders Description through the shared Textarea (forms guard, IN-C04)', () => {
    render(<CollectionForm action={vi.fn()} />);
    const description = screen.getByLabelText('Description');
    expect(description.tagName).toBe('TEXTAREA');
    expect(description).toHaveAttribute('data-slot', 'textarea');
    expect(description).toHaveClass('border-input-border');
  });

  it('shows a readable description error tied to the textarea after blur', async () => {
    render(<CollectionForm action={vi.fn()} />);
    const description = screen.getByLabelText('Description');

    fireEvent.change(description, { target: { value: 'd'.repeat(2001) } });
    fireEvent.blur(description);

    const message = await screen.findByText(FIELD_TOO_LONG_MESSAGE);
    expect(message).toHaveAttribute('id', 'description-error');
    expect(description).toHaveAttribute('aria-invalid', 'true');
    expect(description).toHaveAttribute('aria-describedby', 'description-error');
    expect(description).toHaveClass('border-destructive');
    expect(document.body.textContent).not.toContain('[object Object]');
  });

  it('focuses Description when it is the only invalid field on submit', async () => {
    const action = vi.fn();
    render(<CollectionForm action={action} />);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Summer' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'd'.repeat(2001) } });

    fireEvent.submit(screen.getByLabelText('Title').closest('form')!);

    await waitFor(() => expect(screen.getByLabelText('Description')).toHaveFocus());
    expect(action).not.toHaveBeenCalled();
  });
});

describe('CollectionForm server field errors (DATA-03)', () => {
  it.each([
    ['SLUG_RESERVED', SLUG_RESERVED_COPY],
    ['SLUG_TAKEN', ACTION_ERROR_COPY.SLUG_TAKEN!],
    ['TITLE_REQUIRED', 'Title is required'],
    ['FIELD_TOO_LONG', FIELD_TOO_LONG_MESSAGE],
  ])('%s renders under Title with no toast and focuses Title', async (code, copy) => {
    const action = vi.fn().mockResolvedValue({ ok: false, error: code });
    render(<CollectionForm action={action} successHref="/dashboard/photos/albums" />);
    submitWithTitle('Featured');

    const message = await screen.findByText(copy);
    const title = screen.getByLabelText('Title');
    expect(title).toHaveAttribute('aria-invalid', 'true');
    expect(title.getAttribute('aria-describedby')).toContain(message.id);
    await waitFor(() => expect(title).toHaveFocus());
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('clears the server error on the next Title change', async () => {
    const action = vi.fn().mockResolvedValue({ ok: false, error: 'SLUG_RESERVED' });
    render(<CollectionForm action={action} />);
    submitWithTitle('Featured');
    expect(await screen.findByText(SLUG_RESERVED_COPY)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Featured trips' } });

    expect(screen.queryByText(SLUG_RESERVED_COPY)).toBeNull();
    expect(screen.getByLabelText('Title')).not.toHaveAttribute('aria-invalid');
  });

  // Review IN-01: a too-long description is reported under Description, not Title.
  it('DESCRIPTION_TOO_LONG renders under Description with no toast and focuses it', async () => {
    const action = vi.fn().mockResolvedValue({ ok: false, error: 'DESCRIPTION_TOO_LONG' });
    render(<CollectionForm action={action} />);
    submitWithTitle('Summer');

    const message = await screen.findByText(FIELD_TOO_LONG_MESSAGE);
    const description = screen.getByLabelText('Description');
    expect(message).toHaveAttribute('id', 'description-error');
    expect(description).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(description).toHaveFocus());
    expect(screen.getByLabelText('Title')).not.toHaveAttribute('aria-invalid');
    expect(toast.error).not.toHaveBeenCalled();

    fireEvent.change(description, { target: { value: 'Shorter' } });
    expect(screen.queryByText(FIELD_TOO_LONG_MESSAGE)).toBeNull();
  });

  it('PERMISSION_DENIED still toasts and renders nothing inline', async () => {
    const action = vi.fn().mockResolvedValue({ ok: false, error: 'PERMISSION_DENIED' });
    render(<CollectionForm action={action} />);
    submitWithTitle('Summer');

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(PERMISSION_DENIED_MESSAGE));
    expect(screen.getByLabelText('Title')).not.toHaveAttribute('aria-invalid');
  });
});

describe('CollectionForm pending labels', () => {
  function deferred() {
    let resolve!: (v: unknown) => void;
    const promise = new Promise((r) => {
      resolve = r;
    });
    return { promise, resolve };
  }

  it('reads "Creating..." and is disabled while a create is in flight', async () => {
    const pending = deferred();
    const action = vi.fn().mockReturnValue(pending.promise);
    render(<CollectionForm action={action} />);
    submitWithTitle('Summer');

    const button = await screen.findByRole('button', { name: 'Creating...' });
    expect(button).toBeDisabled();

    pending.resolve({ ok: true });
    expect(await screen.findByRole('button', { name: 'Create Collection' })).toBeEnabled();
  });

  it('reads "Saving..." while an edit is in flight', async () => {
    const pending = deferred();
    const action = vi.fn().mockReturnValue(pending.promise);
    render(<CollectionForm action={action} initial={{ title: 'Old', description: null }} />);
    submitWithTitle('New');

    expect(await screen.findByRole('button', { name: 'Saving...' })).toBeDisabled();

    pending.resolve({ ok: true });
    expect(await screen.findByRole('button', { name: 'Update Collection' })).toBeEnabled();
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
