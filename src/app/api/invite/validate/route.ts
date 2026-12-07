import { NextRequest, NextResponse } from "next/server";
import { classifyInvite } from "@/lib/invite";

/**
 * Read-only invite check. Delegates to classifyInvite so it agrees with
 * /signup, startInviteSignup and the auth hook (e.g. an abandoned reservation
 * older than INVITE_RESERVATION_MS is valid again).
 */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");

  if (!token) {
    return NextResponse.json({ valid: false, error: "No token provided" });
  }

  const state = await classifyInvite(token);

  switch (state.kind) {
    case "valid":
      return NextResponse.json({ valid: true, email: state.email });
    case "used":
      return NextResponse.json({ valid: false, error: "Invite already used" });
    case "expired":
      return NextResponse.json({ valid: false, error: "Invite expired" });
    default:
      return NextResponse.json({ valid: false, error: "Invalid invite token" });
  }
}
