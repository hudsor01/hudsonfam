import { CircleAlert, CircleCheck } from "lucide-react";

export type AuthAlertState = { message: string; variant: "error" | "success" };

/**
 * Error alert for all auth pages (no hooks: server- and client-safe).
 * role="alert" is announced on insertion, so it may mount with its text.
 */
export function AuthAlert({ message }: { message: string }) {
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

/**
 * Error or success alert for pages that show both (login, verify). The polite
 * status region is always mounted and only its content changes: screen readers
 * announce that reliably, but often skip a status region inserted together with
 * its text (WR-C08). Errors keep role="alert".
 */
export function AuthAlerts({ alert }: { alert: AuthAlertState | null }) {
  return (
    <>
      <div role="status" aria-live="polite" aria-atomic="true">
        {alert?.variant === "success" && (
          // Success text on its 10% tint is 4.17:1, so the text uses foreground
          // and the icon carries the color (UI-SPEC Surface 4, D-13 tokens unchanged).
          <div className="bg-success/10 border border-success/25 text-foreground rounded-lg px-4 py-4 text-sm mb-4 flex gap-2">
            <CircleCheck className="size-4 shrink-0 text-success" aria-hidden="true" />
            <p>{alert.message}</p>
          </div>
        )}
      </div>
      {alert?.variant === "error" && <AuthAlert message={alert.message} />}
    </>
  );
}
