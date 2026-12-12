"use client";

import { authClient } from "@/lib/auth-client";
import { AUTH_COPY, isRateLimitedError } from "@/lib/auth-errors";
import { useState } from "react";
import { AuthAlert } from "../auth-alert";

export default function ForgotPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setAlert(null);
    setLoading(true);
    const result = await authClient.requestPasswordReset({ email, redirectTo: "/reset" });
    setLoading(false);
    if (isRateLimitedError(result?.error)) {
      setAlert(AUTH_COPY.rateLimited);
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div>
        <h1 className="text-xl font-serif text-foreground mb-2">Check Your Email</h1>
        <p className="text-sm text-muted-foreground">If an account exists for {email}, you&apos;ll receive a password reset link.</p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-xl font-serif text-foreground mb-1">Reset Password</h1>
      <p className="text-sm text-muted-foreground mb-6">Enter your email to receive a reset link</p>
      {alert && <AuthAlert message={alert} />}
      <form onSubmit={handleSubmit} className="space-y-3">
        <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-text-dim focus:outline-none focus:border-primary" />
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
