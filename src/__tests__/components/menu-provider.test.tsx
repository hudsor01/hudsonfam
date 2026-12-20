import { useEffect } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, cleanup, fireEvent } from '@testing-library/react';

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), warning: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

import { MenuProvider, useMenu, type MenuItem } from '@/components/public/menu-provider';
import { AddToMenuButton } from '@/components/public/add-to-menu-button';
import { MENU_FULL_MESSAGE, MENU_MAX_ITEMS, MENU_SLUG_MAX, MENU_TRIMMED_MESSAGE } from '@/lib/menu-limits';

const KEY = 'hudson-menu';

function item(slug: string): MenuItem {
  return { slug, title: `T-${slug}`, category: 'dinner' };
}

function seed(items: unknown[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
}

const holder: { ctx: ReturnType<typeof useMenu> } = {} as never;
function Probe() {
  const value = useMenu();
  useEffect(() => {
    holder.ctx = value;
  });
  return null;
}

function renderProvider(children?: React.ReactNode) {
  return render(
    <MenuProvider>
      <Probe />
      {children}
    </MenuProvider>,
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  toast.error.mockReset();
  toast.warning.mockReset();
});

describe('MenuProvider bounds (D-05)', () => {
  it('sanitizes and caps stored items on hydration', async () => {
    const items = [
      ...Array.from({ length: 250 }, (_, i) => item(`s${i}`)),
      item('x'.repeat(MENU_SLUG_MAX + 1)),
      item('s3'),
    ];
    seed(items);
    renderProvider();
    await act(async () => {});
    expect(holder.ctx.count).toBe(MENU_MAX_ITEMS);
    expect(holder.ctx.items.every((i) => i.slug.length <= MENU_SLUG_MAX)).toBe(true);
    expect(new Set(holder.ctx.items.map((i) => i.slug)).size).toBe(MENU_MAX_ITEMS);
    expect(holder.ctx.items[0].slug).toBe('s0');
    expect(holder.ctx.isFull).toBe(true);
  });

  // 50 IN-07: trimming a saved menu tells the user, once.
  it('tells the user once when a saved menu over the cap is trimmed, and saves the trimmed list', async () => {
    seed(Array.from({ length: MENU_MAX_ITEMS + 5 }, (_, i) => item(`s${i}`)));
    renderProvider();
    await act(async () => {});
    expect(toast.warning).toHaveBeenCalledTimes(1);
    expect(toast.warning).toHaveBeenCalledWith(MENU_TRIMMED_MESSAGE, { id: 'menu-trimmed' });
    expect(JSON.parse(localStorage.getItem(KEY) ?? '[]')).toHaveLength(MENU_MAX_ITEMS);

    // The next load finds exactly the cap: no second notice.
    cleanup();
    toast.warning.mockReset();
    renderProvider();
    await act(async () => {});
    expect(holder.ctx.count).toBe(MENU_MAX_ITEMS);
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it('does not notify for a menu at the cap or one that only lost duplicates and invalid entries', async () => {
    seed([
      ...Array.from({ length: MENU_MAX_ITEMS }, (_, i) => item(`s${i}`)),
      item('s0'),
      item('x'.repeat(MENU_SLUG_MAX + 1)),
      { slug: 5 },
    ]);
    renderProvider();
    await act(async () => {});
    expect(holder.ctx.count).toBe(MENU_MAX_ITEMS);
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it('refuses add() when full and leaves storage unchanged', async () => {
    seed(Array.from({ length: MENU_MAX_ITEMS }, (_, i) => item(`s${i}`)));
    renderProvider();
    await act(async () => {});
    const before = localStorage.getItem(KEY);
    act(() => holder.ctx.add(item('new')));
    expect(holder.ctx.count).toBe(MENU_MAX_ITEMS);
    expect(localStorage.getItem(KEY)).toBe(before);
  });

  it('ignores add() of an invalid slug', async () => {
    renderProvider();
    await act(async () => {});
    act(() => holder.ctx.add(item('')));
    act(() => holder.ctx.add(item('x'.repeat(MENU_SLUG_MAX + 1))));
    expect(holder.ctx.count).toBe(0);
    expect(holder.ctx.isFull).toBe(false);
  });

  it('AddToMenuButton toasts on a full menu and still removes', async () => {
    seed(Array.from({ length: MENU_MAX_ITEMS }, (_, i) => item(`s${i}`)));
    renderProvider(
      <>
        <AddToMenuButton slug="new" title="New" category="dinner" />
        <AddToMenuButton slug="s0" title="Zero" category="dinner" />
      </>,
    );
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Add New to menu' }));
    expect(toast.error).toHaveBeenCalledWith(MENU_FULL_MESSAGE);
    expect(holder.ctx.count).toBe(MENU_MAX_ITEMS);

    fireEvent.click(screen.getByRole('button', { name: 'Remove Zero from menu' }));
    expect(holder.ctx.count).toBe(MENU_MAX_ITEMS - 1);
    expect(holder.ctx.isFull).toBe(false);
  });
});
