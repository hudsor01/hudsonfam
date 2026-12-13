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
import { AuthAlert } from "../auth-alert";

function ResetForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [expired, setExpired] = useState(!token || searchParams.get("error") !== null);
  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [alert, setAlert] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);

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

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setFieldError("");
    setAlert(null);
    setLoading(true);
    try {
      const result = await authClient.resetPassword({ newPassword: password, token: token! });
      if (result.error) {
        const code = normalizeAuthErrorCode(result.error.code);
        if (isRateLimitedError(result.error)) {
          setAlert(AUTH_COPY.rateLimited);
        } else if (code === AUTH_ERROR_CODES.INVALID_TOKEN) {
          setExpired(true);
        } else if (code === AUTH_ERROR_CODES.PASSWORD_TOO_SHORT) {
          setFieldError(AUTH_COPY.passwordTooShort);
        } else if (code === AUTH_ERROR_CODES.PASSWORD_TOO_LONG) {
          setFieldError(AUTH_COPY.passwordTooLong);
        } else {
          setAlert(AUTH_COPY.resetFailed);
        }
        return;
      }
      router.push("/login?reset=1");
    } catch {
      setAlert(AUTH_COPY.resetFailed);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="text-xl font-serif text-foreground mb-1">New Password</h1>
      <p className="text-sm text-muted-foreground mb-6">Choose a password for your account. If you signed in with Google, this adds a password too.</p>
      {alert && <AuthAlert message={alert} />}
      <form onSubmit={handleSubmit} className="space-y-3">
        <input type="password" placeholder="New password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-text-dim focus:outline-none focus:border-primary" />
        {fieldError && <p className="text-destructive text-xs">{fieldError}</p>}
        <p className="text-xs text-text-dim">At least 8 characters.</p>
        <button type="submit" disabled={loading} className="w-full bg-primary text-primary-foreground rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
          {loading ? "Saving..." : "Set Password"}
        </button>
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
