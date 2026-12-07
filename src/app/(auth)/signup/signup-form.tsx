"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { AUTH_ERROR_CODES, getAuthErrorMessage } from "@/lib/auth-errors";
import { AuthAlert } from "../auth-alert";
import { startInviteSignup } from "./actions";

const ALERT_CODES: ReadonlySet<string> = new Set([
  AUTH_ERROR_CODES.INVITE_REQUIRED,
  AUTH_ERROR_CODES.INVITE_USED,
  AUTH_ERROR_CODES.INVITE_EXPIRED,
  AUTH_ERROR_CODES.INVITE_EMAIL_MISMATCH,
]);

export function SignupForm({
  token,
  email,
  initialError,
}: {
  token: string;
  email: string;
  initialError: string | null;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [alert, setAlert] = useState<string | null>(initialError);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  /** Set the httpOnly invite cookie the Better Auth gate reads; false when refused. */
  async function claimInviteCookie(): Promise<boolean> {
    const result = await startInviteSignup(token);
    if (!result.ok) {
      setAlert(getAuthErrorMessage(result.code));
      return false;
    }
    return true;
  }

  async function handleGoogleSignUp() {
    setAlert(null);
    setError("");
    setLoading(true);
    if (!(await claimInviteCookie())) {
      setLoading(false);
      return;
    }
    const result = await authClient.signIn.social({
      provider: "google",
      callbackURL: "/dashboard",
      errorCallbackURL: "/signup?token=" + encodeURIComponent(token),
    });
    // Success navigates away; only a failed redirect start lands here.
    if (result?.error) {
      setLoading(false);
      setError("Sign up failed");
    }
  }

  async function handleEmailSignUp(e: React.FormEvent) {
    e.preventDefault();
    setAlert(null);
    setError("");
    setLoading(true);
    if (!(await claimInviteCookie())) {
      setLoading(false);
      return;
    }
    const result = await authClient.signUp.email({ name, email, password });
    setLoading(false);
    if (result.error) {
      const code = (result.error.code ?? "").toUpperCase();
      if (ALERT_CODES.has(code)) {
        setAlert(getAuthErrorMessage(code));
      } else {
        setError("Sign up failed");
      }
    } else {
      router.push("/dashboard");
    }
  }

  return (
    <div>
      <h1 className="text-xl font-serif text-foreground mb-1">Join the Family</h1>
      <p className="text-sm text-muted-foreground mb-6">Create your account to get started</p>

      {alert && <AuthAlert message={alert} />}

      <button onClick={handleGoogleSignUp} disabled={loading} className="w-full bg-primary-foreground text-background rounded-lg py-2.5 px-4 text-sm font-medium hover:bg-primary-foreground/90 transition-colors mb-4 flex items-center justify-center gap-2 disabled:opacity-50">
        Continue with Google
      </button>

      <div className="flex items-center gap-3 my-4">
        <div className="flex-1 h-px bg-border" />
        <span className="text-xs text-text-dim">or</span>
        <div className="flex-1 h-px bg-border" />
      </div>

      <form onSubmit={handleEmailSignUp} className="space-y-3">
        <input type="text" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} required className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-text-dim focus:outline-none focus:border-primary" />
        <input type="email" placeholder="Email" value={email} readOnly className="w-full bg-muted border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-text-dim focus:outline-none focus:border-primary" />
        <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-text-dim focus:outline-none focus:border-primary" />
        {error && <p className="text-destructive text-xs">{error}</p>}
        <button type="submit" disabled={loading} className="w-full bg-primary text-primary-foreground rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
          {loading ? "Creating account..." : "Create Account"}
        </button>
      </form>
    </div>
  );
}
