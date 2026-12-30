import Link from "next/link";
import { AuthAlert } from "../auth-alert";

/**
 * /signup refusal state (no / used / expired invite): alert plus Sign in link,
 * form and Google button hidden. Hook-free, so the server page and the client
 * form (invite refused after load) render the identical markup.
 */
export function InviteRefusal({ message }: { message: string }) {
  return (
    <div>
      <h1 className="text-xl font-serif text-foreground mb-1">Join the Family</h1>
      <div className="mt-4">
        <AuthAlert message={message} />
      </div>
      <p className="text-xs text-muted-foreground text-center">
        Already have an account?{" "}
        <Link href="/login" className="text-primary underline underline-offset-2 text-xs">
          Sign in
        </Link>
      </p>
    </div>
  );
}
