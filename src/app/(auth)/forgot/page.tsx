"use client";

import { authClient } from "@/lib/auth-client";
import {
  AUTH_COPY,
  AUTH_ERROR_CODES,
  isRateLimitedError,
  normalizeAuthErrorCode,
} from "@/lib/auth-errors";
import { useEffect, useRef, useState } from "react";
import { AuthAlert, FieldError } from "../auth-alert";
import { emailError, fieldClass, reportFieldErrors } from "../field-validation";

export default function ForgotPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const [emailInvalid, setEmailInvalid] = useState<string | undefined>();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (sent) headingRef.current?.focus();
  }, [sent]);

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setAlert(null);
    const invalid = emailError(email);
    setEmailInvalid(invalid);
    if (reportFieldErrors(e.currentTarget, ["email"], { email: invalid })) return;
    setLoading(true);
    try {
      const result = await authClient.requestPasswordReset({ email, redirectTo: "/reset" });
      if (result?.error) {
        if (isRateLimitedError(result.error)) {
          setAlert(AUTH_COPY.rateLimited);
        } else if (
          result.error.status === 400 ||
          normalizeAuthErrorCode(result.error.code) === AUTH_ERROR_CODES.INVALID_EMAIL
        ) {
          setAlert(AUTH_COPY.invalidEmail);
        } else {
          setAlert(AUTH_COPY.sendFailed);
        }
        return;
      }
      // Better Auth answers every well-formed request with the same 2xx and
      // swallows Resend failures for real accounts, so this page cannot and must
      // not distinguish account existence (D-20, D-22).
      setSent(true);
    } catch {
      setAlert(AUTH_COPY.sendFailed);
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div>
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-serif text-foreground mb-2 focus:outline-none">Check Your Email</h1>
        <p className="text-sm text-muted-foreground mb-6">If an account exists for {email}, we&apos;ve sent a link to reset your password. It expires in 1 hour.</p>
        <p className="text-xs text-text-dim text-center">
          <a href="/login" className="text-primary hover:underline">Back to sign in</a>
        </p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-xl font-serif text-foreground mb-1">Reset Password</h1>
      <p className="text-sm text-muted-foreground mb-6">Enter your email and we&apos;ll send a reset link</p>
      {alert && <AuthAlert message={alert} />}
      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        <input
          type="email"
          name="email"
          placeholder="Email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setEmailInvalid(undefined);
          }}
          required
          autoComplete="email"
          aria-invalid={emailInvalid ? true : undefined}
          aria-describedby={emailInvalid ? "email-error" : undefined}
          className={fieldClass(Boolean(emailInvalid))}
        />
        <FieldError id="email-error" message={emailInvalid} />
        <button type="submit" disabled={loading} className="w-full bg-primary text-primary-foreground rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
          {loading ? "Sending..." : "Send Reset Link"}
        </button>
      </form>
      <p className="text-xs text-text-dim mt-4 text-center">
        <a href="/login" className="text-primary hover:underline">Back to sign in</a>
      </p>
    </div>
  );
}
