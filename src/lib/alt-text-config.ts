// QUAL-09 (D-15): constants and UI copy shared by the dashboard (client), the
// alt-text worker and tests. The launchd interval must equal
// `ALT_WORKER_INTERVAL_MINUTES * 60` (pinned in 49-11). Copy follows the
// 49-UI-SPEC Copywriting Contract; every count goes through `plural`.
import { plural } from "@/lib/utils";

/** Worker cadence. Feeds every UI timing string and the launchd interval. */
export const ALT_WORKER_INTERVAL_MINUTES = 15;

/** Public alt fallback, used only when a photo has no alt text. */
export const GENERIC_ALT = "The Hudson Family photo";

export const ALT_TEXT_MAX = 300;
/**
 * Caption limit for every path that writes `Photo.caption` (upload and alt-text
 * review). `TEXT_LIMITS.caption` in schemas.ts points here, so a caption accepted
 * at upload never blocks a later alt-text review.
 */
export const ALT_CAPTION_MAX = 1000;

const ARRIVES = `It arrives on the worker's next run, within about ${ALT_WORKER_INTERVAL_MINUTES} minutes, while the Mac is on.`;

export const ALT_COPY = {
  reviewBadge: "Review alt text",
  queuedBadge: "Queued",
  missingBadge: "No alt text",
  reviewBadgeLabel: (name: string) => `Review alt text for ${name}`,
  queuedBadgeLabel: (name: string) => `Queued: add alt text for ${name}`,
  missingBadgeLabel: (name: string) => `Add alt text for ${name}`,
  // WR-B07: reviewed alt text stays correctable from the card.
  editAlt: "Edit alt text",
  editAltLabel: (name: string) => `Edit alt text for ${name}`,

  titleReview: "Review alt text",
  titleAdd: "Add alt text",
  titleEdit: "Edit alt text",
  description:
    "Alt text is read aloud to people who can't see the photo. Describe what's visible. Add names only if you want them there.",
  altLabel: "Alt text",
  captionLabel: "Caption (optional)",
  captionHelper: "Only shown in the dashboard.",
  // CR-B01: an existing caption is never replaced silently; the AI caption is
  // offered next to it instead.
  captionSuggestionLabel: "Suggested caption",
  useSuggestion: "Use suggestion",
  rejectHelper: "Write your own alt text. It can't be empty.",

  accept: "Accept",
  saveChanges: "Save changes",
  reject: "Reject",
  tryAgain: "Try again",
  cancel: "Cancel",
  skip: "Skip",
  saving: "Saving...",
  queuing: "Queuing...",
  queuingLive: "Queuing photos for alt text.",

  queuedStatus: `A new suggestion is queued. ${ARRIVES} You can write your own now.`,
  savedToast: "Alt text saved",
  queuedToast: (n: number) =>
    `Queued ${plural(n, "photo")} for alt text. Suggestions arrive on the worker's next run, within about ${ALT_WORKER_INTERVAL_MINUTES} minutes, while the Mac is on.`,
  nothingToQueue: "Nothing to queue. Every photo already has a suggestion or is queued.",
  retryToast: `Queued a new suggestion. ${ARRIVES}`,
  failureAlert: "The last attempt to write a suggestion failed. Try again or write your own.",

  altRequired: "Alt text is required",
  altTooLong: `Alt text must be ${ALT_TEXT_MAX} characters or fewer`,
  captionTooLong: `Caption must be ${ALT_CAPTION_MAX} characters or fewer`,

  queueMissing: "Queue missing",
  queueDisabledTooltip: "Every photo already has a suggestion or is queued.",

  // One sitting: every photo that needs review, one after another.
  reviewAll: "Review one by one",
  reviewProgress: (at: number, total: number) => `Photo ${at} of ${total}`,
  reviewAllDone: (saved: number) => `${plural(saved, "description")} saved.`,

  filterNavLabel: "Filter photos by alt text",
  filterAll: "All photos",
  filterReview: (n: number) => `Needs review (${n})`,
  filterQueued: (n: number) => `Queued (${n})`,
  filterMissing: (n: number) => `No alt text (${n})`,
  emptyReview: { heading: "Nothing to review.", body: "Every suggestion has been handled." },
  emptyQueued: { heading: "Nothing is queued.", body: "No photos are waiting for the worker." },
  emptyMissing: { heading: "Every photo has alt text.", body: "Nothing is missing right now." },
  showAll: "Show all photos",
} as const;
