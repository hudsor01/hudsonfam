"use client";

import { authClient } from "@/lib/auth-client";
import {
  AUTH_COPY,
  AUTH_ERROR_CODES,
  getLoginErrorMessage,
  isRateLimitedError,
  normalizeAuthErrorCode,
  unverifiedMessage,
} from "@/lib/auth-errors";
import { useSelector } from "@tanstack/react-form";
import { fieldErrorMessage, useZodForm } from "@/lib/form-utils";
import { loginFormSchema } from "@/lib/schemas";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Suspense, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthAlert, AuthAlerts, type AuthAlertState } from "../auth-alert";
import { GoogleButton } from "../google-button";
import { ResendVerification } from "../resend-verification";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState("");
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  // Branded copy only; the raw ?error= value is never rendered (D-13, D-15).
  const [alert, setAlert] = useState<AuthAlertState | null>(() => {
    if (searchParams.get("reason") === "banned") {
      return { message: AUTH_COPY.banned, variant: "error" };
    }
    const code = searchParams.get("error");
    if (code) return { message: getLoginErrorMessage(code), variant: "error" };
    if (searchParams.get("reset") === "1") {
      return { message: AUTH_COPY.passwordUpdated, variant: "success" };
    }
    if (searchParams.get("verified") === "1") {
      return { message: AUTH_COPY.emailVerified, variant: "success" };
    }
    return null;
  });
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  /** Email error reported by the server; cleared when the email changes. */
  const [serverEmailError, setServerEmailError] = useState<string | undefined>();

  async function handleGoogleSignIn() {
    setAlert(null);
    setError("");
    setUnverifiedEmail(null);
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/dashboard",
        // Absolute: on a preview, Google errors are raised by production's
        // callback leg (D-20), where a relative URL would resolve to production.
        errorCallbackURL: window.location.origin + "/login",
      });
      if (isRateLimitedError(result?.error)) {
        setAlert({ message: AUTH_COPY.rateLimited, variant: "error" });
      } else if (result?.error) {
        setAlert({ message: AUTH_COPY.googleFailed, variant: "error" });
      }
    } catch {
      setAlert({ message: AUTH_COPY.requestFailed, variant: "error" });
    }
  }

  const form = useZodForm({
    defaultValues: { email: "", password: "" },
    schema: loginFormSchema,
    onSubmitInvalid: ({ value }) => {
      const parsed = loginFormSchema.safeParse(value);
      const first = parsed.success ? undefined : parsed.error.issues[0]?.path[0];
      (first === "password" ? passwordRef : emailRef).current?.focus();
    },
    onSubmit: async ({ value }) => {
      // Submit the schema output (trimmed email), not the raw field values.
      const { email, password } = loginFormSchema.parse(value);
      setAlert(null);
      setError("");
      setUnverifiedEmail(null);
      setServerEmailError(undefined);
      let result: Awaited<ReturnType<typeof authClient.signIn.email>>;
      try {
        result = await authClient.signIn.email({ email, password });
      } catch {
        // The auth client throws (rather than returning { error }) when the
        // request never completes, e.g. offline.
        setAlert({ message: AUTH_COPY.requestFailed, variant: "error" });
        return;
      }
      if (result.error) {
        const code = normalizeAuthErrorCode(result.error.code);
        if (isRateLimitedError(result.error)) {
          setAlert({ message: AUTH_COPY.rateLimited, variant: "error" });
        } else if (code === AUTH_ERROR_CODES.BANNED_USER) {
          setAlert({ message: AUTH_COPY.banned, variant: "error" });
        } else if (code === AUTH_ERROR_CODES.EMAIL_NOT_VERIFIED) {
          // Better Auth has already sent a fresh link (D-13).
          setAlert({ message: unverifiedMessage(email), variant: "error" });
          setUnverifiedEmail(email);
        } else if (code === AUTH_ERROR_CODES.INVALID_EMAIL) {
          // The address format was the problem, not the credentials.
          setServerEmailError(AUTH_COPY.invalidEmail);
          emailRef.current?.focus();
        } else {
          setError("Sign in failed");
        }
      } else {
        router.push("/dashboard");
      }
    },
  });

  // Subscribed so errors that already exist surface when a submit is attempted.
  const submissionAttempts = useSelector(form.store, (s) => s.submissionAttempts);

  return (
    <div>
      <h1 className="text-xl font-serif text-foreground mb-1">Sign In</h1>
      <p className="text-sm text-muted-foreground mb-6">Welcome back to The Hudsons</p>

      <AuthAlerts alert={alert} />
      {unverifiedEmail && (
        <div className="mb-4">
          <ResendVerification email={unverifiedEmail} onAlert={setAlert} />
        </div>
      )}

      <GoogleButton onClick={handleGoogleSignIn} />

      <div className="flex items-center gap-3 my-4">
        <div className="flex-1 h-px bg-border" />
        <span className="text-xs text-muted-foreground">or</span>
        <div className="flex-1 h-px bg-border" />
      </div>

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
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  className="h-11"
                  ref={emailRef}
                  type="email"
                  name="email"
                  placeholder="Email"
                  autoComplete="email"
                  required
                  value={field.state.value}
                  onChange={(e) => {
                    setServerEmailError(undefined);
                    field.handleChange(e.target.value);
                  }}
                  onBlur={field.handleBlur}
                  error={
                    (showError ? fieldErrorMessage(field.state.meta.errors) : undefined) ??
                    serverEmailError
                  }
                />
              </div>
            );
          }}
        </form.Field>
        <form.Field name="password">
          {(field) => {
            const showError =
              field.state.meta.errors.length > 0 &&
              (field.state.meta.isBlurred || submissionAttempts > 0);
            return (
              <div className="space-y-2">
                <Label htmlFor="login-password">Password</Label>
                <Input
                  id="login-password"
                  className="h-11"
                  ref={passwordRef}
                  type="password"
                  name="password"
                  placeholder="Password"
                  autoComplete="current-password"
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
        {/* role="alert" (AuthAlert) so the failure is announced; focus stays on submit. */}
        {error && <AuthAlert message={error} />}
        <form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting] as const}>
          {([, isSubmitting]) => (
            <button type="submit" disabled={isSubmitting} className="w-full bg-primary text-primary-foreground rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
              {isSubmitting ? "Signing in..." : "Sign In"}
            </button>
          )}
        </form.Subscribe>
      </form>

      <p className="text-xs text-muted-foreground mt-4 text-center">
        <a href="/forgot" className="text-primary hover:underline">Forgot password?</a>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
