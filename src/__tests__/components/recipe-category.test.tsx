// FIX-05: chapters open and close on a phone; the recipes are always in the page.
import { describe, it, expect, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { RecipeCategory } from '@/components/public/recipe-category';

const chapter = () =>
  render(
    <RecipeCategory id="pies" title="Pies" count={2}>
      <span>Apple Pie</span>
    </RecipeCategory>,
  );
const button = () => screen.getByRole('button', { name: /Pies/ });

beforeEach(() => {
  window.location.hash = '';
});

describe('RecipeCategory', () => {
  it('starts closed on a phone only, with its recipes in the page', () => {
    chapter();
    expect(button().getAttribute('aria-expanded')).toBe('false');
    const list = screen.getByText('Apple Pie').parentElement!;
    expect(list.className).toContain('max-sm:hidden');
    expect(list.className.split(' ')).not.toContain('hidden');
    expect(button().getAttribute('aria-controls')).toBe(list.id);
  });

  it('opens and closes', () => {
    chapter();
    fireEvent.click(button());
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Apple Pie').parentElement!.className).not.toContain('max-sm:hidden');
    fireEvent.click(button());
    expect(button().getAttribute('aria-expanded')).toBe('false');
  });

  it('opens when the address links to it, on arrival and later', () => {
    window.location.hash = '#pies';
    const { unmount } = chapter();
    expect(button().getAttribute('aria-expanded')).toBe('true');
    unmount();

    window.location.hash = '#cakes';
    chapter();
    expect(button().getAttribute('aria-expanded')).toBe('false');
    window.location.hash = '#pies';
    act(() => void window.dispatchEvent(new Event('hashchange')));
    expect(button().getAttribute('aria-expanded')).toBe('true');
  });
});
