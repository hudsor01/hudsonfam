"use client";

import { authClient } from "@/lib/auth-client";
import {
  AUTH_COPY,
  AUTH_ERROR_CODES,
  isRateLimitedError,
  normalizeAuthErrorCode,
} from "@/lib/auth-errors";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSelector } from "@tanstack/react-form";
import { fieldErrorMessage, useZodForm } from "@/lib/form-utils";
import { PASSWORD_MIN_LENGTH, resetFormSchema } from "@/lib/schemas";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthAlert } from "../auth-alert";

function ResetForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [expired, setExpired] = useState(!token || searchParams.get("error") !== null);
  /** Password error reported by the server; cleared when the password changes. */
  const [serverPasswordError, setServerPasswordError] = useState<string | undefined>();
  const [alert, setAlert] = useState<string | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);

  const form = useZodForm({
    defaultValues: { password: "" },
    schema: resetFormSchema,
    onSubmitInvalid: () => {
      passwordRef.current?.focus();
    },
    onSubmit: async ({ value }) => {
      // Submit the schema output, not the raw field values (same as the other auth forms).
      const { password } = resetFormSchema.parse(value);
      setAlert(null);
      try {
        const result = await authClient.resetPassword({ newPassword: password, token: token! });
        if (result.error) {
          const code = normalizeAuthErrorCode(result.error.code);
          if (isRateLimitedError(result.error)) {
            setAlert(AUTH_COPY.rateLimited);
          } else if (code === AUTH_ERROR_CODES.INVALID_TOKEN) {
            setExpired(true);
          } else if (code === AUTH_ERROR_CODES.PASSWORD_TOO_SHORT) {
            setServerPasswordError(AUTH_COPY.passwordTooShort);
          } else if (code === AUTH_ERROR_CODES.PASSWORD_TOO_LONG) {
            setServerPasswordError(AUTH_COPY.passwordTooLong);
          } else {
            setAlert(AUTH_COPY.resetFailed);
          }
          return;
        }
        router.push("/login?reset=1");
      } catch {
        setAlert(AUTH_COPY.resetFailed);
      }
    },
  });

  // Subscribed so errors that already exist surface when a submit is attempted.
  const submissionAttempts = useSelector(form.store, (s) => s.submissionAttempts);

  useEffect(() => {
    if (mounted.current && expired) headingRef.current?.focus();
    mounted.current = true;
  }, [expired]);

  if (expired || !token) {
    return (
      <div>
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-serif text-foreground mb-2 focus:outline-none">Link expired</h1>
        <p className="text-sm text-muted-foreground mb-6">{AUTH_COPY.resetLinkInvalid}</p>
        <a href="/forgot" className="block text-center w-full bg-primary text-primary-foreground rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">Request a new link</a>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-xl font-serif text-foreground mb-1">New Password</h1>
      <p className="text-sm text-muted-foreground mb-6">Choose a password for your account. If you signed in with Google, this adds a password too.</p>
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
        <form.Field name="password">
          {(field) => {
            const showError =
              field.state.meta.errors.length > 0 &&
              (field.state.meta.isBlurred || submissionAttempts > 0);
            const clientError = showError ? fieldErrorMessage(field.state.meta.errors) : undefined;
            const error = clientError ?? serverPasswordError;
            return (
              <div className="space-y-2">
                <Label htmlFor="reset-password">New password</Label>
                <Input
                  id="reset-password"
                  ref={passwordRef}
                  type="password"
                  name="password"
                  placeholder="New password"
                  autoComplete="new-password"
                  required
                  minLength={PASSWORD_MIN_LENGTH}
                  value={field.state.value}
                  onChange={(e) => {
                    setServerPasswordError(undefined);
                    field.handleChange(e.target.value);
                  }}
                  onBlur={field.handleBlur}
                  aria-describedby={error ? undefined : "reset-password-hint"}
                  error={error}
                />
                {!error && (
                  <p id="reset-password-hint" className="text-xs text-muted-foreground">
                    At least {PASSWORD_MIN_LENGTH} characters.
                  </p>
                )}
              </div>
            );
          }}
        </form.Field>
        <form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting] as const}>
          {([, isSubmitting]) => (
            <button type="submit" disabled={isSubmitting} className="w-full bg-primary text-primary-foreground rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
              {isSubmitting ? "Saving..." : "Set Password"}
            </button>
          )}
        </form.Subscribe>
      </form>
    </div>
  );
}

export default function ResetPage() {
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  );
}
