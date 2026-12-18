import { CircleAlert, CircleCheck } from "lucide-react";

export type AuthAlertState = { message: string; variant: "error" | "success" };

/**
 * Shared alert for all auth pages, error (default) and success variants
 * (no hooks: server- and client-safe).
 */
export function AuthAlert({
  message,
  variant = "error",
}: {
  message: string;
  variant?: AuthAlertState["variant"];
}) {
  if (variant === "success") {
    // Success text on its 10% tint is 4.17:1, so the text uses foreground and
    // the icon carries the color (UI-SPEC Surface 4, D-13 tokens unchanged).
    return (
      <div
        role="status"
        className="bg-success/10 border border-success/25 text-foreground rounded-lg px-4 py-4 text-sm mb-4 flex gap-2"
      >
        <CircleCheck className="size-4 shrink-0 text-success" aria-hidden="true" />
        <p>{message}</p>
      </div>
    );
  }
  return (
    <div
      role="alert"
      className="bg-destructive/10 border border-destructive/25 text-destructive rounded-lg px-4 py-4 text-sm mb-4 flex gap-2"
    >
      <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}

/** Inline message under one auth form field (paired with aria-describedby). */
export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-destructive text-xs">
      {message}
    </p>
  );
}
