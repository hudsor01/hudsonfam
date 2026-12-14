import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { DashboardPagination } from '@/components/dashboard/dashboard-pagination';

const BASE = '/dashboard/photos';

function renderBar(page: number, totalPages: number) {
  return render(<DashboardPagination basePath={BASE} page={page} totalPages={totalPages} />);
}

describe('DashboardPagination', () => {
  it('renders nothing for a single page', () => {
    const { container } = renderBar(1, 1);
    expect(container).toBeEmptyDOMElement();
  });

  it('is a navigation landmark labelled "Photo pages"', () => {
    renderBar(1, 3);
    expect(screen.getByRole('navigation', { name: 'Photo pages' })).toBeInTheDocument();
  });

  it('on page 1 of 3: Previous is a disabled span, page 1 is current, Next goes to page 2', () => {
    const { container } = renderBar(1, 3);

    const previous = screen.getByLabelText('Go to previous page');
    expect(previous.tagName).toBe('SPAN');
    expect(previous).toHaveAttribute('aria-disabled', 'true');
    expect(previous).not.toHaveAttribute('href');

    const current = container.querySelector('[aria-current="page"]');
    expect(current).not.toBeNull();
    expect(current).toHaveTextContent('1');
    expect(current).toHaveAttribute('href', BASE);
    expect(container.querySelectorAll('[aria-current="page"]')).toHaveLength(1);

    const next = screen.getByLabelText('Go to next page');
    expect(next.tagName).toBe('A');
    expect(next).toHaveAttribute('href', `${BASE}?page=2`);
    expect(next).not.toHaveAttribute('aria-disabled');
  });

  it('shows "Page 1 of 3" for small screens', () => {
    renderBar(1, 3);
    const mobile = screen.getByText('Page 1 of 3');
    expect(mobile).toHaveClass('text-sm', 'text-muted-foreground');
    expect(mobile.closest('li')).toHaveClass('sm:hidden');
  });

  it('on the last page: Next is disabled and Previous links back', () => {
    renderBar(3, 3);
    const next = screen.getByLabelText('Go to next page');
    expect(next.tagName).toBe('SPAN');
    expect(next).toHaveAttribute('aria-disabled', 'true');
    expect(next).not.toHaveAttribute('href');

    const previous = screen.getByLabelText('Go to previous page');
    expect(previous).toHaveAttribute('href', `${BASE}?page=2`);
  });

  it('links page 1 to the bare path from a later page', () => {
    renderBar(2, 3);
    expect(screen.getByLabelText('Go to previous page')).toHaveAttribute('href', BASE);
    const nav = screen.getByRole('navigation', { name: 'Photo pages' });
    expect(within(nav).getByRole('link', { name: '1' })).toHaveAttribute('href', BASE);
    expect(within(nav).getByRole('link', { name: '3' })).toHaveAttribute('href', `${BASE}?page=3`);
  });

  it('collapses long ranges with ellipses and hides numbers below sm', () => {
    const { container } = renderBar(5, 10);
    const numbers = Array.from(container.querySelectorAll('[data-slot="pagination-link"]'))
      .map((el) => el.textContent)
      .filter((t) => /^\d+$/.test(t ?? ''));
    expect(numbers).toEqual(['1', '4', '5', '6', '10']);
    expect(container.querySelectorAll('[data-slot="pagination-ellipsis"]')).toHaveLength(2);

    const one = within(screen.getByRole('navigation')).getByRole('link', { name: '1' });
    expect(one.closest('li')).toHaveClass('hidden', 'sm:block');
  });
});
