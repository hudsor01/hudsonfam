import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getActiveSession } from "@/lib/session";
import { AUTH_ERROR_CODES, normalizeAuthErrorCode } from "@/lib/auth-errors";

type SearchValue = string | string[] | undefined;

function first(value: SearchValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Landing route for email-verification links. Better Auth sends the outcome
 * to the link's callbackURL, which `withVerifyCallback` forces to this route
 * (D-24). This page never reads callbackURL or any param other than `error`
 * (no open redirect): every outcome maps to one of four fixed targets.
 * No session means a mail scanner opened the link first (RESEARCH Pitfall 7).
 */
export default async function VerifyCompletePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: SearchValue }>;
}) {
  await connection();
  const params = await searchParams;
  const error = first(params.error);

  if (error !== undefined) {
    redirect(
      normalizeAuthErrorCode(error) === AUTH_ERROR_CODES.TOKEN_EXPIRED
        ? "/login?error=TOKEN_EXPIRED"
        : "/login?error=INVALID_TOKEN",
    );
  }

  const session = await getActiveSession();
  redirect(session ? "/dashboard" : "/login?verified=1");
}
