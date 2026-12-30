"use client";

import { useRef, useState } from "react";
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
import { useSelector } from "@tanstack/react-form";
import { fieldErrorMessage, useZodForm } from "@/lib/form-utils";
import { PASSWORD_MIN_LENGTH, signupFormSchema } from "@/lib/schemas";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthAlert } from "../auth-alert";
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
  const nameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [alert, setAlert] = useState<string | null>(
    initialIsAlert ? getAuthErrorMessage(initialCode) : null,
  );
  const [error, setError] = useState(initialCode && !initialIsAlert ? SIGN_UP_FAILED : "");
  const [googleLoading, setGoogleLoading] = useState(false);
  /** Password error reported by the server; cleared when the password changes. */
  const [serverPasswordError, setServerPasswordError] = useState<string | undefined>();
  /** Set once the invite is refused after load (used/expired/revoked): retrying cannot succeed. */
  const [refusal, setRefusal] = useState<string | null>(null);

  /**
   * Refusal codes swap the form for the refusal view; wrong-email/banned keep
   * the form with a branded alert; anything else is a neutral inline failure.
   */
  function showAuthError(code: string | null | undefined) {
    const normalized = normalizeAuthErrorCode(code);
    if (normalized === AUTH_ERROR_CODES.PASSWORD_TOO_SHORT) {
      setServerPasswordError(AUTH_COPY.passwordTooShort);
    } else if (normalized === AUTH_ERROR_CODES.PASSWORD_TOO_LONG) {
      setServerPasswordError(AUTH_COPY.passwordTooLong);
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
    setGoogleLoading(true);
    try {
      if (!(await claimInviteCookie())) {
        setGoogleLoading(false);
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
        setGoogleLoading(false);
        if (isRateLimitedError(result.error)) setAlert(AUTH_COPY.rateLimited);
        else setError(SIGN_UP_FAILED);
      }
    } catch {
      // Server action or auth client rejected (network failure).
      setGoogleLoading(false);
      setAlert(AUTH_COPY.requestFailed);
    }
  }

  const form = useZodForm({
    defaultValues: { name: "", password: "" },
    schema: signupFormSchema,
    onSubmitInvalid: ({ value }) => {
      const parsed = signupFormSchema.safeParse(value);
      const first = parsed.success ? undefined : parsed.error.issues[0]?.path[0];
      (first === "password" ? passwordRef : nameRef).current?.focus();
    },
    onSubmit: async ({ value }) => {
      // Submit the schema output (trimmed name), not the raw field values.
      const { name, password } = signupFormSchema.parse(value);
      setAlert(null);
      setError("");
      let result: Awaited<ReturnType<typeof authClient.signUp.email>>;
      try {
        if (!(await claimInviteCookie())) return;
        result = await authClient.signUp.email({ name, email, password });
      } catch {
        // Server action or auth client rejected (network failure).
        setAlert(AUTH_COPY.requestFailed);
        return;
      }
      if (result.error) {
        if (isRateLimitedError(result.error)) setAlert(AUTH_COPY.rateLimited);
        else showAuthError(result.error.code);
      } else {
        // requireEmailVerification leaves no session after sign-up (D-12).
        router.push("/verify?email=" + encodeURIComponent(email));
      }
    },
  });

  // Subscribed so errors that already exist surface when a submit is attempted.
  const submissionAttempts = useSelector(form.store, (s) => s.submissionAttempts);

  if (refusal) return <InviteRefusal message={refusal} />;

  return (
    <div>
      <h1 className="text-xl font-serif text-foreground mb-1">Join the Family</h1>
      <p className="text-sm text-muted-foreground mb-6">Create your account to get started</p>

      {alert && <AuthAlert message={alert} />}

      <GoogleButton onClick={handleGoogleSignUp} disabled={googleLoading} />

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
        <form.Field name="name">
          {(field) => {
            const showError =
              field.state.meta.errors.length > 0 &&
              (field.state.meta.isBlurred || submissionAttempts > 0);
            return (
              <div className="space-y-2">
                <Label htmlFor="signup-name">Name</Label>
                <Input
                  id="signup-name"
                  className="h-11"
                  ref={nameRef}
                  type="text"
                  name="name"
                  placeholder="Full name"
                  autoComplete="name"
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
        <div className="space-y-2">
          <Label htmlFor="signup-email">Email</Label>
          <Input
            id="signup-email"
            type="email"
            placeholder="Email"
            autoComplete="email"
            value={email}
            readOnly
            className="h-11 bg-muted"
          />
        </div>
        <form.Field name="password">
          {(field) => {
            const showError =
              field.state.meta.errors.length > 0 &&
              (field.state.meta.isBlurred || submissionAttempts > 0);
            const clientError = showError ? fieldErrorMessage(field.state.meta.errors) : undefined;
            const passwordError = clientError ?? serverPasswordError;
            return (
              <div className="space-y-2">
                <Label htmlFor="signup-password">Password</Label>
                <Input
                  id="signup-password"
                  className="h-11"
                  ref={passwordRef}
                  type="password"
                  name="password"
                  placeholder="Password"
                  autoComplete="new-password"
                  required
                  value={field.state.value}
                  onChange={(e) => {
                    setServerPasswordError(undefined);
                    field.handleChange(e.target.value);
                  }}
                  onBlur={field.handleBlur}
                  aria-describedby={passwordError ? undefined : "signup-password-hint"}
                  error={passwordError}
                />
                {!passwordError && (
                  <p id="signup-password-hint" className="text-xs text-muted-foreground">
                    At least {PASSWORD_MIN_LENGTH} characters.
                  </p>
                )}
              </div>
            );
          }}
        </form.Field>
        {/* role="alert" (AuthAlert) so the failure is announced; focus stays on submit. */}
        {error && <AuthAlert message={error} />}
        <form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting] as const}>
          {([, isSubmitting]) => (
            <button type="submit" disabled={isSubmitting} className="w-full bg-primary text-primary-foreground rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
              {isSubmitting ? "Creating account..." : "Create Account"}
            </button>
          )}
        </form.Subscribe>
      </form>
    </div>
  );
}
