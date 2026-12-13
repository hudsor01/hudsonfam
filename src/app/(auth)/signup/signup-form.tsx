"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import {
  AUTH_COPY,
  AUTH_ERROR_CODES,
  INVITE_REFUSAL_CODES,
  SIGNUP_ALERT_CODES,
  getAuthErrorMessage,
  isRateLimitedError,
  normalizeAuthErrorCode,
} from "@/lib/auth-errors";
import { AuthAlert, FieldError } from "../auth-alert";
import {
  fieldClass,
  nameError,
  newPasswordError,
  reportFieldErrors,
  type FieldErrors,
} from "../field-validation";
import { GoogleButton } from "../google-button";
import { startInviteSignup } from "./actions";
import { InviteRefusal } from "./invite-refusal";

const SIGN_UP_FAILED = "Sign up failed";

export function SignupForm({
  token,
  email,
  initialErrorCode,
}: {
  token: string;
  email: string;
  /** Raw `?error=` from a Better Auth error redirect back to /signup, if any. */
  initialErrorCode: string | null;
}) {
  const initialCode = normalizeAuthErrorCode(initialErrorCode);
  const initialIsAlert = SIGNUP_ALERT_CODES.has(initialCode);
  const router = useRouter();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [alert, setAlert] = useState<string | null>(
    initialIsAlert ? getAuthErrorMessage(initialCode) : null,
  );
  const [error, setError] = useState(initialCode && !initialIsAlert ? SIGN_UP_FAILED : "");
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<"name" | "password">>({});
  /** Set once the invite is refused after load (used/expired/revoked): retrying cannot succeed. */
  const [refusal, setRefusal] = useState<string | null>(null);

  /**
   * Refusal codes swap the form for the refusal view; wrong-email/banned keep
   * the form with a branded alert; anything else is a neutral inline failure.
   */
  function showAuthError(code: string | null | undefined) {
    const normalized = normalizeAuthErrorCode(code);
    if (normalized === AUTH_ERROR_CODES.PASSWORD_TOO_SHORT) {
      setFieldErrors((prev) => ({ ...prev, password: AUTH_COPY.passwordTooShort }));
    } else if (normalized === AUTH_ERROR_CODES.PASSWORD_TOO_LONG) {
      setFieldErrors((prev) => ({ ...prev, password: AUTH_COPY.passwordTooLong }));
    } else if (INVITE_REFUSAL_CODES.has(normalized)) {
      setRefusal(getAuthErrorMessage(normalized));
    } else if (SIGNUP_ALERT_CODES.has(normalized)) {
      setAlert(getAuthErrorMessage(normalized));
    } else {
      setError(SIGN_UP_FAILED);
    }
  }

  /** Set the httpOnly invite cookie the Better Auth gate reads; false when refused. */
  async function claimInviteCookie(): Promise<boolean> {
    const result = await startInviteSignup(token);
    if (!result.ok) {
      showAuthError(result.code);
      return false;
    }
    return true;
  }

  async function handleGoogleSignUp() {
    setAlert(null);
    setError("");
    setLoading(true);
    try {
      if (!(await claimInviteCookie())) {
        setLoading(false);
        return;
      }
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/dashboard",
        // Absolute: on a preview, Google errors are raised by production's
        // callback leg (D-20), where a relative URL would resolve to production.
        errorCallbackURL:
          window.location.origin + "/signup?token=" + encodeURIComponent(token),
      });
      // Success navigates away; only a failed redirect start lands here.
      if (result?.error) {
        setLoading(false);
        if (isRateLimitedError(result.error)) setAlert(AUTH_COPY.rateLimited);
        else setError(SIGN_UP_FAILED);
      }
    } catch {
      // Server action or auth client rejected (network failure).
      setLoading(false);
      setAlert(AUTH_COPY.requestFailed);
    }
  }

  async function handleEmailSignUp(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setAlert(null);
    setError("");
    const invalid = { name: nameError(name), password: newPasswordError(password) };
    setFieldErrors(invalid);
    if (reportFieldErrors(e.currentTarget, ["name", "password"], invalid)) return;
    setLoading(true);
    let result: Awaited<ReturnType<typeof authClient.signUp.email>>;
    try {
      if (!(await claimInviteCookie())) return;
      result = await authClient.signUp.email({ name, email, password });
    } catch {
      // Server action or auth client rejected (network failure).
      setAlert(AUTH_COPY.requestFailed);
      return;
    } finally {
      setLoading(false);
    }
    if (result.error) {
      if (isRateLimitedError(result.error)) setAlert(AUTH_COPY.rateLimited);
      else showAuthError(result.error.code);
    } else {
      // requireEmailVerification leaves no session after sign-up (D-12).
      router.push("/verify?email=" + encodeURIComponent(email));
    }
  }

  if (refusal) return <InviteRefusal message={refusal} />;

  return (
    <div>
      <h1 className="text-xl font-serif text-foreground mb-1">Join the Family</h1>
      <p className="text-sm text-muted-foreground mb-6">Create your account to get started</p>

      {alert && <AuthAlert message={alert} />}

      <GoogleButton onClick={handleGoogleSignUp} disabled={loading} />

      <div className="flex items-center gap-3 my-4">
        <div className="flex-1 h-px bg-border" />
        <span className="text-xs text-text-dim">or</span>
        <div className="flex-1 h-px bg-border" />
      </div>

      <form onSubmit={handleEmailSignUp} noValidate className="space-y-3">
        <input
          type="text"
          name="name"
          placeholder="Full name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setFieldErrors((prev) => ({ ...prev, name: undefined }));
          }}
          required
          autoComplete="name"
          aria-invalid={fieldErrors.name ? true : undefined}
          aria-describedby={fieldErrors.name ? "name-error" : undefined}
          className={fieldClass(Boolean(fieldErrors.name))}
        />
        <FieldError id="name-error" message={fieldErrors.name} />
        <input type="email" placeholder="Email" value={email} readOnly className="w-full bg-muted border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-text-dim focus:outline-none focus:border-primary" />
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
          minLength={8}
          autoComplete="new-password"
          aria-invalid={fieldErrors.password ? true : undefined}
          aria-describedby={fieldErrors.password ? "password-error" : undefined}
          className={fieldClass(Boolean(fieldErrors.password))}
        />
        <FieldError id="password-error" message={fieldErrors.password} />
        {error && <p className="text-destructive text-xs">{error}</p>}
        <button type="submit" disabled={loading} className="w-full bg-primary text-primary-foreground rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
          {loading ? "Creating account..." : "Create Account"}
        </button>
      </form>
    </div>
  );
}
