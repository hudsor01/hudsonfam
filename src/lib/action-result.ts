// Phase 41 (D-19): typed server-action result contract.
// Next.js production builds redact thrown server-action messages, so expected
// failures are returned as fixed codes and mapped to UI-SPEC copy on the client.
// Pure and client-safe: imported by "use server" modules and "use client"
// components alike (this file has no directive, so constants/types are fine).

import { FEATURED_FULL_MESSAGE } from "@/lib/featured";
import { PHOTO_ID_LIST_MAX } from "@/lib/photo-limits";

export const ACTION_ERROR_CODES = {
  PERMISSION_DENIED: "PERMISSION_DENIED",
  FEATURED_FULL: "FEATURED_FULL",
  NOT_FOUND: "NOT_FOUND",
  INVALID_INPUT: "INVALID_INPUT",
  TOO_MANY_TO_REORDER: "TOO_MANY_TO_REORDER",
  TITLE_REQUIRED: "TITLE_REQUIRED",
  COVER_NOT_IN_COLLECTION: "COVER_NOT_IN_COLLECTION",
  INVITE_EMAIL_INVALID: "INVITE_EMAIL_INVALID",
  INVITE_IN_USE: "INVITE_IN_USE",
  OWNER_ACCOUNT_LOCKED: "OWNER_ACCOUNT_LOCKED",
  SELF_ACCOUNT_LOCKED: "SELF_ACCOUNT_LOCKED",
  FIELD_TOO_LONG: "FIELD_TOO_LONG",
  DESCRIPTION_TOO_LONG: "DESCRIPTION_TOO_LONG",
  SLUG_TAKEN: "SLUG_TAKEN",
  SLUG_RESERVED: "SLUG_RESERVED",
  CONCURRENT_CHANGE: "CONCURRENT_CHANGE",
} as const;

export type ActionErrorCode = keyof typeof ACTION_ERROR_CODES;

export type ActionResult<T extends Record<string, unknown> = Record<never, never>> =
  | ({ ok: true } & T)
  | { ok: false; error: ActionErrorCode };

export function actionOk(): { ok: true };
export function actionOk<T extends Record<string, unknown>>(data: T): { ok: true } & T;
export function actionOk<T extends Record<string, unknown>>(data?: T) {
  return { ...(data ?? {}), ok: true as const };
}

export function actionError(code: ActionErrorCode): { ok: false; error: ActionErrorCode } {
  return { ok: false, error: code };
}

export const PERMISSION_DENIED_MESSAGE =
  "You don't have permission to do that. Ask Richard if you need access.";

export const INVITE_EMAIL_ERROR = "Enter the email address this invite is for.";

export const FIELD_TOO_LONG_MESSAGE = "That text is too long. Shorten it and try again.";

export const ACTION_FALLBACK_MESSAGE = "Something went wrong. Try again.";

// Phase 44 (UI-SPEC): every code has copy; zod returns INVALID_INPUT from many actions.
export const ACTION_ERROR_COPY: Partial<Record<ActionErrorCode, string>> = {
  INVALID_INPUT: "That didn't look right. Refresh the page and try again.",
  NOT_FOUND: "That item no longer exists. Refresh the page and try again.",
  // 50 IN-06: true for albums and the memorial alike; the number comes from the leaf photo-limits module.
  TOO_MANY_TO_REORDER: `There are more than ${PHOTO_ID_LIST_MAX.toLocaleString("en-US")} photos here, which is too many to reorder at once.`,
  FIELD_TOO_LONG: FIELD_TOO_LONG_MESSAGE,
  DESCRIPTION_TOO_LONG: FIELD_TOO_LONG_MESSAGE,
  SLUG_TAKEN: "An album with that name already exists. Try a different title.",
  SLUG_RESERVED: "That title is reserved for a site page. Choose a different title.",
  PERMISSION_DENIED: PERMISSION_DENIED_MESSAGE,
  FEATURED_FULL: FEATURED_FULL_MESSAGE,
  INVITE_EMAIL_INVALID: INVITE_EMAIL_ERROR,
  INVITE_IN_USE:
    "Someone is signing up with this invite, so it can't be canceled right now. Refresh the page in a few minutes.",
  OWNER_ACCOUNT_LOCKED: "The owner account can't be changed.",
  SELF_ACCOUNT_LOCKED: "You can't change your own account.",
  TITLE_REQUIRED: "Title is required",
  COVER_NOT_IN_COLLECTION: "Cover photo must be in this collection",
  // 50 WR-01: the database rolled the change back because another change to the same photos was saving at that moment.
  CONCURRENT_CHANGE:
    "Another change to these photos was saving at the same moment, so this one didn't go through. Try again.",
};

/** Map a returned code to UI-SPEC copy; unknown or uncopied codes yield `fallback` (never the raw code). */
export function actionErrorMessage(code: string | null | undefined, fallback: string): string {
  if (!code || !Object.prototype.hasOwnProperty.call(ACTION_ERROR_COPY, code)) return fallback;
  return ACTION_ERROR_COPY[code as ActionErrorCode] ?? fallback;
}
