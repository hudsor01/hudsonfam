"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AuthAlerts, type AuthAlertState } from "../auth-alert";
import { ResendVerification } from "../resend-verification";

function VerifyContent() {
  const searchParams = useSearchParams();
  // Display only, never trusted.
  const email = searchParams.get("email");
  const [alert, setAlert] = useState<AuthAlertState | null>(null);

  return (
    <div>
      <h1 className="text-xl font-serif text-foreground mb-2">Check your email</h1>
      <p className="text-sm text-muted-foreground">
        {email
          ? `We sent a link to ${email}. Open that email and tap the link to finish. It works for 24 hours.`
          : "We sent you a link. Open that email and tap the link to finish. It works for 24 hours."}
      </p>
      <p className="text-sm text-muted-foreground mt-2">Can&apos;t find it? Check your spam folder.</p>

      {/* Always mounted so the status region inside persists (WR-C08). */}
      <div className={alert ? "mt-4" : undefined}>
        <AuthAlerts alert={alert} />
      </div>

      {email && (
        <div className="mt-4">
          <ResendVerification email={email} onAlert={setAlert} />
        </div>
      )}

      <p className="text-xs text-muted-foreground mt-4 text-center">
        <a href="/login" className="text-primary hover:underline">Back to sign in</a>
      </p>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense>
      <VerifyContent />
    </Suspense>
  );
}
