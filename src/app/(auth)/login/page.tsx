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
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthAlert, FieldError, type AuthAlertState } from "../auth-alert";
import {
  emailError,
  fieldClass,
  passwordError,
  reportFieldErrors,
  type FieldErrors,
} from "../field-validation";
import { GoogleButton } from "../google-button";
import { ResendVerification } from "../resend-verification";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<"email" | "password">>({});
  const [loading, setLoading] = useState(false);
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

  async function handleGoogleSignIn() {
    setAlert(null);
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

  async function handleEmailSignIn(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setAlert(null);
    setError("");
    setUnverifiedEmail(null);
    const invalid = { email: emailError(email), password: passwordError(password) };
    setFieldErrors(invalid);
    if (reportFieldErrors(e.currentTarget, ["email", "password"], invalid)) return;
    setLoading(true);
    let result: Awaited<ReturnType<typeof authClient.signIn.email>>;
    try {
      result = await authClient.signIn.email({ email, password });
    } catch {
      // The auth client throws (rather than returning { error }) when the
      // request never completes, e.g. offline.
      setAlert({ message: AUTH_COPY.requestFailed, variant: "error" });
      return;
    } finally {
      setLoading(false);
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
      } else {
        setError("Sign in failed");
      }
    } else {
      router.push("/dashboard");
    }
  }

  return (
    <div>
      <h1 className="text-xl font-serif text-foreground mb-1">Sign In</h1>
      <p className="text-sm text-muted-foreground mb-6">Welcome back to The Hudsons</p>

      {alert && <AuthAlert message={alert.message} variant={alert.variant} />}
      {unverifiedEmail && (
        <div className="mb-4">
          <ResendVerification email={unverifiedEmail} onAlert={setAlert} />
        </div>
      )}

      <GoogleButton onClick={handleGoogleSignIn} />

      <div className="flex items-center gap-3 my-4">
        <div className="flex-1 h-px bg-border" />
        <span className="text-xs text-text-dim">or</span>
        <div className="flex-1 h-px bg-border" />
      </div>

      <form onSubmit={handleEmailSignIn} noValidate className="space-y-3">
        <input
          type="email"
          name="email"
          placeholder="Email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setFieldErrors((prev) => ({ ...prev, email: undefined }));
          }}
          required
          autoComplete="email"
          aria-invalid={fieldErrors.email ? true : undefined}
          aria-describedby={fieldErrors.email ? "email-error" : undefined}
          className={fieldClass(Boolean(fieldErrors.email))}
        />
        <FieldError id="email-error" message={fieldErrors.email} />
        <input
          type="password"
          name="password"
          placeholder="Password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setFieldErrors((prev) => ({ ...prev, password: undefined }));
          }}
          required
          autoComplete="current-password"
          aria-invalid={fieldErrors.password ? true : undefined}
          aria-describedby={fieldErrors.password ? "password-error" : undefined}
          className={fieldClass(Boolean(fieldErrors.password))}
        />
        <FieldError id="password-error" message={fieldErrors.password} />
        {error && <p className="text-destructive text-xs">{error}</p>}
        <button type="submit" disabled={loading} className="w-full bg-primary text-primary-foreground rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
          {loading ? "Signing in..." : "Sign In"}
        </button>
      </form>

      <p className="text-xs text-text-dim mt-4 text-center">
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
