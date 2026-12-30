"use client";

import { authClient } from "@/lib/auth-client";
import {
  AUTH_COPY,
  AUTH_ERROR_CODES,
  isRateLimitedError,
  normalizeAuthErrorCode,
} from "@/lib/auth-errors";
import { useSelector } from "@tanstack/react-form";
import { fieldErrorMessage, useZodForm } from "@/lib/form-utils";
import { forgotFormSchema } from "@/lib/schemas";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEffect, useRef, useState } from "react";
import { AuthAlert } from "../auth-alert";

export default function ForgotPage() {
  const [sent, setSent] = useState(false);
  const [sentEmail, setSentEmail] = useState("");
  const [alert, setAlert] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (sent) headingRef.current?.focus();
  }, [sent]);

  const form = useZodForm({
    defaultValues: { email: "" },
    schema: forgotFormSchema,
    onSubmitInvalid: () => emailRef.current?.focus(),
    onSubmit: async ({ value }) => {
      // Submit the schema output (trimmed email), not the raw field values.
      const { email } = forgotFormSchema.parse(value);
      setAlert(null);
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
        setSentEmail(email);
        setSent(true);
      } catch {
        setAlert(AUTH_COPY.sendFailed);
      }
    },
  });

  // Subscribed so errors that already exist surface when a submit is attempted.
  const submissionAttempts = useSelector(form.store, (s) => s.submissionAttempts);

  if (sent) {
    return (
      <div>
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-serif text-foreground mb-2 focus:outline-none">Check Your Email</h1>
        <p className="text-sm text-muted-foreground mb-6">If an account exists for {sentEmail}, we&apos;ve sent a link to reset your password. It expires in 1 hour.</p>
        <p className="text-xs text-muted-foreground text-center">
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
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          void form.handleSubmit();
        }}
        className="space-y-3"
      >
        <form.Field name="email">
          {(field) => {
            const showError =
              field.state.meta.errors.length > 0 &&
              (field.state.meta.isBlurred || submissionAttempts > 0);
            return (
              <div className="space-y-2">
                <Label htmlFor="forgot-email">Email</Label>
                <Input
                  id="forgot-email"
                  ref={emailRef}
                  type="email"
                  name="email"
                  placeholder="Email"
                  autoComplete="email"
                  required
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  error={showError ? fieldErrorMessage(field.state.meta.errors) : undefined}
                />
              </div>
            );
          }}
        </form.Field>
        <form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting] as const}>
          {([, isSubmitting]) => (
            <button type="submit" disabled={isSubmitting} className="w-full bg-primary text-primary-foreground rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
              {isSubmitting ? "Sending..." : "Send Reset Link"}
            </button>
          )}
        </form.Subscribe>
      </form>
      <p className="text-xs text-muted-foreground mt-4 text-center">
        <a href="/login" className="text-primary hover:underline">Back to sign in</a>
      </p>
    </div>
  );
}
