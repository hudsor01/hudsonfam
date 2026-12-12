"use client";

import { authClient } from "@/lib/auth-client";
import {
  AUTH_COPY,
  AUTH_ERROR_CODES,
  getAuthErrorMessage,
  isRateLimitedError,
} from "@/lib/auth-errors";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthAlert } from "../auth-alert";
import { GoogleButton } from "../google-button";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // Branded copy only; the raw ?error= value is never rendered (D-13, D-15).
  const [alert, setAlert] = useState<string | null>(() => {
    if (searchParams.get("reason") === "banned") return AUTH_COPY.banned;
    const code = searchParams.get("error");
    return code ? getAuthErrorMessage(code) : null;
  });

  async function handleGoogleSignIn() {
    setAlert(null);
    const result = await authClient.signIn.social({
      provider: "google",
      callbackURL: "/dashboard",
      // Absolute: on a preview, Google errors are raised by production's
      // callback leg (D-20), where a relative URL would resolve to production.
      errorCallbackURL: window.location.origin + "/login",
    });
    if (isRateLimitedError(result?.error)) setAlert(AUTH_COPY.rateLimited);
  }

  async function handleEmailSignIn(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setAlert(null);
    setError("");
    setLoading(true);
    const result = await authClient.signIn.email({
      email,
      password,
    });
    setLoading(false);
    if (result.error) {
      if (isRateLimitedError(result.error)) {
        setAlert(AUTH_COPY.rateLimited);
      } else if ((result.error.code ?? "").toUpperCase() === AUTH_ERROR_CODES.BANNED_USER) {
        setAlert(AUTH_COPY.banned);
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

      {alert && <AuthAlert message={alert} />}

      <GoogleButton onClick={handleGoogleSignIn} />

      <div className="flex items-center gap-3 my-4">
        <div className="flex-1 h-px bg-border" />
        <span className="text-xs text-text-dim">or</span>
        <div className="flex-1 h-px bg-border" />
      </div>

      <form onSubmit={handleEmailSignIn} className="space-y-3">
        <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-text-dim focus:outline-none focus:border-primary" />
        <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-text-dim focus:outline-none focus:border-primary" />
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
