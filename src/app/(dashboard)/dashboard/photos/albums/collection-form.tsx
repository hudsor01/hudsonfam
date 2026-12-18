"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldErrorMessage, useZodForm } from "@/lib/form-utils";
import { collectionFormSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import {
  actionErrorMessage,
  ACTION_FALLBACK_MESSAGE,
  type ActionErrorCode,
  type ActionResult,
} from "@/lib/action-result";

interface CollectionFormProps {
  action: (input: { title: string; description?: string }) => Promise<ActionResult>;
  initial?: {
    title: string;
    description: string | null;
  };
  /**
   * Where to navigate after a successful save. The action must return a result
   * rather than calling redirect(): a server-action redirect rejects the awaited
   * client promise, which would land in the catch block as a false failure.
   */
  successHref?: string;
}

// DATA-03 (UI-SPEC Surface 3): server codes about a field render inline under
// that field; every other code stays a toast.
const FIELD_ERROR_CODES: ReadonlyMap<ActionErrorCode, "title" | "description"> = new Map([
  ["SLUG_RESERVED", "title"],
  ["SLUG_TAKEN", "title"],
  ["TITLE_REQUIRED", "title"],
  ["FIELD_TOO_LONG", "title"],
  ["DESCRIPTION_TOO_LONG", "description"],
]);

type ServerFieldError = { field: "title" | "description"; message: string };

export function CollectionForm({ action, initial, successHref }: CollectionFormProps) {
  const router = useRouter();
  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const [serverError, setServerError] = useState<ServerFieldError | null>(null);

  const form = useZodForm({
    defaultValues: {
      title: initial?.title ?? "",
      description: initial?.description ?? "",
    },
    schema: collectionFormSchema,
    onSubmit: async ({ value }) => {
      try {
        const result = await action({
          title: value.title,
          // On edit an emptied description must reach the server ("" is stored
          // as null); undefined would mean "leave it unchanged".
          description: initial ? value.description : value.description || undefined,
        });
        if (!result.ok) {
          const field = FIELD_ERROR_CODES.get(result.error);
          if (field) {
            setServerError({
              field,
              message: actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE),
            });
            (field === "title" ? titleRef : descriptionRef).current?.focus();
            return;
          }
          // Errors are reported once, via toast (UI-SPEC 44) — no inline banner.
          toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
          return;
        }
        toast.success(initial ? "Collection updated" : "Collection created");
        if (successHref) router.push(successHref);
      } catch {
        toast.error(ACTION_FALLBACK_MESSAGE);
      }
    },
    // A failed attempt moves focus to the first invalid field.
    onSubmitInvalid: () => {
      const meta = form.state.fieldMeta;
      if (meta.title?.errors.length) titleRef.current?.focus();
      else if (meta.description?.errors.length) descriptionRef.current?.focus();
    },
  });

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    e.stopPropagation();
    await form.handleSubmit();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 max-w-2xl">
      <form.Field name="title">
        {(field) => {
          const showError = field.state.meta.isBlurred || form.state.submissionAttempts > 0;
          const error =
            (serverError?.field === "title" ? serverError.message : undefined) ??
            (showError ? fieldErrorMessage(field.state.meta.errors) : undefined);
          return (
            <Input
              ref={titleRef}
              label="Title"
              name="title"
              value={field.state.value}
              onChange={(e) => {
                setServerError(null);
                field.handleChange(e.target.value);
              }}
              onBlur={field.handleBlur}
              error={error}
            />
          );
        }}
      </form.Field>

      <form.Field name="description">
        {(field) => {
          const showError = field.state.meta.isBlurred || form.state.submissionAttempts > 0;
          const error =
            (serverError?.field === "description" ? serverError.message : undefined) ??
            (showError ? fieldErrorMessage(field.state.meta.errors) : undefined);
          return (
            <div className="space-y-1.5">
              <Label htmlFor="description">Description</Label>
              <textarea
                ref={descriptionRef}
                id="description"
                name="description"
                rows={3}
                value={field.state.value}
                onChange={(e) => {
                  setServerError(null);
                  field.handleChange(e.target.value);
                }}
                onBlur={field.handleBlur}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "description-error" : undefined}
                className={cn(
                  "w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground caret-primary placeholder:text-text-dim focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 resize-y field-sizing-content",
                  error && "border-destructive"
                )}
                placeholder="What is this collection about?"
              />
              {error && (
                <p id="description-error" className="text-xs text-destructive mt-1">
                  {error}
                </p>
              )}
            </div>
          );
        }}
      </form.Field>

      <div className="flex gap-3 pt-2">
        <form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting] as const}>
          {([canSubmit, isSubmitting]) => (
            <Button type="submit" disabled={!canSubmit || isSubmitting}>
              {isSubmitting
                ? initial
                  ? "Saving..."
                  : "Creating..."
                : initial
                  ? "Update Collection"
                  : "Create Collection"}
            </Button>
          )}
        </form.Subscribe>
        <Link href="/dashboard/photos/albums">
          <Button type="button" variant="ghost">
            Cancel
          </Button>
        </Link>
      </div>
    </form>
  );
}
