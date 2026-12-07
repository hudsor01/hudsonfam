import { CircleAlert } from "lucide-react";

/** Shared refusal/banned alert for /signup and /login (no hooks: server- and client-safe). */
export function AuthAlert({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="bg-destructive/10 border border-destructive/25 text-destructive rounded-lg px-4 py-4 text-sm mb-4 flex gap-2"
    >
      <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}
