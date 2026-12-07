import { connection } from "next/server";
import { AUTH_ERROR_CODES, getAuthErrorMessage } from "@/lib/auth-errors";
import { classifyInvite } from "@/lib/invite";
import { InviteRefusal } from "./invite-refusal";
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

    return <InviteRefusal message={getAuthErrorMessage(code)} />;
  }

  return (
    <SignupForm
      token={token as string}
      email={state.email}
      initialErrorCode={error ?? null}
    />
  );
}
