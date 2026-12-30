// QUAL-06 / QUAL-09: the public lightbox is a Radix dialog (UI-SPEC Surface 3).
import { describe, it, expect } from 'vitest';
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';

import AlbumPhotoGrid from '@/components/public/album-photo-grid';
import type { PublicPhoto } from '@/lib/public-photo';

const photos: PublicPhoto[] = [
  { id: 'a', alt: 'A dog on a porch' },
  { id: 'b', alt: 'Two kids at the lake' },
  { id: 'c', alt: null },
];

// The dialog's keydown handlers sit on the content; events fired on the
// focused element bubble to them like real key presses.
function press(key: string) {
  fireEvent.keyDown(document.activeElement ?? document.body, { key });
}

async function openSecond() {
  render(<AlbumPhotoGrid photos={photos} />);
  const opener = screen.getByRole('button', { name: 'Photo 2 of 3: Two kids at the lake' });
  opener.focus();
  fireEvent.click(opener);
  const dialog = await screen.findByRole('dialog', { name: 'Photo viewer' });
  return { opener, dialog };
}

describe('Lightbox dialog', () => {
  it('renders no dialog until a thumbnail is activated', () => {
    render(<AlbumPhotoGrid photos={photos} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens as a named dialog with description, status counter and focus on Close', async () => {
    const { dialog } = await openSecond();

    expect(
      within(dialog).getByText(
        'Photo 2 of 3. Use the left and right arrow keys to move between photos.'
      )
    ).toBeTruthy();
    expect(within(dialog).getByRole('status').textContent).toBe('2 of 3');
    const close = within(dialog).getByRole('button', { name: 'Close photo viewer' });
    expect(document.activeElement).toBe(close);
  });

  it('navigates with arrow keys without wrapping and disables the ends', async () => {
    const { dialog } = await openSecond();
    const status = () => within(dialog).getByRole('status').textContent;
    const prev = within(dialog).getByRole('button', { name: 'Previous photo' });
    const next = within(dialog).getByRole('button', { name: 'Next photo' });

    press('ArrowRight');
    expect(status()).toBe('3 of 3');
    expect(next.getAttribute('aria-disabled')).toBe('true');
    expect((next as HTMLButtonElement).disabled).toBe(false);

    press('ArrowLeft');
    press('ArrowLeft');
    expect(status()).toBe('1 of 3');
    expect(prev.getAttribute('aria-disabled')).toBe('true');
    expect(next.hasAttribute('aria-disabled')).toBe(false);

    press('ArrowLeft');
    expect(status()).toBe('1 of 3');
  });

  it('navigates with the Next and Previous buttons', async () => {
    const { dialog } = await openSecond();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next photo' }));
    expect(within(dialog).getByRole('status').textContent).toBe('3 of 3');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Previous photo' }));
    expect(within(dialog).getByRole('status').textContent).toBe('2 of 3');
  });

  it('keeps focus on Next when it reaches the last photo, so the arrow keys still work (WR-B03)', async () => {
    const { dialog } = await openSecond();
    const next = within(dialog).getByRole('button', { name: 'Next photo' });
    next.focus();
    fireEvent.click(next);
    expect(within(dialog).getByRole('status').textContent).toBe('3 of 3');
    expect(document.activeElement).toBe(next);
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.click(next);
    expect(within(dialog).getByRole('status').textContent).toBe('3 of 3');

    press('ArrowLeft');
    expect(within(dialog).getByRole('status').textContent).toBe('2 of 3');
  });

  it('closes on a backdrop click and returns focus to the opener (IN-B07)', async () => {
    const { opener, dialog } = await openSecond();
    fireEvent.click(dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it('stays open when the image, counter or a control is clicked', async () => {
    const { dialog } = await openSecond();
    fireEvent.click(within(dialog).getByAltText('Two kids at the lake'));
    fireEvent.click(within(dialog).getByRole('status'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next photo' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(within(dialog).getByRole('status').textContent).toBe('3 of 3');
  });

  it('closes on Escape and returns focus to the opening thumbnail', async () => {
    const { opener } = await openSecond();
    press('Escape');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it('keeps Tab focus inside the dialog', async () => {
    const { dialog } = await openSecond();
    const close = within(dialog).getByRole('button', { name: 'Close photo viewer' });
    const next = within(dialog).getByRole('button', { name: 'Next photo' });
    next.focus();
    press('Tab');
    expect(document.activeElement).toBe(close);
    close.focus();
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(next);
  });

  it('uses the photo alt, or the generic fallback when there is none', async () => {
    const { dialog } = await openSecond();
    expect(within(dialog).getByAltText('Two kids at the lake')).toBeTruthy();
    press('ArrowRight');
    expect(within(dialog).getByAltText('The Hudson Family photo')).toBeTruthy();
  });

  it('renders 44px controls and no title attribute or caption text', async () => {
    const { dialog } = await openSecond();
    for (const name of ['Close photo viewer', 'Previous photo', 'Next photo']) {
      expect(within(dialog).getByRole('button', { name }).className).toContain('size-11');
    }
    expect(dialog.querySelector('img[title]')).toBeNull();
    expect(document.body.querySelector('img[title]')).toBeNull();
  });
});

describe('what the owner wrote about a photo (STORY-02, STORY-04)', () => {
  const show = (story?: PublicPhoto['story']) => {
    render(<AlbumPhotoGrid photos={[{ id: 'a', alt: 'A dog', story }]} />);
    fireEvent.click(screen.getByRole('button', { name: /A dog/ }));
    return screen.findByRole('dialog');
  };
  const story = () => document.querySelector('[data-slot="photo-story"]');

  it('shows the caption, date, place and people, linking only those in the tree', async () => {
    const dialog = await show({
      caption: 'Out fishing',
      date: 'about 1985',
      place: 'Port Aransas',
      people: [{ id: 'ann', name: 'Ann' }, { id: null, name: 'A friend' }],
    });
    expect(within(dialog).getByText('Out fishing')).toBeTruthy();
    expect(within(dialog).getByText('about 1985 \u00b7 Port Aransas')).toBeTruthy();
    expect(within(dialog).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Ann', 'A friend']);
    expect(within(dialog).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      '/family-tree?person=ann',
    ]);
  });

  it('shows nothing for what was left out', async () => {
    await show({ place: 'Port Aransas' });
    expect(story()!.textContent).toBe('Port Aransas');
  });

  it('adds nothing at all to a photo without details', async () => {
    await show();
    expect(story()).toBeNull();
  });
});
