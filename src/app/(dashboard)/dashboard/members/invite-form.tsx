"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CircleCheck } from "lucide-react";
import { createInvite } from "@/lib/dashboard-actions";
import { actionErrorMessage, ACTION_FALLBACK_MESSAGE, INVITE_EMAIL_ERROR } from "@/lib/action-result";
import { useZodForm } from "@/lib/form-utils";
import { inviteFormSchema } from "@/lib/schemas";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function InviteForm() {
  const [inviteLink, setInviteLink] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  // D-31: whether the invite email went out, for the address it was sent to.
  const [notice, setNotice] = useState<{ emailed: boolean; email: string } | null>(null);

  const form = useZodForm({
    defaultValues: { email: "" },
    schema: inviteFormSchema,
  });

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    e.stopPropagation();

    const parsed = inviteFormSchema.safeParse(form.state.values);
    if (!parsed.success) {
      form.handleSubmit();
      return;
    }

    setLoading(true);
    setInviteLink("");
    setNotice(null);

    // D-10: invites always grant member; no role field is sent.
    const formData = new FormData();
    formData.set("email", parsed.data.email);

    try {
      const result = await createInvite(formData);
      if (!result.ok) {
        toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
        return;
      }
      setInviteLink(result.inviteUrl ?? `${window.location.origin}/signup?token=${result.token}`);
      // Shown as stored and emailed (lower-cased, trimmed), not as typed.
      setNotice({ emailed: result.emailed, email: parsed.data.email.trim().toLowerCase() });
      form.reset();
    } catch {
      toast.error(ACTION_FALLBACK_MESSAGE);
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    // D-31: the copy link is the fallback when the email failed, so a refused
    // clipboard (permission, unfocused page) must say so.
    try {
      await navigator.clipboard.writeText(inviteLink);
    } catch {
      toast.error("Couldn't copy. Select the link and copy it manually.");
      return;
    }
    setCopied(true);
    toast.success("Invite link copied");
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div>
      <form onSubmit={handleSubmit} noValidate>
        <form.Field name="email">
          {(field) => {
            const showError =
              field.state.meta.errors.length > 0 &&
              (field.state.meta.isBlurred || form.state.submissionAttempts > 0);
            const isValid = inviteFormSchema.safeParse({ email: field.state.value }).success;

            return (
              <>
                <div className="flex items-end gap-4">
                  <div className="flex-1 space-y-2">
                    <Label htmlFor="invite-email">Email</Label>
                    <Input
                      id="invite-email"
                      type="email"
                      name="email"
                      required
                      autoComplete="off"
                      placeholder="family@example.com"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      onBlur={field.handleBlur}
                      aria-invalid={showError || undefined}
                      aria-describedby="invite-email-help"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading || !isValid}
                    className="bg-accent text-accent-foreground rounded-lg px-4 py-2 text-sm font-medium hover:bg-accent/90 transition-colors disabled:opacity-50"
                  >
                    {loading ? "Creating..." : "Create Invite"}
                  </button>
                </div>
                <div id="invite-email-help">
                  {showError && (
                    <p className="text-xs text-destructive mt-1">{INVITE_EMAIL_ERROR}</p>
                  )}
                  <p className="text-xs text-muted-foreground mt-1">{"They'll join as a member."}</p>
                </div>
              </>
            );
          }}
        </form.Field>
      </form>

      {/* Persistent polite region; only its content changes, so the result is
          announced reliably (WR-C08). This is the only signal for success. */}
      <div role="status" aria-live="polite" aria-atomic="true">
        {notice && (
          <div
            className={
              notice.emailed
                ? // success text on its tint over linen is 3.89:1, so the text uses
                  // foreground and the icon carries the color (same as AuthAlert).
                  "mt-3 rounded-lg px-4 py-3 text-sm bg-success/10 border border-success/25 text-foreground flex gap-2"
                : "mt-3 rounded-lg px-4 py-3 text-sm bg-warning/10 border border-warning/25 text-foreground"
            }
          >
            {notice.emailed && (
              <CircleCheck className="size-4 shrink-0 text-success" aria-hidden="true" />
            )}
            <p>
              {notice.emailed
                ? `Invite sent to ${notice.email}.`
                : "Invite created, but the email didn't send. Copy the link below and share it."}
            </p>
          </div>
        )}
      </div>

      {inviteLink && (
        <div className="mt-3 bg-background border border-accent/30 rounded-lg px-4 py-3 flex items-center gap-3">
          {/* foreground, not accent (2.08:1 on linen): this is the D-31 fallback link. */}
          <code className="text-xs text-foreground font-mono flex-1 select-all truncate">{inviteLink}</code>
          <button
            onClick={handleCopy}
            className="text-xs text-muted-foreground hover:text-foreground px-2 py-1 border border-border rounded-md transition-colors shrink-0"
          >
            {copied ? "Copied!" : "Copy"}
          </button>
        </div>
      )}
    </div>
  );
}
