import { AUTH_COPY } from "@/lib/auth-errors";

/**
 * Client-side field checks for the auth forms. The forms set noValidate so the
 * browser's unstyled validation bubbles never show; these return the branded
 * copy rendered inline under each field instead. The server still validates.
 */
export const PASSWORD_MIN_LENGTH = 8;
/** Better Auth's default maxPasswordLength (PASSWORD_TOO_LONG above it). */
export const PASSWORD_MAX_LENGTH = 128;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

export function emailError(email: string): string | undefined {
  const value = email.trim();
  if (!value) return AUTH_COPY.emailRequired;
  if (!EMAIL_PATTERN.test(value)) return AUTH_COPY.invalidEmail;
  return undefined;
}

/** Sign-in password: only presence (length rules apply when one is set). */
export function passwordError(password: string): string | undefined {
  return password ? undefined : AUTH_COPY.passwordRequired;
}

/** A password being set (sign-up, reset): presence and minimum length. */
export function newPasswordError(password: string): string | undefined {
  if (!password) return AUTH_COPY.passwordRequired;
  if (password.length < PASSWORD_MIN_LENGTH) return AUTH_COPY.passwordTooShort;
  if (password.length > PASSWORD_MAX_LENGTH) return AUTH_COPY.passwordTooLong;
  return undefined;
}

export function nameError(name: string): string | undefined {
  return name.trim() ? undefined : AUTH_COPY.nameRequired;
}

/** True when any field has an error; focuses the first invalid named field. */
export function reportFieldErrors<K extends string>(
  form: HTMLFormElement,
  order: readonly K[],
  errors: FieldErrors<K>,
): boolean {
  const first = order.find((field) => errors[field]);
  if (!first) return false;
  const el = form.elements.namedItem(first);
  if (el instanceof HTMLElement) el.focus();
  return true;
}

/** Auth text input classes; invalid swaps the border to destructive, focused or not. */
export function fieldClass(invalid: boolean): string {
  return [
    "w-full bg-background border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-text-dim focus:outline-none",
    invalid ? "border-destructive focus:border-destructive" : "border-border focus:border-primary",
  ].join(" ");
}
