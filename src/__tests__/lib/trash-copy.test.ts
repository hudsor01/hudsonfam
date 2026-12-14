// DATA-06 / UI-SPEC Surface 1 Copywriting Contract: every Trash string renders
// the right singular/plural form (a literal "(s)" never shows) and the urgent
// days-left badge uses the destructive token recipe.
import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { render, screen } from '@testing-library/react';
import {
  daysLeftLabel,
  deletePermanentlyBody,
  emptyTrashBody,
  emptyTrashPartialMessage,
  formatDeletedDate,
} from '@/lib/trash-copy';
import { Badge } from '@/components/ui/badge';

describe('daysLeftLabel', () => {
  it('reads "Deletes today" on the last day', () => {
    expect(daysLeftLabel(0)).toBe('Deletes today');
  });

  it('uses the singular for one day', () => {
    expect(daysLeftLabel(1)).toBe('1 day left');
  });

  it('uses the plural for two or more days', () => {
    expect(daysLeftLabel(2)).toBe('2 days left');
    expect(daysLeftLabel(30)).toBe('30 days left');
  });
});

describe('deletePermanentlyBody', () => {
  it('drops the "instead of" clause when the photo is due today', () => {
    expect(deletePermanentlyBody(0)).toBe("It will be deleted now. You won't be able to restore it.");
  });

  it('uses the singular for one day', () => {
    expect(deletePermanentlyBody(1)).toBe(
      "It will be deleted now instead of in 1 day. You won't be able to restore it.",
    );
  });

  it('uses the plural for two or more days', () => {
    expect(deletePermanentlyBody(2)).toBe(
      "It will be deleted now instead of in 2 days. You won't be able to restore it.",
    );
  });
});

describe('emptyTrashBody', () => {
  it('names the single photo', () => {
    expect(emptyTrashBody(1)).toBe(
      "The photo in Trash will be deleted permanently. You won't be able to restore it.",
    );
  });

  it('counts two or more photos', () => {
    expect(emptyTrashBody(2)).toBe(
      "All 2 photos in Trash will be deleted permanently. You won't be able to restore them.",
    );
    expect(emptyTrashBody(0)).toBe(
      "All 0 photos in Trash will be deleted permanently. You won't be able to restore them.",
    );
  });
});

describe('emptyTrashPartialMessage', () => {
  it('matches the UI-SPEC example', () => {
    expect(emptyTrashPartialMessage(100, 1)).toBe(
      'Deleted 100 photos. 1 photo is still in Trash. Choose Empty Trash again to finish.',
    );
  });

  it('pluralises purged and remaining with the matching verb', () => {
    expect(emptyTrashPartialMessage(1, 2)).toBe(
      'Deleted 1 photo. 2 photos are still in Trash. Choose Empty Trash again to finish.',
    );
    expect(emptyTrashPartialMessage(0, 0)).toBe(
      'Deleted 0 photos. 0 photos are still in Trash. Choose Empty Trash again to finish.',
    );
  });
});

describe('formatDeletedDate', () => {
  it('formats in America/Chicago, not UTC', () => {
    expect(formatDeletedDate(new Date('2026-12-14T03:00:00Z'))).toBe('Dec 13, 2026');
  });

  it('formats a midday instant on the same calendar day', () => {
    expect(formatDeletedDate(new Date('2026-01-05T18:00:00Z'))).toBe('Jan 5, 2026');
  });
});

describe('no copy helper ever renders a literal "(s)"', () => {
  it.each([0, 1, 2, 7])('n = %i', (n) => {
    for (const text of [
      daysLeftLabel(n),
      deletePermanentlyBody(n),
      emptyTrashBody(n),
      emptyTrashPartialMessage(n, n),
    ]) {
      expect(text).not.toContain('(s)');
    }
  });
});

describe('Badge destructive variant', () => {
  it('uses the destructive token recipe', () => {
    render(createElement(Badge, { variant: 'destructive' }, '2 days left'));
    const badge = screen.getByText('2 days left');
    expect(badge.className).toContain('bg-destructive/10');
    expect(badge.className).toContain('text-destructive');
    expect(badge.className).toContain('border-destructive/25');
  });

  it('leaves the default variant muted', () => {
    render(createElement(Badge, null, '20 days left'));
    expect(screen.getByText('20 days left').className).not.toContain('destructive');
  });
});
