"use client";

import { useForm } from "@tanstack/react-form";
import type { ZodObject, ZodRawShape } from "zod";

/**
 * Convenience wrapper around TanStack Form's `useForm` that wires up a Zod
 * schema as the `onChange` validator.  Zod v4 implements the Standard Schema
 * interface so no adapter is needed — TanStack Form picks it up natively.
 *
 * Pass `onSubmit` to let `await form.handleSubmit()` validate and then submit
 * (TanStack tracks `isSubmitting` / `canSubmit` for it); `onSubmitInvalid`
 * runs instead when validation fails. Callers that omit both keep the old
 * validate-only `handleSubmit`.
 */
export function useZodForm<T extends Record<string, unknown>>(opts: {
  defaultValues: T;
  schema: ZodObject<ZodRawShape>;
  onSubmit?: (args: { value: T }) => unknown | Promise<unknown>;
  onSubmitInvalid?: (args: { value: T }) => void;
}) {
  const { onSubmit, onSubmitInvalid } = opts;
  return useForm({
    defaultValues: opts.defaultValues,
    validators: {
      onChange: opts.schema as never,
    },
    onSubmit: onSubmit ? ({ value }) => onSubmit({ value }) : undefined,
    onSubmitInvalid: onSubmitInvalid ? ({ value }) => onSubmitInvalid({ value }) : undefined,
  });
}

/**
 * DATA-03: `field.state.meta.errors` holds Standard Schema issue objects
 * (`{ message, path }`) for zod validators, so joining them directly renders
 * "[object Object]". Map each entry to its message, drop empties, dedupe and
 * join with ", "; no usable message yields `undefined`.
 */
export function fieldErrorMessage(errors: readonly unknown[]): string | undefined {
  const messages = errors
    .map((e) => {
      if (typeof e === "string") return e;
      if (e && typeof e === "object" && "message" in e) {
        const { message } = e as { message: unknown };
        return typeof message === "string" ? message : undefined;
      }
      return undefined;
    })
    .filter((m): m is string => Boolean(m));
  const unique = [...new Set(messages)];
  return unique.length > 0 ? unique.join(", ") : undefined;
}
