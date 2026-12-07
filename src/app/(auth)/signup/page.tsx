import Link from "next/link";
import { connection } from "next/server";
import { AUTH_ERROR_CODES, getAuthErrorMessage } from "@/lib/auth-errors";
import { classifyInvite } from "@/lib/invite";
import { AuthAlert } from "../auth-alert";
import { SignupForm } from "./signup-form";

type SearchValue = string | string[] | undefined;

function first(value: SearchValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: SearchValue; error?: SearchValue }>;
}) {
  await connection();
  const params = await searchParams;
  const token = first(params.token);
  const error = first(params.error);

  const state = await classifyInvite(token);

  if (state.kind !== "valid") {
    const code =
      state.kind === "used"
        ? AUTH_ERROR_CODES.INVITE_USED
        : state.kind === "expired"
          ? AUTH_ERROR_CODES.INVITE_EXPIRED
          : AUTH_ERROR_CODES.INVITE_REQUIRED;

    return (
      <div>
        <h1 className="text-xl font-serif text-foreground mb-1">Join the Family</h1>
        <div className="mt-4">
          <AuthAlert message={getAuthErrorMessage(code)} />
        </div>
        <p className="text-xs text-text-dim text-center">
          Already have an account?{" "}
          <Link href="/login" className="text-primary hover:underline text-xs">
            Sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <SignupForm
      token={token as string}
      email={state.email}
      initialError={error ? getAuthErrorMessage(error) : null}
    />
  );
}
