// @vitest-environment node
//
// QUAL-09 (D-04): review state and filters derive from one module.
import { describe, it, expect } from 'vitest';
import {
  ALT_REVIEW_SELECT,
  altFilterWhere,
  altLastAttemptFailed,
  altReviewState,
  parseAltFilter,
  toAltReviewPhoto,
} from '@/lib/alt-text-state';

const T1 = new Date('2026-12-01T00:00:00Z');
const T2 = new Date('2026-12-02T00:00:00Z');

describe('altReviewState', () => {
  it('reviewed wins even when requested', () => {
    expect(altReviewState({ altText: 'a', altReviewedAt: T1, altRequestedAt: T2 })).toBe('reviewed');
  });
  it('queued when requested and not reviewed', () => {
    expect(altReviewState({ altText: 'a', altReviewedAt: null, altRequestedAt: T1 })).toBe('queued');
  });
  it('review when a suggestion exists', () => {
    expect(altReviewState({ altText: 'a dog', altReviewedAt: null, altRequestedAt: null })).toBe('review');
  });
  it('missing when there is no alt text', () => {
    expect(altReviewState({ altText: null, altReviewedAt: null, altRequestedAt: null })).toBe('missing');
    expect(altReviewState({ altText: '', altReviewedAt: null, altRequestedAt: null })).toBe('missing');
  });
});

describe('altLastAttemptFailed', () => {
  it('false without an attempt', () => {
    expect(altLastAttemptFailed({ altAttemptedAt: null, altGeneratedAt: null, altRequestedAt: null })).toBe(false);
  });
  it('true when attempted and never generated', () => {
    expect(altLastAttemptFailed({ altAttemptedAt: T1, altGeneratedAt: null, altRequestedAt: null })).toBe(true);
  });
  it('true when the attempt is newer than the last generation', () => {
    expect(altLastAttemptFailed({ altAttemptedAt: T2, altGeneratedAt: T1, altRequestedAt: null })).toBe(true);
  });
  it('false when generation is not older than the attempt', () => {
    expect(altLastAttemptFailed({ altAttemptedAt: T1, altGeneratedAt: T2, altRequestedAt: null })).toBe(false);
    expect(altLastAttemptFailed({ altAttemptedAt: T1, altGeneratedAt: T1, altRequestedAt: null })).toBe(false);
  });
  it('false while queued', () => {
    expect(altLastAttemptFailed({ altAttemptedAt: T1, altGeneratedAt: null, altRequestedAt: T2 })).toBe(false);
  });
});

describe('parseAltFilter', () => {
  it.each(['review', 'queued', 'missing'] as const)('accepts %s', (f) => {
    expect(parseAltFilter(f)).toBe(f);
  });
  it.each([undefined, ['review'], 'all', 'x', ''])('falls back to all for %j', (v) => {
    expect(parseAltFilter(v as string | string[] | undefined)).toBe('all');
  });
});

describe('altFilterWhere', () => {
  it('maps each filter', () => {
    expect(altFilterWhere('review')).toEqual({ altReviewedAt: null, altRequestedAt: null, altText: { not: null } });
    expect(altFilterWhere('queued')).toEqual({ altReviewedAt: null, altRequestedAt: { not: null } });
    expect(altFilterWhere('missing')).toEqual({ altReviewedAt: null, altRequestedAt: null, altText: null });
    expect(altFilterWhere('all')).toEqual({});
  });
});

describe('review projection', () => {
  it('selects exactly the review fields', () => {
    expect(Object.keys(ALT_REVIEW_SELECT).sort()).toEqual(
      ['altAttemptedAt', 'altGeneratedAt', 'altRequestedAt', 'altReviewedAt', 'altText', 'caption', 'captionSuggestion'],
    );
  });
  it('toAltReviewPhoto drops dates', () => {
    const out = toAltReviewPhoto({
      altText: 'a dog',
      captionSuggestion: 'Dog',
      caption: null,
      altReviewedAt: null,
      altRequestedAt: null,
      altAttemptedAt: T2,
      altGeneratedAt: T1,
    });
    expect(out).toEqual({
      altText: 'a dog',
      captionSuggestion: 'Dog',
      caption: null,
      state: 'review',
      lastAttemptFailed: true,
    });
  });
});
