// Phase 41 (D-19): typed server-action result contract.
// Next.js production builds redact thrown server-action messages, so expected
// failures are returned as fixed codes and mapped to UI-SPEC copy on the client.
// Pure and client-safe: imported by "use server" modules and "use client"
// components alike (this file has no directive, so constants/types are fine).

import { FEATURED_FULL_MESSAGE } from "@/lib/featured";

export const ACTION_ERROR_CODES = {
  PERMISSION_DENIED: "PERMISSION_DENIED",
  FEATURED_FULL: "FEATURED_FULL",
  NOT_FOUND: "NOT_FOUND",
  INVALID_INPUT: "INVALID_INPUT",
  TITLE_REQUIRED: "TITLE_REQUIRED",
  COVER_NOT_IN_COLLECTION: "COVER_NOT_IN_COLLECTION",
  INVITE_EMAIL_INVALID: "INVITE_EMAIL_INVALID",
  OWNER_ACCOUNT_LOCKED: "OWNER_ACCOUNT_LOCKED",
  SELF_ACCOUNT_LOCKED: "SELF_ACCOUNT_LOCKED",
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

// NOT_FOUND and INVALID_INPUT deliberately have no entry: they are only reachable
// through stale UI or forged calls, so callers show their own generic copy.
export const ACTION_ERROR_COPY: Partial<Record<ActionErrorCode, string>> = {
  PERMISSION_DENIED: PERMISSION_DENIED_MESSAGE,
  FEATURED_FULL: FEATURED_FULL_MESSAGE,
  INVITE_EMAIL_INVALID: INVITE_EMAIL_ERROR,
  OWNER_ACCOUNT_LOCKED: "The owner account can't be changed.",
  SELF_ACCOUNT_LOCKED: "You can't change your own account.",
  TITLE_REQUIRED: "Title is required",
  COVER_NOT_IN_COLLECTION: "Cover photo must be in this collection",
};

/** Map a returned code to UI-SPEC copy; unknown or uncopied codes yield `fallback` (never the raw code). */
export function actionErrorMessage(code: string | null | undefined, fallback: string): string {
  if (!code || !Object.prototype.hasOwnProperty.call(ACTION_ERROR_COPY, code)) return fallback;
  return ACTION_ERROR_COPY[code as ActionErrorCode] ?? fallback;
}
