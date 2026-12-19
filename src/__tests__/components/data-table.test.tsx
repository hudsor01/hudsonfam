import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MembersDataTable } from '@/app/(dashboard)/dashboard/members/members-data-table';
import type { MemberRow } from '@/app/(dashboard)/dashboard/members/columns';
import { dataTableFeatures } from '@/components/dashboard/data-table-features';

// Keep server-action imports out of the test; the actions column itself still renders.
vi.mock('@/app/(dashboard)/dashboard/members/member-actions', () => ({
  MemberActions: () => null,
}));

const NAMES = [
  'Mallory', 'Alice', 'Oscar', 'Bob', 'Judy', 'Carol',
  'Niaj', 'Dave', 'Peggy', 'Erin', 'Trent', 'Frank',
];

const DATA: MemberRow[] = NAMES.map((name, i) => ({
  id: `id-${i}`,
  name,
  email: `${name.toLowerCase()}@example.com`,
  role: 'member',
  banned: false,
  createdAt: '2025-01-15T12:00:00.000Z',
  isSelf: false,
}));

function renderTable() {
  return render(<MembersDataTable data={DATA} />);
}

function bodyRows() {
  return screen.getAllByRole('row').slice(1);
}

function rowName(row: HTMLElement): string | undefined {
  return NAMES.find((n) => within(row).queryByText(n) !== null);
}

function footerText() {
  return screen.getByText(/of 12 rows/).textContent ?? '';
}

function pagerButtons() {
  return {
    prev: screen.getByRole('button', { name: 'Previous page' }) as HTMLButtonElement,
    next: screen.getByRole('button', { name: 'Next page' }) as HTMLButtonElement,
  };
}

describe('MembersDataTable', () => {
  it('renders the first page in data order with the footer', () => {
    renderTable();
    const rows = bodyRows();
    expect(rows).toHaveLength(10);
    expect(rowName(rows[0])).toBe('Mallory');
    expect(footerText()).toContain('12 of 12 rows');
    expect(footerText()).toContain('Page 1 of 2');
    expect(pagerButtons().prev.disabled).toBe(true);
  });

  it('paginates to the second page', () => {
    renderTable();
    fireEvent.click(pagerButtons().next);
    const rows = bodyRows();
    expect(rows).toHaveLength(2);
    expect(rowName(rows[0])).toBe('Trent');
    expect(rowName(rows[1])).toBe('Frank');
    expect(footerText()).toContain('Page 2 of 2');
    expect(pagerButtons().next.disabled).toBe(true);
  });

  it('sorts ascending then descending when the header is clicked', () => {
    renderTable();
    const header = screen.getByRole('button', { name: 'User' });
    fireEvent.click(header);
    expect(rowName(bodyRows()[0])).toBe('Alice');
    fireEvent.click(screen.getByRole('button', { name: 'User' }));
    expect(rowName(bodyRows()[0])).toBe('Trent');
  });

  it('filters case-insensitively by substring', () => {
    renderTable();
    const input = screen.getByPlaceholderText('Filter members...');
    fireEvent.change(input, { target: { value: 'ali' } });
    const rows = bodyRows();
    expect(rows).toHaveLength(1);
    expect(rowName(rows[0])).toBe('Alice');
    expect(footerText()).toContain('1 of 12 rows');
  });

  it('shows the empty state when nothing matches', () => {
    renderTable();
    const input = screen.getByPlaceholderText('Filter members...');
    fireEvent.change(input, { target: { value: 'zzz' } });
    expect(screen.getByText('No results.')).toBeTruthy();
    expect(footerText()).toContain('0 of 12 rows');
  });

  // v9 resets pageIndex in a queued microtask after a filter or sort change,
  // so these start on page 2 and wait for the reset to land.
  it('returns to page 1 when filtering from page 2', async () => {
    renderTable();
    fireEvent.click(pagerButtons().next);
    expect(footerText()).toContain('Page 2 of 2');
    fireEvent.change(screen.getByPlaceholderText('Filter members...'), {
      target: { value: 'ali' },
    });
    await waitFor(() => expect(rowName(bodyRows()[0])).toBe('Alice'));
    expect(bodyRows()).toHaveLength(1);
    expect(screen.queryByText('No results.')).toBeNull();
    expect(footerText()).toContain('1 of 12 rows');
  });

  it('returns to page 1 when sorting from page 2', async () => {
    renderTable();
    fireEvent.click(pagerButtons().next);
    expect(footerText()).toContain('Page 2 of 2');
    fireEvent.click(screen.getByRole('button', { name: 'User' }));
    await waitFor(() => expect(footerText()).toContain('Page 1 of 2'));
    const rows = bodyRows();
    expect(rows).toHaveLength(10);
    expect(rowName(rows[0])).toBe('Alice');
  });

  it('keeps the actions column unsortable', () => {
    renderTable();
    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(5);
    expect(within(headers[4]).queryByRole('button')).toBeNull();
  });
});

// v9 'auto' resolution (table-core 9.3.1) picks these names from the first
// non-null value; an unregistered name silently disables the filter or falls
// back to a basic sort, so the shared registry must hold all of them.
describe('dataTableFeatures registry', () => {
  it('registers every filter function auto resolution can pick', () => {
    for (const name of [
      'includesString',
      'inNumberRange',
      'equals',
      'arrIncludes',
      'inDateRange',
      'weakEquals',
    ]) {
      expect(dataTableFeatures.filterFns).toHaveProperty(name);
    }
  });

  it('registers every sort function auto resolution can pick', () => {
    for (const name of ['datetime', 'alphanumeric', 'text', 'basic']) {
      expect(dataTableFeatures.sortFns).toHaveProperty(name);
    }
  });
});

describe('DataTable filter accessible name', () => {
  it('names the filter input', () => {
    renderTable();
    expect(screen.getByRole('textbox', { name: 'Filter members' })).toBeInTheDocument();
  });
});
