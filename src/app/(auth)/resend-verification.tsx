// No "use client" directive on purpose: this module is only imported by client
// pages (/verify, /login), which makes it client code already. Marking it as a
// client entry would make Next require serializable props, and `onAlert` is a
// plain callback from the parent client component, not a Server Action.
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { AUTH_COPY, isRateLimitedError } from "@/lib/auth-errors";
import type { AuthAlertState } from "./auth-alert";

const RESEND_COOLDOWN_SECONDS = 60;

/**
 * Resend control with a 60 s cooldown (D-13). A link was just sent when this
 * mounts, so the cooldown starts immediately. Only AUTH_COPY strings render.
 */
export function ResendVerification({
  email,
  onAlert,
}: {
  email: string;
  onAlert: (alert: AuthAlertState | null) => void;
}) {
  const [secondsLeft, setSecondsLeft] = useState(RESEND_COOLDOWN_SECONDS);
  const [sending, setSending] = useState(false);

  const counting = secondsLeft > 0;
  useEffect(() => {
    if (!counting) return;
    const id = setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [counting]);

  async function handleResend() {
    onAlert(null);
    setSending(true);
    try {
      // callbackURL is rewritten server-side to /verify/complete (D-24).
      const result = await authClient.sendVerificationEmail({
        email,
        callbackURL: "/dashboard",
      });
      if (isRateLimitedError(result?.error)) {
        onAlert({ message: AUTH_COPY.rateLimited, variant: "error" });
        setSecondsLeft(RESEND_COOLDOWN_SECONDS);
      } else if (result?.error) {
        onAlert({ message: AUTH_COPY.sendFailed, variant: "error" });
      } else {
        onAlert({ message: AUTH_COPY.resent, variant: "success" });
        setSecondsLeft(RESEND_COOLDOWN_SECONDS);
      }
    } catch {
      onAlert({ message: AUTH_COPY.sendFailed, variant: "error" });
    } finally {
      setSending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleResend}
        disabled={secondsLeft > 0 || sending}
        className="w-full bg-secondary text-secondary-foreground border border-border rounded-lg py-2.5 text-sm font-medium hover:bg-secondary/80 transition-colors disabled:opacity-50"
      >
        {sending ? (
          "Sending..."
        ) : secondsLeft > 0 ? (
          <>
            Resend in <span className="tabular-nums">{secondsLeft}</span>s
          </>
        ) : (
          "Resend verification email"
        )}
      </button>
      <p className="sr-only" aria-live="polite">
        {secondsLeft === 0 && !sending ? "You can resend now" : ""}
      </p>
    </div>
  );
}
