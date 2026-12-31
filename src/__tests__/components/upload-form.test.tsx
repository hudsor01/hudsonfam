import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { StrictMode } from 'react';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';

// ---- mocks (hoisted) --------------------------------------------------------

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const prepare = vi.hoisted(() => ({ prepareFile: vi.fn() }));
vi.mock('@/lib/prepare-image', async () => {
  const actual = await vi.importActual<
    typeof import('@/lib/prepare-image')
  >('@/lib/prepare-image');
  return { ...actual, prepareFile: prepare.prepareFile };
});

import { UploadForm } from '@/app/(dashboard)/dashboard/photos/upload/upload-form';
import { PrepareError } from '@/lib/prepare-image';
import { UPLOAD_COPY } from '@/lib/upload-constants';

// ---- helpers ------------------------------------------------------------------

let urlCounter = 0;
const createObjectURL = vi.fn(() => `blob:mock/${++urlCounter}`);
const revokeObjectURL = vi.fn();
const fetchMock = vi.fn();

function jpeg(name: string): File {
  return new File(['x'], name, { type: 'image/jpeg' });
}

function json(status: number, body: unknown, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

function created(id: string): Response {
  return json(201, { id, thumbnailUrl: `/api/images/${id}?size=thumbnail` });
}

function renderForm() {
  return render(<UploadForm collections={[{ id: 'c1', title: 'Album One' }]} />);
}

function pick(files: File[]) {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files } });
}

function clickUpload() {
  fireEvent.click(screen.getByRole('button', { name: /^Upload( \d+)? Photos?$/ }));
}

const realCreateObjectURL = URL.createObjectURL;
const realRevokeObjectURL = URL.revokeObjectURL;

beforeEach(() => {
  urlCounter = 0;
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
  fetchMock.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  prepare.prepareFile.mockReset();
  prepare.prepareFile.mockImplementation(async (file: File) => ({
    blob: new Blob(['jpeg-bytes']),
    takenAt: null,
    fileName: file.name.replace(/\.[^/.]+$/, '') + '.jpg',
  }));
  URL.createObjectURL = createObjectURL as unknown as typeof URL.createObjectURL;
  URL.revokeObjectURL = revokeObjectURL as unknown as typeof URL.revokeObjectURL;
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  URL.createObjectURL = realCreateObjectURL;
  URL.revokeObjectURL = realRevokeObjectURL;
});

// ---- Task 1: core ---------------------------------------------------------------

describe('UploadForm empty and selected states', () => {
  it('shows the helper line and a disabled Upload Photos button when empty', () => {
    renderForm();
    expect(
      screen.getByText('JPEG, PNG, WebP, GIF or iPhone HEIC. Large photos are resized automatically.'),
    ).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Upload Photos' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('shows the count and pluralised button once files are picked', () => {
    renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg')]);
    expect(screen.getByText('2 files selected')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Upload 2 Photos' })).toBeTruthy();
  });
});

describe('UploadForm blob URL lifecycle (UPL-06)', () => {
  it('creates one URL per file, none on re-render, revokes on reselection and unmount', async () => {
    fetchMock.mockImplementation(async () => created('p'));
    const { unmount } = renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg'), jpeg('c.jpg')]);
    expect(createObjectURL).toHaveBeenCalledTimes(3);

    // re-render via a status change (selecting a collection is not needed)
    fireEvent.click(screen.getByRole('button', { name: 'Upload 3 Photos' }));
    await waitFor(() => expect(screen.getByRole('link', { name: 'View all photos' })).toBeTruthy());
    expect(createObjectURL).toHaveBeenCalledTimes(3);
    // done files were revoked at batch end
    expect(revokeObjectURL).toHaveBeenCalledTimes(3);

    revokeObjectURL.mockClear();
    pick([jpeg('d.jpg'), jpeg('e.jpg')]);
    expect(createObjectURL).toHaveBeenCalledTimes(5);

    unmount();
    expect(revokeObjectURL).toHaveBeenCalledTimes(2);
  });

  it('revokes the previous selection when new files are picked', () => {
    renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg'), jpeg('c.jpg')]);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    pick([jpeg('d.jpg'), jpeg('e.jpg')]);
    expect(revokeObjectURL).toHaveBeenCalledTimes(3);
    expect(createObjectURL).toHaveBeenCalledTimes(5);
  });

  it('gives a HEIC-like file the file-name tile and no blob URL', () => {
    renderForm();
    pick([new File(['x'], 'IMG_0001.HEIC', { type: '' })]);
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(screen.getByText('IMG_0001.HEIC')).toBeTruthy();
  });

  it('falls back to the file-name tile and releases the URL when a preview cannot be drawn', () => {
    const { container } = renderForm();
    pick([jpeg('not-a-photo.jpg'), jpeg('b.jpg')]);
    const broken = container.querySelector('img[alt="not-a-photo.jpg"]');
    expect(broken).toBeTruthy();
    fireEvent.error(broken!);
    expect(container.querySelector('img[alt="not-a-photo.jpg"]')).toBeNull();
    expect(screen.getByText('not-a-photo.jpg')).toBeTruthy();
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock/1');
    // The other preview is untouched, and unmount does not revoke the first URL again.
    expect(container.querySelector('img[alt="b.jpg"]')).toBeTruthy();
    cleanup();
    expect(revokeObjectURL).toHaveBeenCalledTimes(2);
    expect(revokeObjectURL).toHaveBeenLastCalledWith('blob:mock/2');
  });

  function liveUrls() {
    const created = createObjectURL.mock.results.map((r) => r.value as string);
    const revoked = new Set(revokeObjectURL.mock.calls.map((c) => c[0] as string));
    return created.filter((u) => !revoked.has(u));
  }

  it('under StrictMode keeps exactly one live URL per previewable file (IN-01)', () => {
    const { unmount, container } = render(
      <StrictMode>
        <UploadForm collections={[]} />
      </StrictMode>,
    );
    pick([jpeg('a.jpg'), new File(['x'], 'IMG_1.HEIC', { type: 'image/heic' }), jpeg('b.jpg')]);
    expect(createObjectURL).toHaveBeenCalledTimes(2);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    expect(liveUrls()).toHaveLength(2);
    const srcs = Array.from(container.querySelectorAll('img')).map((i) => i.getAttribute('src'));
    expect(srcs.sort()).toEqual(liveUrls().sort());

    unmount();
    expect(liveUrls()).toHaveLength(0);
    expect(revokeObjectURL).toHaveBeenCalledTimes(2);
  });

  it('revokes only uploaded files at batch end; failed previews stay live until reselection', async () => {
    fetchMock
      .mockImplementationOnce(async () => created('p1'))
      .mockImplementationOnce(async () => new Response('x', { status: 500 }));
    renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg')]);
    clickUpload();
    await screen.findByRole('alert');
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock/1');
    expect(liveUrls()).toEqual(['blob:mock/2']);

    pick([jpeg('c.jpg')]);
    expect(revokeObjectURL).toHaveBeenLastCalledWith('blob:mock/2');
    expect(revokeObjectURL).toHaveBeenCalledTimes(2);
    expect(liveUrls()).toEqual(['blob:mock/3']);
  });

  it('never revokes a URL twice across upload, retry and unmount', async () => {
    fetchMock
      .mockImplementationOnce(async () => new Response('x', { status: 500 }))
      .mockImplementationOnce(async () => created('p1'));
    const { unmount } = renderForm();
    pick([jpeg('a.jpg')]);
    clickUpload();
    await screen.findByRole('alert');
    expect(revokeObjectURL).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Retry failed' }));
    await waitFor(() => expect(screen.getByText('1 photo uploaded successfully.')).toBeTruthy());
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);

    unmount();
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
  });

  it('revokes live URLs when unmounted mid-batch', async () => {
    let resolvePrep: (v: unknown) => void = () => {};
    prepare.prepareFile.mockImplementationOnce(() => new Promise((r) => (resolvePrep = r)));
    const { unmount } = renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg')]);
    clickUpload();
    await waitFor(() => expect(prepare.prepareFile).toHaveBeenCalledTimes(1));
    unmount();
    expect(liveUrls()).toHaveLength(0);
    await act(async () => {
      resolvePrep({ blob: new Blob(['x']), takenAt: null, fileName: 'a.jpg' });
    });
    expect(revokeObjectURL).toHaveBeenCalledTimes(2);
  });
});

describe('UploadForm sequential prepare and upload', () => {
  it('uploads the prepared JPEG with takenAt, title and published', async () => {
    prepare.prepareFile.mockImplementation(async (file: File) => ({
      blob: new Blob(['jpeg-bytes']),
      takenAt: '2024-07-04T09:15:30',
      fileName: file.name.replace(/\.[^/.]+$/, '') + '.jpg',
    }));
    fetchMock.mockImplementation(async () => created('p1'));
    renderForm();
    pick([new File(['x'], 'beach.png', { type: 'image/png' })]);
    clickUpload();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/photos');
    const body = init.body as FormData;
    const file = body.get('file') as File;
    expect(file.name).toBe('beach.jpg');
    expect(file.type).toBe('image/jpeg');
    expect(body.get('published')).toBe('true');
    expect(body.get('title')).toBe('beach');
    expect(body.get('takenAt')).toBe('2024-07-04T09:15:30');
    expect(body.has('collectionId')).toBe(false);
  });

  it('cuts a 300-char filename title to 255 and still uploads', async () => {
    fetchMock.mockImplementation(async () => created('p1'));
    renderForm();
    pick([jpeg('a'.repeat(300) + '.jpg')]);
    clickUpload();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect((fetchMock.mock.calls[0][1].body as FormData).get('title')).toBe('a'.repeat(255));
  });

  it('does not split a surrogate pair at the title boundary', async () => {
    fetchMock.mockImplementation(async () => created('p1'));
    renderForm();
    pick([jpeg('a'.repeat(254) + '\u{1F600}' + '.jpg')]);
    clickUpload();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const title = (fetchMock.mock.calls[0][1].body as FormData).get('title') as string;
    expect(title).toBe('a'.repeat(254));
  });

  it('omits takenAt when the file has no date', async () => {
    fetchMock.mockImplementation(async () => created('p1'));
    renderForm();
    pick([jpeg('a.jpg')]);
    clickUpload();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect((fetchMock.mock.calls[0][1].body as FormData).has('takenAt')).toBe(false);
  });

  it('processes files strictly one at a time', async () => {
    let resolveFirst: (r: Response) => void = () => {};
    fetchMock
      .mockImplementationOnce(() => new Promise<Response>((r) => (resolveFirst = r)))
      .mockImplementation(async () => created('p2'));
    renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg')]);
    clickUpload();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(prepare.prepareFile).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveFirst(created('p1'));
    });
    await waitFor(() => expect(prepare.prepareFile).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('disables inputs while busy and reports progress', async () => {
    let resolveFirst: (r: Response) => void = () => {};
    let resolveSecond: (r: Response) => void = () => {};
    fetchMock
      .mockImplementationOnce(() => new Promise<Response>((r) => (resolveFirst = r)))
      .mockImplementationOnce(() => new Promise<Response>((r) => (resolveSecond = r)));
    renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg')]);
    clickUpload();

    await waitFor(() => expect(screen.getByRole('button', { name: 'Uploading...' })).toBeTruthy());
    expect((document.querySelector('input[type="file"]') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole('combobox') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Uploading 0 of 2...')).toBeTruthy();

    await act(async () => {
      resolveFirst(created('p1'));
    });
    await waitFor(() => expect(screen.getByText('Uploading 1 of 2...')).toBeTruthy());

    await act(async () => {
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      resolveSecond(created('p2'));
    });
    await waitFor(() => expect(screen.getByText('2 photos uploaded successfully.')).toBeTruthy());
  });

  it('shows Preparing... while a file is still being prepared', async () => {
    let resolvePrep: (v: unknown) => void = () => {};
    prepare.prepareFile.mockImplementationOnce(() => new Promise((r) => (resolvePrep = r)));
    fetchMock.mockImplementation(async () => created('p1'));
    renderForm();
    pick([jpeg('a.jpg')]);
    clickUpload();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Preparing...' })).toBeTruthy());
    await act(async () => {
      resolvePrep({ blob: new Blob(['x']), takenAt: null, fileName: 'a.jpg' });
    });
    await waitFor(() => expect(screen.getByText('1 photo uploaded successfully.')).toBeTruthy());
  });

  it('captions a natively decoded HEIC as Preparing, never as converting', async () => {
    let resolvePrep: (v: unknown) => void = () => {};
    prepare.prepareFile.mockImplementationOnce(() => new Promise((r) => (resolvePrep = r)));
    fetchMock.mockImplementation(async () => created('p1'));
    renderForm();
    pick([new File(['x'], 'IMG_1.HEIC', { type: 'image/heic' })]);
    clickUpload();
    await waitFor(() => expect(screen.getByText('Preparing')).toBeTruthy());
    expect(screen.queryByText('Loading converter...')).toBeNull();
    expect(screen.queryByText('Converting')).toBeNull();
    await act(async () => {
      resolvePrep({ blob: new Blob(['x']), takenAt: null, fileName: 'IMG_1.jpg' });
    });
    await waitFor(() => expect(screen.getByText('1 photo uploaded successfully.')).toBeTruthy());
  });

  it('shows the converter captions only when prepareFile reports converter use', async () => {
    let hooks: { onConverterLoading?: () => void; onConverting?: () => void } = {};
    let resolvePrep: (v: unknown) => void = () => {};
    prepare.prepareFile.mockImplementationOnce((_file: File, h: typeof hooks) => {
      hooks = h;
      return new Promise((r) => (resolvePrep = r));
    });
    fetchMock.mockImplementation(async () => created('p1'));
    renderForm();
    pick([new File(['x'], 'IMG_1.HEIC', { type: 'image/heic' })]);
    clickUpload();
    await waitFor(() => expect(screen.getByText('Preparing')).toBeTruthy());

    act(() => hooks.onConverterLoading?.());
    expect(screen.getByText('Loading converter...')).toBeTruthy();
    act(() => hooks.onConverting?.());
    expect(screen.getByText('Converting')).toBeTruthy();

    await act(async () => {
      resolvePrep({ blob: new Blob(['x']), takenAt: null, fileName: 'IMG_1.jpg' });
    });
    await waitFor(() => expect(screen.getByText('1 photo uploaded successfully.')).toBeTruthy());
  });

  it('shows the success panel, thumbnails, toast and a real link when all succeed', async () => {
    fetchMock
      .mockImplementationOnce(async () => created('p1'))
      .mockImplementationOnce(async () => created('p2'));
    const { container } = renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg')]);
    clickUpload();

    await waitFor(() => expect(screen.getByText('2 photos uploaded successfully.')).toBeTruthy());
    expect(toast.success).toHaveBeenCalledWith('2 photos uploaded');
    expect(toast.error).not.toHaveBeenCalled();
    const imgs = Array.from(container.querySelectorAll('img')).map((i) => i.getAttribute('src'));
    expect(imgs).toContain('/api/images/p1?size=thumbnail');
    expect(imgs).toContain('/api/images/p2?size=thumbnail');
    expect(screen.getByRole('link', { name: 'View all photos' }).getAttribute('href')).toBe(
      '/dashboard/photos',
    );
    // Uploaded files leave the picker: the caption returns to the helper line.
    expect(screen.queryByText(/files? selected/)).toBeNull();
    expect(
      screen.getByText('JPEG, PNG, WebP, GIF or iPhone HEIC. Large photos are resized automatically.'),
    ).toBeTruthy();
  });
});

// ---- Task 2: failures, retry, limits -------------------------------------------

describe('UploadForm failure reasons (D-05)', () => {
  it('maps a 413 HTML response to the too-large copy', async () => {
    fetchMock.mockImplementation(async () => new Response('<html>too big</html>', { status: 413 }));
    renderForm();
    pick([jpeg('a.jpg')]);
    clickUpload();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('a.jpg: Too large to upload. Try a smaller photo.');
    expect(alert.textContent).toContain('1 upload failed.');
  });

  it('maps a 500 HTML response to the server copy', async () => {
    fetchMock.mockImplementation(async () => new Response('<html>oops</html>', { status: 500 }));
    renderForm();
    pick([jpeg('a.jpg')]);
    clickUpload();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(`a.jpg: ${UPLOAD_COPY.server}`);
  });

  it('maps a rejected fetch to the network copy', async () => {
    fetchMock.mockImplementation(async () => {
      throw new TypeError('Failed to fetch');
    });
    renderForm();
    pick([jpeg('a.jpg')]);
    clickUpload();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(`a.jpg: ${UPLOAD_COPY.network}`);
    expect(alert.textContent).not.toContain('Failed to fetch');
  });

  it('maps a 400 JSON response to the unreadable copy', async () => {
    fetchMock.mockImplementation(async () => json(400, { error: 'bad magic bytes' }));
    renderForm();
    pick([jpeg('a.jpg')]);
    clickUpload();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(`a.jpg: ${UPLOAD_COPY.unreadable}`);
    expect(alert.textContent).not.toContain('bad magic bytes');
  });

  it('passes a 409 server error string through verbatim', async () => {
    fetchMock.mockImplementation(async () =>
      json(409, { error: 'Featured is full (9 photos max).' }),
    );
    renderForm();
    pick([jpeg('a.jpg')]);
    clickUpload();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('a.jpg: Featured is full (9 photos max).');
  });

  it('shows the iPhone copy when preparation fails with heic', async () => {
    prepare.prepareFile.mockImplementation(async () => {
      throw new PrepareError('heic');
    });
    renderForm();
    pick([new File(['x'], 'IMG_1.heic', { type: 'image/heic' })]);
    clickUpload();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(`IMG_1.heic: ${UPLOAD_COPY.heic}`);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain('Upload failed');
  });

  it('keeps going after a failure and reports counts', async () => {
    fetchMock
      .mockImplementationOnce(async () => created('p1'))
      .mockImplementationOnce(async () => new Response('x', { status: 500 }))
      .mockImplementationOnce(async () => created('p3'));
    renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg'), jpeg('c.jpg')]);
    clickUpload();
    const alert = await screen.findByRole('alert');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(alert.textContent).toContain('1 upload failed.');
    expect(screen.getByText('2 photos uploaded successfully.')).toBeTruthy();
    expect(toast.error).toHaveBeenCalledWith('1 upload failed');
    expect(toast.success).toHaveBeenCalledWith('2 photos uploaded');
    // Only the failed file is still in the picker.
    expect(screen.getByText('1 file selected')).toBeTruthy();
  });
});

describe('UploadForm Retry failed', () => {
  it('re-sends only the failed files and accumulates successes', async () => {
    fetchMock
      .mockImplementationOnce(async () => created('p1'))
      .mockImplementationOnce(async () => new Response('x', { status: 500 }))
      .mockImplementationOnce(async () => new Response('x', { status: 500 }));
    renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg'), jpeg('c.jpg')]);
    clickUpload();
    await screen.findByRole('alert');

    const retry = screen.getByRole('button', { name: 'Retry failed (2)' });
    expect(retry).toBeTruthy();

    fetchMock.mockReset();
    fetchMock
      .mockImplementationOnce(async () => created('p2'))
      .mockImplementationOnce(async () => created('p3'));
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByText('3 photos uploaded successfully.')).toBeTruthy());

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const titles = fetchMock.mock.calls.map((c) => (c[1].body as FormData).get('title'));
    expect(titles).toEqual(['b', 'c']);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: /Retry failed/ })).toBeNull();
  });

  it('labels the button without a count for a single failure and uses the outline variant', async () => {
    fetchMock.mockImplementation(async () => new Response('x', { status: 500 }));
    renderForm();
    pick([jpeg('a.jpg')]);
    clickUpload();
    await screen.findByRole('alert');
    const retry = screen.getByRole('button', { name: 'Retry failed' });
    expect(retry.getAttribute('data-variant')).toBe('outline');
  });

  it('disables Retry failed while a retry is running', async () => {
    fetchMock
      .mockImplementationOnce(async () => new Response('x', { status: 500 }))
      .mockImplementationOnce(async () => new Response('x', { status: 500 }));
    renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg')]);
    clickUpload();
    await screen.findByRole('alert');

    let release: (r: Response) => void = () => {};
    fetchMock.mockReset();
    fetchMock
      .mockImplementationOnce(() => new Promise<Response>((r) => (release = r)))
      .mockImplementationOnce(async () => created('p2'));
    fireEvent.click(screen.getByRole('button', { name: 'Retry failed (2)' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const retry = screen.getByRole('button', { name: /Retry failed/ }) as HTMLButtonElement;
    expect(retry.disabled).toBe(true);
    await act(async () => {
      release(created('p1'));
    });
    await waitFor(() => expect(screen.getByText('2 photos uploaded successfully.')).toBeTruthy());
  });
});

describe('UploadForm daily limit', () => {
  it('stops the batch, fails the rest, and shows the reason once', async () => {
    fetchMock
      .mockImplementationOnce(async () => created('p1'))
      .mockImplementationOnce(async () =>
        json(429, { code: 'daily_limit', error: 'whatever the server says' }),
      );
    renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg'), jpeg('c.jpg'), jpeg('d.jpg')]);
    clickUpload();
    const alert = await screen.findByRole('alert');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText(UPLOAD_COPY.dailyLimit)).toHaveLength(1);
    expect(alert.textContent).toContain('3 uploads failed.');
    const items = Array.from(alert.querySelectorAll('li')).map((li) => li.textContent);
    expect(items).toEqual(['b.jpg', 'c.jpg', 'd.jpg']);
    expect(screen.getByRole('button', { name: 'Retry failed (3)' })).toBeTruthy();
  });
});

describe('UploadForm burst limit', () => {
  it('pauses for Retry-After, then re-sends the same prepared file without re-preparing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchMock
      .mockImplementationOnce(async () => created('p1'))
      .mockImplementationOnce(async () =>
        json(429, { code: 'burst_limit', error: 'slow down' }, { 'retry-after': '5' }),
      )
      .mockImplementationOnce(async () => created('p2'))
      .mockImplementationOnce(async () => created('p3'));
    renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg'), jpeg('c.jpg')]);
    clickUpload();

    await waitFor(() => expect(screen.getByText(UPLOAD_COPY.burstPause)).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(prepare.prepareFile).toHaveBeenCalledTimes(2);

    // Fake clock also advances with real time (shouldAdvanceTime), so the
    // "still paused" check leaves a 2 s margin before the 5 s Retry-After.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    await waitFor(() => expect(screen.getByText('3 photos uploaded successfully.')).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledTimes(4);
    // b.jpg prepared once, even though it was sent twice
    expect(prepare.prepareFile).toHaveBeenCalledTimes(3);
    const titles = fetchMock.mock.calls.map((c) => (c[1].body as FormData).get('title'));
    expect(titles).toEqual(['a', 'b', 'b', 'c']);
  });

  it('fails a file limited twice and pauses again before the next file', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // 10 s pauses: each "still paused" check below has seconds of margin even
    // though real elapsed time also advances the fake clock.
    const burst = () =>
      json(429, { code: 'burst_limit', error: 'slow down' }, { 'retry-after': '10' });
    fetchMock
      .mockImplementationOnce(async () => burst())
      .mockImplementationOnce(async () => burst())
      .mockImplementationOnce(async () => created('p2'));
    renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg')]);
    clickUpload();

    await waitFor(() => expect(screen.getByText(UPLOAD_COPY.burstPause)).toBeTruthy());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_500);
    });
    // resend of a.jpg fails again, the form pauses a second time before b.jpg
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.getByText(UPLOAD_COPY.burstPause)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_500);
    });
    const alert = await screen.findByRole('alert');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(alert.textContent).toContain(`a.jpg: ${UPLOAD_COPY.burstLimit}`);
    expect(screen.getByText('1 photo uploaded successfully.')).toBeTruthy();
  });
});

describe('UploadForm unmount mid-batch (WR-01)', () => {
  it('stops during a burst pause: no further fetch and no toast', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchMock
      .mockImplementationOnce(async () =>
        json(429, { code: 'burst_limit', error: 'slow down' }, { 'retry-after': '5' }),
      )
      .mockImplementation(async () => created('p'));
    const { unmount } = renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg')]);
    clickUpload();
    await waitFor(() => expect(screen.getByText(UPLOAD_COPY.burstPause)).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledTimes(1);

    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(prepare.prepareFile).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('aborts an in-flight upload and uploads nothing more', async () => {
    let signal: AbortSignal | undefined;
    fetchMock.mockImplementationOnce(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          signal = init.signal ?? undefined;
          signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );
    fetchMock.mockImplementation(async () => created('p'));
    const { unmount } = renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg'), jpeg('c.jpg')]);
    clickUpload();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(signal?.aborted).toBe(false);

    unmount();
    expect(signal?.aborted).toBe(true);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(prepare.prepareFile).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('does not upload a file whose preparation finishes after unmount', async () => {
    let resolvePrep: (v: unknown) => void = () => {};
    prepare.prepareFile.mockImplementationOnce(() => new Promise((r) => (resolvePrep = r)));
    const { unmount } = renderForm();
    pick([jpeg('a.jpg'), jpeg('b.jpg')]);
    clickUpload();
    await waitFor(() => expect(prepare.prepareFile).toHaveBeenCalledTimes(1));

    unmount();
    await act(async () => {
      resolvePrep({ blob: new Blob(['x']), takenAt: null, fileName: 'a.jpg' });
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(prepare.prepareFile).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('passes an AbortSignal to every upload request', async () => {
    fetchMock.mockImplementation(async () => created('p'));
    renderForm();
    pick([jpeg('a.jpg')]);
    clickUpload();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
});

describe('UploadForm accessible names', () => {
  it('labels the collection select and the file input', () => {
    renderForm();
    expect(screen.getByRole('combobox', { name: 'Collection (optional)' })).toBeInTheDocument();
    expect(screen.getByLabelText('Select Photos')).toHaveAttribute('type', 'file');
  });
});
// INVITE-01, INVITE-03: a relative's photos wait for the owner.
describe('UploadForm for a relative', () => {
  it('offers no collection, says the photos wait, and leads to saying who is in them', async () => {
    fetchMock.mockImplementation(async () => created('p1'));
    render(<UploadForm waits />);
    expect(screen.queryByRole('combobox')).toBeNull();
    fireEvent.change(screen.getByLabelText('Your photos'), { target: { files: [jpeg('a.jpg')] } });
    fireEvent.click(screen.getByRole('button', { name: 'Send 1 photo' }));

    expect(await screen.findByText('1 photo sent. It appears on the site once Richard has looked at it.')).toBeInTheDocument();
    // It would cover the next button on a phone.
    expect(toast.success).not.toHaveBeenCalled();
    expect((fetchMock.mock.calls[0][1].body as FormData).has('published')).toBe(false);
    expect(screen.getByRole('link', { name: 'Next: say who is in it' })).toHaveAttribute('href', '/dashboard/photos');
  });

  it('marks the photos of one send as one, and the next send as another', async () => {
    let n = 0;
    fetchMock.mockImplementation(async () => created(`p${++n}`));
    render(<UploadForm waits />);
    const pick = (...names: string[]) =>
      fireEvent.change(screen.getByLabelText('Your photos'), { target: { files: names.map((name) => jpeg(name)) } });
    const sendIds = () => fetchMock.mock.calls.map((c) => (c[1].body as FormData).get('sendId'));

    pick('a.jpg', 'b.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 photos' }));
    await waitFor(() => expect(sendIds()).toHaveLength(2));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send photos' })).toBeInTheDocument());
    pick('c.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Send 1 photo' }));
    await waitFor(() => expect(sendIds()).toHaveLength(3));

    const [first, second, third] = sendIds();
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });
});
