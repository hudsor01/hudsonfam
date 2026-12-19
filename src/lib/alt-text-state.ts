// QUAL-09 (D-04): the badge states and the filter pills derive only from these
// helpers, so the page counts, the badge and the review dialog can never
// disagree. Pure and client-safe: no database or server imports.
//
// Precedence (UI-SPEC Surface 1): reviewed, then a pending suggestion ("review",
// even when a fresh one was queued with Try again), then queued (no suggestion
// yet, requested), then missing. altReviewState and altFilterWhere test the same
// columns the same way: a suggestion is `altText !== null`. Both writers store
// trimmed, non-empty alt text only (altTextReviewSchema and the worker's
// altResponseSchema require min 1 after trimming), so a blank string is never
// written and null is the one "no suggestion" value (IN-B01).

export type AltState = "reviewed" | "queued" | "review" | "missing";
export type AltFilter = "all" | "review" | "queued" | "missing";

export const ALT_FILTERS: readonly AltFilter[] = ["all", "review", "queued", "missing"];

type StateInput = {
  altText: string | null;
  altReviewedAt: Date | null;
  altRequestedAt: Date | null;
};

type AttemptInput = {
  altAttemptedAt: Date | null;
  altGeneratedAt: Date | null;
  altRequestedAt: Date | null;
};

export function altReviewState(p: StateInput): AltState {
  if (p.altReviewedAt) return "reviewed";
  if (p.altText !== null) return "review";
  if (p.altRequestedAt) return "queued";
  return "missing";
}

/** The worker tried and did not produce a newer suggestion (UI-SPEC failure alert). */
export function altLastAttemptFailed(p: AttemptInput): boolean {
  if (!p.altAttemptedAt || p.altRequestedAt) return false;
  return p.altGeneratedAt === null || p.altGeneratedAt < p.altAttemptedAt;
}

export function parseAltFilter(value: string | string[] | undefined): AltFilter {
  return value === "review" || value === "queued" || value === "missing" ? value : "all";
}

type AltWhere = {
  altReviewedAt?: null;
  altRequestedAt?: null | { not: null };
  altText?: null | { not: null };
};

export function altFilterWhere(filter: AltFilter): AltWhere {
  switch (filter) {
    case "review":
      return { altReviewedAt: null, altText: { not: null } };
    case "queued":
      return { altReviewedAt: null, altText: null, altRequestedAt: { not: null } };
    case "missing":
      return { altReviewedAt: null, altText: null, altRequestedAt: null };
    default:
      return {};
  }
}

export const ALT_REVIEW_SELECT = {
  altText: true,
  captionSuggestion: true,
  caption: true,
  altReviewedAt: true,
  altRequestedAt: true,
  altAttemptedAt: true,
  altGeneratedAt: true,
} as const;

export type AltReviewRow = StateInput &
  AttemptInput & { captionSuggestion: string | null; caption: string | null };

/** What crosses to the client: no dates. */
export type AltReviewPhoto = {
  altText: string | null;
  captionSuggestion: string | null;
  caption: string | null;
  state: AltState;
  /** A fresh suggestion is queued for the worker (drives the dialog's status line, not the badge). */
  requested: boolean;
  lastAttemptFailed: boolean;
};

export function toAltReviewPhoto(row: AltReviewRow): AltReviewPhoto {
  return {
    altText: row.altText,
    captionSuggestion: row.captionSuggestion,
    caption: row.caption,
    state: altReviewState(row),
    requested: row.altRequestedAt !== null,
    lastAttemptFailed: altLastAttemptFailed(row),
  };
}
