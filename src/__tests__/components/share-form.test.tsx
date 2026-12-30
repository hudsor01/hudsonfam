// SHARE-02, SHARE-04, MEM-03: the form anyone can use.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const { prepareFile } = vi.hoisted(() => ({ prepareFile: vi.fn() }));
vi.mock('@/lib/prepare-image', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/prepare-image')>()),
  prepareFile,
}));

import { ShareForm } from '@/app/(public)/share/share-form';
import { PrepareError } from '@/lib/prepare-image';
import { UPLOAD_COPY } from '@/lib/upload-constants';

const fetchMock = vi.fn();
const answer = (status: number, error?: string) => new Response(JSON.stringify(error ? { error } : { ok: true }), { status });
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const pick = (...names: string[]) =>
  fireEvent.change(document.getElementById('share-photos')!, {
    target: { files: names.map((n) => new File(['x'], n, { type: 'image/jpeg' })) },
  });
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Send' }));
const urls = () => fetchMock.mock.calls.map((c) => c[0]);
const words = (call: number) => JSON.parse(fetchMock.mock.calls[call][1].body);

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => answer(201));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('scrollTo', vi.fn());
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  prepareFile.mockReset().mockResolvedValue({ blob: new Blob(['x']), fileName: 'a.jpg', takenAt: null });
});

describe('ShareForm', () => {
  it('sends a memory and says it will be looked at first', async () => {
    render(<ShareForm about="memorial" />);
    expect(screen.getByRole('radio', { name: 'Richard Hudson Sr.' }).getAttribute('aria-checked')).toBe('true');
    type('A memory', 'He taught me to fish.');
    type('Your name', 'Ann');
    send();
    const heading = await screen.findByRole('heading', { name: 'Thank you' });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText(/look at it before it appears/)).toBeTruthy();
    expect(urls()).toEqual(['/api/share']);
    expect(words(0)).toMatchObject({ about: 'memorial', name: 'Ann', memory: 'He taught me to fish.' });
  });

  it('asks for a name, and for something to send', async () => {
    render(<ShareForm about="family" />);
    send();
    expect(await screen.findByText('Please tell us your name.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Your name'));
    type('Your name', 'Ann');
    send();
    expect((await screen.findByRole('alert')).textContent).toContain('Choose a photo or write something first.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps everything typed when the connection drops, and sends the same item again', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    render(<ShareForm about="family" />);
    type('A memory', 'A long story');
    type('Your name', 'Ann');
    send();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(UPLOAD_COPY.network);
    expect(document.activeElement).toBe(alert);
    expect((screen.getByLabelText('A memory') as HTMLTextAreaElement).value).toBe('A long story');
    send();
    await screen.findByRole('heading', { name: 'Thank you' });
    expect(words(1).id).toBe(words(0).id);
  });

  it('sends again only the photos that did not go', async () => {
    prepareFile.mockImplementation(async (f: File) => {
      if (f.name === 'bad.jpg') throw new PrepareError('unreadable');
      return { blob: new Blob(['x']), fileName: f.name, takenAt: '2019-07-04T10:00:00' };
    });
    render(<ShareForm about="family" />);
    type('Your name', 'Ann');
    pick('good.jpg', 'bad.jpg');
    send();
    expect((await screen.findByRole('alert')).textContent).toMatch(/^1 photo didn’t go through/);
    expect(screen.getByText(UPLOAD_COPY.unreadable)).toBeTruthy();
    expect(urls()).toEqual(['/api/share', '/api/share/photo']);
    expect(fetchMock.mock.calls[1][1].body.get('itemId')).toBe(words(0).id);
    expect(screen.queryByRole('button', { name: 'Remove good.jpg' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove bad.jpg' }));
    send();
    await screen.findByRole('heading', { name: 'Thank you' });
    expect(urls()).toEqual(['/api/share', '/api/share/photo', '/api/share']);
  });

  it('stops at a limit, and starts a new item once the first is closed', async () => {
    fetchMock.mockImplementation(async (url: string) => (url === '/api/share' ? answer(201) : answer(409, 'Closed.')));
    render(<ShareForm about="family" />);
    type('Your name', 'Ann');
    pick('a.jpg', 'b.jpg');
    send();
    expect((await screen.findByRole('alert')).textContent).toBe('2 photos didn’t go through. Closed.');
    expect(urls()).toEqual(['/api/share', '/api/share/photo']);
    fetchMock.mockImplementation(async () => answer(201));
    send();
    await screen.findByRole('heading', { name: 'Thank you' });
    expect(words(2).id).not.toBe(words(0).id);
  });

  it('starts empty for the next one, keeping the name', async () => {
    render(<ShareForm about="memorial" />);
    type('A memory', 'One');
    type('Your name', 'Ann');
    send();
    fireEvent.click(await screen.findByRole('button', { name: 'Share something else' }));
    await waitFor(() => expect((screen.getByLabelText('A memory') as HTMLTextAreaElement).value).toBe(''));
    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('Ann');
    expect(screen.getByRole('radio', { name: 'Richard Hudson Sr.' }).getAttribute('aria-checked')).toBe('true');
    type('A memory', 'Two');
    send();
    await screen.findByRole('heading', { name: 'Thank you' });
    expect(words(1).id).not.toBe(words(0).id);
  });
});
